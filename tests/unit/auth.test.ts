import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { DonorDatabase } from '../../src/server/database';

describe('User Authentication, Passwords & Sessions', () => {
  let db: DonorDatabase;

  beforeEach(() => {
    db = new DonorDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('creates an initial admin user, hashes password, and authenticates case-insensitively', () => {
    expect(db.hasAnyUsers()).toBe(false);

    const admin = db.createInitialAdmin({
      username: 'AdminUser',
      password: 'secret-password-123',
      display_name: 'Primary Admin',
      email: 'admin@example.org',
    });

    expect(admin.username).toBe('adminuser');
    expect(admin.role).toBe('admin');
    expect(admin.is_active).toBe(true);
    expect(db.hasAnyUsers()).toBe(true);

    // Cannot create a second initial admin once users exist
    expect(() =>
      db.createInitialAdmin({
        username: 'another',
        password: 'password123',
      })
    ).toThrow(/already been created/i);

    // Wrong password returns null
    expect(db.authenticateUser('adminuser', 'wrong-password')).toBeNull();

    // Correct password with mixed-case username succeeds and updates last_login_at
    const authed = db.authenticateUser('ADMINUSER', 'secret-password-123');
    expect(authed).not.toBeNull();
    expect(authed?.id).toBe(admin.id);
    expect(authed?.last_login_at).not.toBe('');
  });

  it('manages sessions, password changes, admin resets, and last-admin protection', () => {
    const admin = db.createInitialAdmin({
      username: 'admin',
      password: 'admin-password',
    });
    const staff = db.createUser({
      username: 'staff1',
      password: 'staff-password',
      display_name: 'Staff Member',
      role: 'staff',
    });

    // Session lifecycle
    const session = db.createSession(staff.id);
    expect(db.getSessionUser(session.token)?.username).toBe('staff1');

    // Change own password
    expect(() =>
      db.changeOwnPassword(staff.id, 'wrong-current', 'new-staff-pass')
    ).toThrow(/incorrect/i);
    db.changeOwnPassword(staff.id, 'staff-password', 'new-staff-pass');
    expect(db.authenticateUser('staff1', 'staff-password')).toBeNull();
    expect(db.authenticateUser('staff1', 'new-staff-pass')?.id).toBe(staff.id);

    // Admin resets staff password -> invalidates staff sessions
    db.resetUserPassword(staff.id, 'reset-pass-999');
    expect(db.getSessionUser(session.token)).toBeNull();
    expect(db.authenticateUser('staff1', 'reset-pass-999')?.id).toBe(staff.id);

    // Deactivated user cannot log in
    db.updateUser(staff.id, { is_active: false }, admin.id);
    expect(() => db.authenticateUser('staff1', 'reset-pass-999')).toThrow(/inactive/i);

    // Last-admin protections
    expect(() => db.updateUser(admin.id, { is_active: false }, admin.id)).toThrow(
      /own account/i
    );
    expect(() => db.updateUser(admin.id, { role: 'staff' })).toThrow(/at least one active/i);
    expect(() => db.deleteUser(admin.id)).toThrow(/last active administrator/i);

    // Can delete staff user
    db.deleteUser(staff.id, admin.id);
    expect(db.listUsers()).toHaveLength(1);
  });
});

describe('Express Auth & User Management HTTP API', () => {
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

  it('enforces auth on API routes, supports setup, login, user management, and logout', async () => {
    // 1. Unauthenticated status shows needsSetup: true
    const statusRes1 = await fetch(`${baseUrl}/api/auth/status`);
    expect(statusRes1.status).toBe(200);
    const status1 = (await statusRes1.json()) as {
      authenticated: boolean;
      needsSetup: boolean;
      user: unknown;
    };
    expect(status1.authenticated).toBe(false);
    expect(status1.needsSetup).toBe(true);

    // 2. Protected route rejects unauthenticated request with 401
    const donorsUnauth = await fetch(`${baseUrl}/api/donors`);
    expect(donorsUnauth.status).toBe(401);

    // 3. Initial setup creates admin and sets session cookie
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'director',
        password: 'director-password',
        display_name: 'Executive Director',
      }),
    });
    expect(setupRes.status).toBe(200);
    const setCookie = setupRes.headers.get('set-cookie') || '';
    const adminCookie = setCookie.split(';')[0];
    expect(adminCookie).toContain('donorbuilder_session=');

    // 4. Authenticated admin can access /api/donors and create a staff user
    const donorsAuthed = await fetch(`${baseUrl}/api/donors`, {
      headers: { Cookie: adminCookie },
    });
    expect(donorsAuthed.status).toBe(200);

    const createStaffRes = await fetch(`${baseUrl}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        username: 'assistant',
        password: 'assistant-password',
        display_name: 'Development Assistant',
        role: 'staff',
      }),
    });
    expect(createStaffRes.status).toBe(200);

    // 5. Staff user can log in and access /api/donors, but gets 403 on /api/users
    const staffLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'assistant',
        password: 'assistant-password',
      }),
    });
    expect(staffLoginRes.status).toBe(200);
    const staffCookie = (staffLoginRes.headers.get('set-cookie') || '').split(';')[0];

    const staffDonors = await fetch(`${baseUrl}/api/donors`, {
      headers: { Cookie: staffCookie },
    });
    expect(staffDonors.status).toBe(200);

    const staffUsers = await fetch(`${baseUrl}/api/users`, {
      headers: { Cookie: staffCookie },
    });
    expect(staffUsers.status).toBe(403);

    // 6. Logout invalidates the session cookie
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: staffCookie },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await fetch(`${baseUrl}/api/donors`, {
      headers: { Cookie: staffCookie },
    });
    expect(afterLogout.status).toBe(401);
  });
});
