import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { DonorDatabase } from '../../src/server/database';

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
});

describe('Express Auth, RBAC & Master Admin HTTP API', () => {
  let server: http.Server;
  let baseUrl: string;
  let serverDb: DonorDatabase;

  beforeEach(async () => {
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
});
