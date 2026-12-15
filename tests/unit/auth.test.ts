import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { DonorDatabase } from '../../src/server/database';
import type { OutboundMailMessage, SmtpTransportConfig } from '../../src/server/mailer';

describe('SQLite User Authentication, Sessions & Master Admin Rules', () => {
  let db: DonorDatabase;

  beforeEach(() => {
    db = new DonorDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('seeds default @admin account and authenticates case-insensitively', () => {
    const users = db.listUsers();
    expect(users).toHaveLength(1);
    expect(users[0].username).toBe('admin');
    expect(users[0].role).toBe('admin');
    expect(users[0].active).toBe(true);

    expect(db.authenticateUser('admin', 'wrong-password')).toBeNull();

    const authed = db.authenticateUser('ADMIN', 'admin');
    expect(authed).not.toBeNull();
    expect(authed?.username).toBe('admin');
  });

  it('manages SQLite user sessions, password changes, deactivation, and last-admin protection', () => {
    const staff = db.createUser({
      username: 'staff1',
      display_name: 'Staff Member',
      role: 'user',
    });
    expect(staff.must_change_password).toBe(true);
    expect(db.authenticateUser('staff1', 'password')?.must_change_password).toBe(true);

    const session = db.createSession(staff.username);
    expect(db.getSessionUser(session.token)?.username).toBe('staff1');

    // Change own password (cannot reuse default "password", clears must_change_password)
    expect(() =>
      db.changeOwnPassword('staff1', 'wrong-current', 'new-staff-pass')
    ).toThrow(/incorrect/i);
    expect(() =>
      db.changeOwnPassword('staff1', 'password', 'password')
    ).toThrow(/different/i);
    db.changeOwnPassword('staff1', 'password', 'new-staff-pass');
    expect(db.authenticateUser('staff1', 'password')).toBeNull();
    const afterChange = db.authenticateUser('staff1', 'new-staff-pass');
    expect(afterChange?.username).toBe('staff1');
    expect(afterChange?.must_change_password).toBe(false);

    // Deactivating user invalidates their active SQLite sessions
    db.updateUser('staff1', { active: false });
    expect(db.getSessionUser(session.token)).toBeNull();
    expect(db.authenticateUser('staff1', 'new-staff-pass')).toBeNull();

    // Last-admin protections
    expect(() => db.updateUser('admin', { role: 'user' })).toThrow(/last active administrator/i);
    expect(() => db.updateUser('admin', { active: false })).toThrow(/last active administrator/i);
    expect(() => db.deleteUser('admin')).toThrow(/last active administrator/i);

    db.deleteUser('staff1');
    expect(db.listUsers()).toHaveLength(1);
  });

  it('persists independent per-user color_mode, sidebar_theme, and table_header_theme preferences', () => {
    const alice = db.createUser({
      username: 'alice',
      display_name: 'Alice',
      password: 'alice-pass',
      role: 'user',
    });
    const bob = db.createUser({
      username: 'bob',
      display_name: 'Bob',
      password: 'bob-pass',
      role: 'user',
    });

    // Verify clean defaults
    expect(alice.color_mode).toBe('light');
    expect(alice.sidebar_theme).toBe('slate-dark');
    expect(alice.table_header_theme).toBe('emerald');

    // Update Alice's personal theme selections
    const updatedAlice = db.updateUserPreferences('alice', {
      color_mode: 'dark',
      sidebar_theme: 'navy',
      table_header_theme: 'burgundy',
    });
    expect(updatedAlice.color_mode).toBe('dark');
    expect(updatedAlice.sidebar_theme).toBe('navy');
    expect(updatedAlice.table_header_theme).toBe('burgundy');

    // Update Bob's personal theme selections independently
    const updatedBob = db.updateUserPreferences('bob', {
      color_mode: 'light',
      sidebar_theme: 'sand-light',
      table_header_theme: 'teal',
    });
    expect(updatedBob.color_mode).toBe('light');
    expect(updatedBob.sidebar_theme).toBe('sand-light');
    expect(updatedBob.table_header_theme).toBe('teal');

    // Re-authenticating and checking sessions returns each user's isolated preferences
    const aliceSession = db.createSession('alice');
    const bobSession = db.createSession('bob');
    expect(db.getSessionUser(aliceSession.token)).toMatchObject({
      username: 'alice',
      color_mode: 'dark',
      sidebar_theme: 'navy',
      table_header_theme: 'burgundy',
    });
    expect(db.getSessionUser(bobSession.token)).toMatchObject({
      username: 'bob',
      color_mode: 'light',
      sidebar_theme: 'sand-light',
      table_header_theme: 'teal',
    });
    expect(db.getUserByUsername('admin')).toMatchObject({
      username: 'admin',
      color_mode: 'light',
      sidebar_theme: 'slate-dark',
      table_header_theme: 'emerald',
    });
  });

  it('validates user recovery emails, stores admin SMTP settings securely, and manages single-use password reset tokens', () => {
    expect(db.getAdminStatus().passwordResetEnabled).toBe(false);

    // Invalid email rejected; unique non-empty emails enforced
    expect(() =>
      db.createUser({
        username: 'badmail',
        display_name: 'Bad Mail',
        email: 'not-an-email',
        role: 'user',
      })
    ).toThrow(/valid email/i);

    const staff = db.createUser({
      username: 'staff.reset',
      display_name: 'Staff Reset',
      email: 'Staff.Reset@Example.ORG',
      role: 'user',
    });
    expect(staff.email).toBe('staff.reset@example.org');
    expect(staff.must_change_password).toBe(true);

    expect(() =>
      db.createUser({
        username: 'duplicate.mail',
        display_name: 'Duplicate',
        email: 'staff.reset@example.org',
        role: 'user',
      })
    ).toThrow(/already assigned/i);

    // SMTP configuration strips Google App Password grouping spaces and never leaks smtp_pass in getSmtpSettings
    const savedSmtp = db.updateSmtpSettings({
      smtp_host: 'smtp.gmail.com',
      smtp_port: 587,
      smtp_secure: false,
      smtp_user: 'noreply@example.org',
      smtp_pass: 'abcd efgh ijkl mnop',
      smtp_from_email: 'NoReply@Example.org',
      smtp_from_name: 'Habitat DonorBuilder',
      app_base_url: 'https://donors.example.org/',
    });
    expect(savedSmtp).toEqual({
      smtp_host: 'smtp.gmail.com',
      smtp_port: 587,
      smtp_secure: false,
      smtp_user: 'noreply@example.org',
      has_password: true,
      smtp_from_email: 'noreply@example.org',
      smtp_from_name: 'Habitat DonorBuilder',
      app_base_url: 'https://donors.example.org',
      enabled: true,
    });
    expect('smtp_pass' in (savedSmtp as unknown as Record<string, unknown>)).toBe(false);
    expect(db.getSmtpTransportConfig().smtp_pass).toBe('abcdefghijklmnop');
    expect(db.getAdminStatus().passwordResetEnabled).toBe(true);

    // Updating SMTP without providing smtp_pass preserves stored password; clear_password clears it
    const keptPass = db.updateSmtpSettings({
      smtp_host: 'smtp.gmail.com',
      smtp_port: 587,
      smtp_secure: false,
      smtp_user: 'noreply@example.org',
      smtp_from_email: 'noreply@example.org',
      smtp_from_name: 'Updated Name',
      app_base_url: 'https://donors.example.org',
    });
    expect(keptPass.has_password).toBe(true);
    expect(db.getSmtpTransportConfig().smtp_pass).toBe('abcdefghijklmnop');

    const clearedPass = db.updateSmtpSettings({
      smtp_host: 'smtp-relay.gmail.com',
      smtp_port: 587,
      smtp_secure: false,
      smtp_user: '',
      clear_password: true,
      smtp_from_email: 'noreply@example.org',
      smtp_from_name: 'Updated Name',
      app_base_url: 'https://donors.example.org',
    });
    expect(clearedPass.has_password).toBe(false);
    expect(db.getSmtpTransportConfig().smtp_pass).toBe('');

    // Unknown email returns null
    expect(db.createPasswordResetToken('nobody@example.org')).toBeNull();

    // Issuing a second token supersedes the first token
    const firstToken = db.createPasswordResetToken('STAFF.RESET@example.org');
    expect(firstToken).not.toBeNull();
    const secondToken = db.createPasswordResetToken('staff.reset@example.org');
    expect(secondToken).not.toBeNull();
    expect(db.verifyPasswordResetToken(firstToken!.token).valid).toBe(false);
    expect(db.verifyPasswordResetToken(secondToken!.token)).toEqual({
      valid: true,
      username: 'staff.reset',
      display_name: 'Staff Reset',
    });

    // Active session exists prior to password reset
    const oldSession = db.createSession('staff.reset');
    expect(db.getSessionUser(oldSession.token)?.username).toBe('staff.reset');

    // Cannot reset to default "password" for standard users
    expect(() => db.consumePasswordResetToken(secondToken!.token, 'password')).toThrow(
      /default/i
    );

    // Consuming token updates password, clears must_change_password, revokes sessions, and is single-use
    const afterReset = db.consumePasswordResetToken(secondToken!.token, 'fresh-secret-99');
    expect(afterReset.must_change_password).toBe(false);
    expect(db.getSessionUser(oldSession.token)).toBeNull();
    expect(db.verifyPasswordResetToken(secondToken!.token).valid).toBe(false);
    expect(() => db.consumePasswordResetToken(secondToken!.token, 'another-pass')).toThrow(
      /invalid or has expired/i
    );
    expect(db.authenticateUser('staff.reset', 'fresh-secret-99')?.must_change_password).toBe(
      false
    );

    // Master @admin password reset also syncs admin_security passphrase hash & usingDefaultPassphrase
    db.updateUser('admin', { email: 'admin@example.org' });
    const adminReset = db.createPasswordResetToken('admin@example.org');
    expect(adminReset).not.toBeNull();
    db.consumePasswordResetToken(adminReset!.token, 'new-master-admin-pass');
    expect(db.getAdminStatus().usingDefaultPassphrase).toBe(false);
    expect(db.verifyAdminPassphrase('new-master-admin-pass', 'admin')).toBe(true);
  });
});

describe('Express Auth, RBAC & Master Admin HTTP API', () => {
  let server: http.Server;
  let baseUrl: string;
  let serverDb: DonorDatabase;

  beforeEach(async () => {
    vi.resetModules();
    process.env.DONORBUILDER_DB_PATH = ':memory:';
    const mod = await import('../../src/server/index');
    serverDb = mod.db;
    server = mod.app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    serverDb.close();
  });

  it('enforces session auth on API routes, master @admin rules, RBAC, and logout', async () => {
    // 1. Pre-login endpoints are accessible; protected /api/donors returns 401
    const curUserRes = await fetch(`${baseUrl}/api/auth/current-user`);
    expect(curUserRes.status).toBe(200);
    expect(await curUserRes.json()).toEqual({ user: null });

    const adminStatusRes = await fetch(`${baseUrl}/api/admin/status`);
    expect(adminStatusRes.status).toBe(200);
    expect(adminStatusRes.headers.get('cache-control')).toBe(
      'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0'
    );
    expect(adminStatusRes.headers.get('pragma')).toBe('no-cache');
    expect(adminStatusRes.headers.get('expires')).toBe('0');
    expect(adminStatusRes.headers.get('etag')).toBeNull();

    const indexHtmlRes = await fetch(`${baseUrl}/`);
    if (indexHtmlRes.status === 200) {
      expect(indexHtmlRes.headers.get('cache-control')).toBe(
        'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0'
      );
      expect(indexHtmlRes.headers.get('etag')).toBeNull();
      expect(indexHtmlRes.headers.get('last-modified')).toBeNull();
    }

    const donorsUnauth = await fetch(`${baseUrl}/api/donors`);
    expect(donorsUnauth.status).toBe(401);

    // 2. Sign in as default @admin
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin' }),
    });
    expect(loginRes.status).toBe(200);
    const rawSetCookie = loginRes.headers.get('set-cookie') || '';
    // Session cookie must NOT set Max-Age or Expires so closing the browser doesn't persist it
    expect(rawSetCookie).not.toMatch(/Max-Age=/i);
    expect(rawSetCookie).not.toMatch(/Expires=/i);
    const adminCookie = rawSetCookie.split(';')[0];
    expect(adminCookie).toContain('donorbuilder_session=');

    // 3. @admin can access /api/donors and create a secondary admin + a standard user
    const donorsAuthed = await fetch(`${baseUrl}/api/donors`, {
      headers: { Cookie: adminCookie },
    });
    expect(donorsAuthed.status).toBe(200);

    // Creating a user with a custom non-default password does NOT set must_change_password
    const createCoAdmin = await fetch(`${baseUrl}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        username: 'coadmin',
        display_name: 'Co-Admin',
        password: 'coadmin-password',
        role: 'admin',
      }),
    });
    expect(createCoAdmin.status).toBe(200);
    const createdCoAdmin = (await createCoAdmin.json()) as { must_change_password?: boolean };
    expect(createdCoAdmin.must_change_password).toBe(false);

    // Creating a new user without specifying password (or with "password") sets must_change_password: true
    const createStandard = await fetch(`${baseUrl}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        username: 'assistant',
        display_name: 'Assistant',
        role: 'user',
      }),
    });
    expect(createStandard.status).toBe(200);
    const createdAssistant = (await createStandard.json()) as { must_change_password?: boolean };
    expect(createdAssistant.must_change_password).toBe(true);

    // Resetting a user's password via Admin Console to a non-default password clears must_change_password;
    // resetting back to "password" sets must_change_password: true again
    const resetCustomRes = await fetch(`${baseUrl}/api/users/assistant`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ password: 'CustomResetPass1' }),
    });
    expect(resetCustomRes.status).toBe(200);
    expect(((await resetCustomRes.json()) as { must_change_password?: boolean }).must_change_password).toBe(
      false
    );

    const resetDefaultRes = await fetch(`${baseUrl}/api/users/assistant`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ password: 'password' }),
    });
    expect(resetDefaultRes.status).toBe(200);
    expect(
      ((await resetDefaultRes.json()) as { must_change_password?: boolean }).must_change_password
    ).toBe(true);

    // 4. Secondary admin CANNOT modify/delete @admin or run factory zero-out
    const coAdminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'coadmin', password: 'coadmin-password' }),
    });
    const coAdminCookie = (coAdminLogin.headers.get('set-cookie') || '').split(';')[0];

    const modifyMasterRes = await fetch(`${baseUrl}/api/users/admin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: coAdminCookie },
      body: JSON.stringify({ display_name: 'Hijacked' }),
    });
    expect(modifyMasterRes.status).toBe(403);

    const deleteMasterRes = await fetch(`${baseUrl}/api/users/admin`, {
      method: 'DELETE',
      headers: { Cookie: coAdminCookie },
    });
    expect(deleteMasterRes.status).toBe(403);

    const coAdminZeroOut = await fetch(`${baseUrl}/api/admin/zero-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: coAdminCookie },
      body: JSON.stringify({ adminPassphrase: 'coadmin-password' }),
    });
    expect(coAdminZeroOut.status).toBe(403);

    // 5. Newly created standard user logs in with default "password", is blocked (403) until changing password, then accesses /api/donors
    const userLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'assistant', password: 'password' }),
    });
    expect(userLogin.status).toBe(200);
    const loginPayload = (await userLogin.json()) as { user: { must_change_password?: boolean } };
    expect(loginPayload.user.must_change_password).toBe(true);
    const userCookie = (userLogin.headers.get('set-cookie') || '').split(';')[0];

    // Blocked from app data until temporary password is changed
    expect((await fetch(`${baseUrl}/api/donors`, { headers: { Cookie: userCookie } })).status).toBe(
      403
    );

    // Rejects reusing "password"
    const reuseRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: userCookie },
      body: JSON.stringify({ currentPassword: 'password', newPassword: 'password' }),
    });
    expect(reuseRes.status).toBe(400);

    // Changing to a new personal password unlocks normal access
    const changePwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: userCookie },
      body: JSON.stringify({ currentPassword: 'password', newPassword: 'assistant-password' }),
    });
    expect(changePwRes.status).toBe(200);

    expect((await fetch(`${baseUrl}/api/donors`, { headers: { Cookie: userCookie } })).status).toBe(
      200
    );
    expect((await fetch(`${baseUrl}/api/users`, { headers: { Cookie: userCookie } })).status).toBe(
      403
    );
    expect(
      (await fetch(`${baseUrl}/api/export/json`, { headers: { Cookie: userCookie } })).status
    ).toBe(403);

    // Non-admin cannot rename community_directory_title; admin can
    const nonAdminRenameRes = await fetch(`${baseUrl}/api/org`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: userCookie },
      body: JSON.stringify({ community_directory_title: 'Unauthorized Rename' }),
    });
    expect(nonAdminRenameRes.status).toBe(403);

    const adminRenameRes = await fetch(`${baseUrl}/api/org`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ community_directory_title: 'Chamber Members' }),
    });
    expect(adminRenameRes.status).toBe(200);
    expect(
      ((await adminRenameRes.json()) as { community_directory_title?: string })
        .community_directory_title
    ).toBe('Chamber Members');

    // Confidential anonymous donor codes are strictly restricted to Admins (403 for standard users)
    expect(
      (await fetch(`${baseUrl}/api/admin/anonymous-codes`, { headers: { Cookie: userCookie } }))
        .status
    ).toBe(403);

    const createAnonRes = await fetch(`${baseUrl}/api/admin/anonymous-codes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        code: 'VIP-ANON-1',
        donor_name: 'Confidential Supporter',
        notes: 'President delivery',
      }),
    });
    expect(createAnonRes.status).toBe(200);
    const listAnonRes = await fetch(`${baseUrl}/api/admin/anonymous-codes`, {
      headers: { Cookie: adminCookie },
    });
    expect(listAnonRes.status).toBe(200);
    const anonList = (await listAnonRes.json()) as Array<{ code: string; donor_name: string }>;
    expect(anonList).toHaveLength(1);
    expect(anonList[0]).toMatchObject({
      code: 'VIP-ANON-1',
      donor_name: 'Confidential Supporter',
    });

    // 5b. Both standard users and admins can save their own per-user theme & sidebar preferences independently
    const userPrefRes = await fetch(`${baseUrl}/api/auth/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: userCookie },
      body: JSON.stringify({
        color_mode: 'dark',
        sidebar_theme: 'emerald-dark',
        table_header_theme: 'indigo',
      }),
    });
    expect(userPrefRes.status).toBe(200);
    const userPrefPayload = (await userPrefRes.json()) as {
      user: { color_mode?: string; sidebar_theme?: string; table_header_theme?: string };
    };
    expect(userPrefPayload.user).toMatchObject({
      color_mode: 'dark',
      sidebar_theme: 'emerald-dark',
      table_header_theme: 'indigo',
    });

    const adminPrefRes = await fetch(`${baseUrl}/api/auth/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        color_mode: 'light',
        sidebar_theme: 'slate-light',
        table_header_theme: 'navy',
      }),
    });
    expect(adminPrefRes.status).toBe(200);

    // Confirm /api/auth/current-user returns each user's distinct preferences
    const assistantMe = (await (
      await fetch(`${baseUrl}/api/auth/current-user`, { headers: { Cookie: userCookie } })
    ).json()) as { user: Record<string, unknown> };
    expect(assistantMe.user).toMatchObject({
      username: 'assistant',
      color_mode: 'dark',
      sidebar_theme: 'emerald-dark',
      table_header_theme: 'indigo',
    });

    const adminMe = (await (
      await fetch(`${baseUrl}/api/auth/current-user`, { headers: { Cookie: adminCookie } })
    ).json()) as { user: Record<string, unknown> };
    expect(adminMe.user).toMatchObject({
      username: 'admin',
      color_mode: 'light',
      sidebar_theme: 'slate-light',
      table_header_theme: 'navy',
    });

    // 6. Logout invalidates the session cookie
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: userCookie },
    });
    expect((await fetch(`${baseUrl}/api/donors`, { headers: { Cookie: userCookie } })).status).toBe(
      401
    );
  });

  it('supports admin Google Workspace SMTP setup, test email, and end-to-end forgot/reset password flow', async () => {
    const capturedEmails: Array<{ config: SmtpTransportConfig; message: OutboundMailMessage }> = [];
    const mailerMod = await import('../../src/server/mailer');
    mailerMod.setMailSenderForTests(async (config, message) => {
      capturedEmails.push({ config, message });
    });

    try {
      // 1. Before SMTP is configured, /api/admin/status reports passwordResetEnabled: false and forgot-password returns 503
      const initialStatus = (await (await fetch(`${baseUrl}/api/admin/status`)).json()) as {
        passwordResetEnabled?: boolean;
      };
      expect(initialStatus.passwordResetEnabled).toBe(false);

      const unconfiguredForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'member@example.org' }),
      });
      expect(unconfiguredForgot.status).toBe(503);

      // 2. Sign in as @admin and create a standard user with a recovery email
      const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin' }),
      });
      const adminCookie = (adminLogin.headers.get('set-cookie') || '').split(';')[0];

      const createMemberRes = await fetch(`${baseUrl}/api/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          username: 'member1',
          display_name: 'Member One',
          email: 'member1@example.org',
          password: 'initial-member-pass',
          role: 'user',
        }),
      });
      expect(createMemberRes.status).toBe(200);
      expect(await createMemberRes.json()).toMatchObject({
        username: 'member1',
        email: 'member1@example.org',
      });

      // Standard user cannot access admin SMTP endpoints
      const memberLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'member1', password: 'initial-member-pass' }),
      });
      const memberCookie = (memberLogin.headers.get('set-cookie') || '').split(';')[0];

      const forbiddenSmtpGet = await fetch(`${baseUrl}/api/admin/smtp-settings`, {
        headers: { Cookie: memberCookie },
      });
      expect(forbiddenSmtpGet.status).toBe(403);

      // 3. Default SMTP provider starts as 'google-workspace', then Admin configures SMTP settings and sends a test email
      const defaultSmtpRes = await fetch(`${baseUrl}/api/admin/smtp-settings`, {
        headers: { Cookie: adminCookie },
      });
      expect(defaultSmtpRes.status).toBe(200);
      expect(await defaultSmtpRes.json()).toMatchObject({
        smtp_provider: 'google-workspace',
        enabled: false,
      });

      const saveSmtpRes = await fetch(`${baseUrl}/api/admin/smtp-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          smtp_provider: 'google-workspace',
          smtp_host: 'smtp.gmail.com',
          smtp_port: 587,
          smtp_secure: false,
          smtp_user: 'noreply@example.org',
          smtp_pass: 'aaaa bbbb cccc dddd',
          smtp_from_email: 'noreply@example.org',
          smtp_from_name: 'HLHFH DonorBuilder',
          app_base_url: 'https://donors.example.org',
        }),
      });
      expect(saveSmtpRes.status).toBe(200);
      const savedSmtpBody = (await saveSmtpRes.json()) as Record<string, unknown>;
      expect(savedSmtpBody).toMatchObject({
        smtp_provider: 'google-workspace',
        smtp_host: 'smtp.gmail.com',
        smtp_port: 587,
        has_password: true,
        enabled: true,
      });
      expect(savedSmtpBody.smtp_pass).toBeUndefined();

      const testEmailRes = await fetch(`${baseUrl}/api/admin/smtp-settings/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ toEmail: 'admin@example.org' }),
      });
      expect(testEmailRes.status).toBe(200);
      expect(capturedEmails).toHaveLength(1);
      expect(capturedEmails[0].message.to).toBe('admin@example.org');
      expect(capturedEmails[0].config.smtp_pass).toBe('aaaabbbbccccdddd');

      // 4. Unknown email returns the exact same generic 200 response without sending an email
      const unknownForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nonexistent@example.org' }),
      });
      expect(unknownForgot.status).toBe(200);
      const unknownBody = (await unknownForgot.json()) as { ok: boolean; message: string };
      expect(unknownBody.ok).toBe(true);
      expect(capturedEmails).toHaveLength(1);

      // 5. Known active user email receives a reset link email with username reminder
      const knownForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'MEMBER1@example.org' }),
      });
      expect(knownForgot.status).toBe(200);
      const knownBody = (await knownForgot.json()) as { ok: boolean; message: string };
      expect(knownBody.message).toBe(unknownBody.message);
      expect(capturedEmails).toHaveLength(2);

      const resetMail = capturedEmails[1].message;
      expect(resetMail.to).toBe('member1@example.org');
      expect(resetMail.text).toContain('Username: member1');
      const tokenMatch = resetMail.text.match(/https:\/\/donors\.example\.org\/\?reset_token=([a-f0-9]+)/);
      expect(tokenMatch).not.toBeNull();
      const resetToken = tokenMatch![1];

      // 6. Verify token endpoint and complete password reset
      const verifyRes = await fetch(
        `${baseUrl}/api/auth/reset-password/verify?token=${encodeURIComponent(resetToken)}`
      );
      expect(verifyRes.status).toBe(200);
      expect(await verifyRes.json()).toEqual({
        valid: true,
        username: 'member1',
        display_name: 'Member One',
      });

      const completeResetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword: 'reset-member-pass-42' }),
      });
      expect(completeResetRes.status).toBe(200);

      // Previous member session is invalidated; token cannot be reused; new password logs in cleanly
      expect(
        (await fetch(`${baseUrl}/api/donors`, { headers: { Cookie: memberCookie } })).status
      ).toBe(401);

      const reuseRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword: 'another-password' }),
      });
      expect(reuseRes.status).toBe(400);

      const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'member1', password: 'reset-member-pass-42' }),
      });
      expect(newLoginRes.status).toBe(200);
    } finally {
      mailerMod.setMailSenderForTests(null);
    }
  });
});
