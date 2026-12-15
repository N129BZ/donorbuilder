import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DonorDatabase } from './database';
import { sendPasswordResetEmail, sendTestSmtpEmail } from './mailer';
import { seedDemoData } from './seed';
import { parseCsvWithHeaders } from '../shared/formatters';
import type { AppUser, CsvImportTarget, CsvPreviewResult } from '../shared/types';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DONORBUILDER_DATA_DIR || path.resolve(process.cwd(), 'data');
const DB_PATH = process.env.DONORBUILDER_DB_PATH || path.join(DATA_DIR, 'donorbuilder.sqlite');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DonorDatabase(DB_PATH);

// SSE clients for real-time db:changed sync across browser tabs
const sseClients = new Set<Response>();
function broadcastDbChanged(): void {
  for (const res of sseClients) {
    res.write('event: db-changed\ndata: {}\n\n');
  }
}

// Short-lived in-memory cache for CSV Field Mapper uploads
const csvPreviewCache = new Map<string, string>();
function cacheCsvContent(csvContent: string): string {
  const token = `upload-${crypto.randomUUID()}.csv`;
  csvPreviewCache.set(token, csvContent);
  if (csvPreviewCache.size > 20) {
    const oldestKey = csvPreviewCache.keys().next().value;
    if (oldestKey) csvPreviewCache.delete(oldestKey);
  }
  return token;
}

const app = express();
app.set('etag', false);

const NO_CACHE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'Surrogate-Control': 'no-store',
};

const staticNoCacheOptions = {
  etag: false,
  lastModified: false,
  cacheControl: false,
  maxAge: 0,
  setHeaders: (res: Response) => {
    for (const [header, value] of Object.entries(NO_CACHE_HEADERS)) {
      res.setHeader(header, value);
    }
  },
};

app.use((_req: Request, res: Response, next: NextFunction) => {
  for (const [header, value] of Object.entries(NO_CACHE_HEADERS)) {
    res.setHeader(header, value);
  }
  next();
});

app.use(express.json({ limit: '50mb' }));

const SESSION_COOKIE_NAME = 'donorbuilder_session';

function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function getSessionTokenFromReq(req: Request): string {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

function setSessionCookie(res: Response, token: string): void {
  // Omit Max-Age and Expires so the cookie is strictly a non-persistent browser session cookie
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

function getAuthenticatedUser(req: Request): AppUser | null {
  const token = getSessionTokenFromReq(req);
  if (!token) return null;
  return db.getSessionUser(token);
}

function requireAdminUser(req: Request, res: Response): AppUser | null {
  const user = (res.locals.user as AppUser | undefined) || getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required' });
    return null;
  }
  return user;
}

// Public Authentication Routes
app.get('/api/auth/current-user', (req, res) => {
  const user = getAuthenticatedUser(req);
  res.json({ user });
});

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');
  const user = db.authenticateUser(username, password);
  if (!user) {
    res.status(401).json({ error: 'Invalid username or password, or account is disabled.' });
    return;
  }
  const session = db.createSession(user.username);
  setSessionCookie(res, session.token);
  res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getSessionTokenFromReq(req);
  if (token) {
    db.deleteSession(token);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

// Public pre-login admin status check (used by LoginView for default password hint)
app.get('/api/admin/status', (_req, res) => {
  res.json(db.getAdminStatus());
});

// Rate limiting for public password-reset endpoints (sliding 15-minute window per IP)
const PASSWORD_RESET_WINDOW_MS = 15 * 60 * 1000;
const PASSWORD_RESET_MAX_ATTEMPTS = 10;
const passwordResetAttempts = new Map<string, number[]>();

export function clearPasswordResetRateLimit(): void {
  passwordResetAttempts.clear();
}

function checkPasswordResetRateLimit(req: Request): boolean {
  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();
  const recent = (passwordResetAttempts.get(ip) || []).filter(
    (ts) => now - ts < PASSWORD_RESET_WINDOW_MS
  );
  if (recent.length >= PASSWORD_RESET_MAX_ATTEMPTS) {
    passwordResetAttempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  passwordResetAttempts.set(ip, recent);
  return true;
}

function resolvePublicAppBaseUrl(req: Request, configuredBaseUrl: string): string {
  if (configuredBaseUrl) {
    return configuredBaseUrl.replace(/\/+$/, '');
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();
  const proto = forwardedProto || req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!db.isPasswordResetConfigured()) {
    res.status(503).json({
      error:
        'Email password reset has not been configured yet. Please contact your administrator to reset your password.',
    });
    return;
  }
  if (!checkPasswordResetRateLimit(req)) {
    res.status(429).json({
      error: 'Too many password reset requests. Please wait a few minutes and try again.',
    });
    return;
  }

  const genericMessage =
    'If an active account is associated with that email address, a password reset link has been sent.';
  const issued = db.createPasswordResetToken(email, 30);
  if (issued) {
    const smtpConfig = db.getSmtpTransportConfig();
    const org = db.getOrgSettings();
    const baseUrl = resolvePublicAppBaseUrl(req, smtpConfig.app_base_url);
    const resetUrl = `${baseUrl}/?reset_token=${encodeURIComponent(issued.token)}`;
    try {
      await sendPasswordResetEmail({
        config: smtpConfig,
        toEmail: issued.user.email,
        username: issued.user.username,
        displayName: issued.user.display_name,
        orgName: org.org_name || '',
        resetUrl,
        expiresMinutes: 30,
      });
    } catch (err) {
      console.error('Failed to deliver password reset email:', err);
    }
  }

  res.json({ ok: true, message: genericMessage });
});

app.get('/api/auth/reset-password/verify', (req, res) => {
  const token = String(req.query.token || '');
  res.json(db.verifyPasswordResetToken(token));
});

app.post('/api/auth/reset-password', (req, res) => {
  if (!checkPasswordResetRateLimit(req)) {
    res.status(429).json({
      error: 'Too many password reset attempts. Please wait a few minutes and try again.',
    });
    return;
  }
  const token = String(req.body?.token || '');
  const newPassword = String(req.body?.newPassword || '');
  db.consumePasswordResetToken(token, newPassword);
  clearSessionCookie(res);
  broadcastDbChanged();
  res.json({ ok: true });
});

// Require authentication for all remaining /api/* routes
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (
    req.path === '/auth/current-user' ||
    req.path === '/auth/login' ||
    req.path === '/auth/logout' ||
    req.path === '/auth/forgot-password' ||
    req.path === '/auth/reset-password/verify' ||
    req.path === '/auth/reset-password' ||
    req.path === '/admin/status'
  ) {
    next();
    return;
  }
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (user.must_change_password && req.path !== '/auth/change-password') {
    res.status(403).json({
      error: 'You must change your temporary password before accessing the application.',
    });
    return;
  }
  res.locals.user = user;
  next();
});

// Authenticated User & Account Management Routes
app.post('/api/auth/change-password', (req, res) => {
  const user = res.locals.user as AppUser;
  db.changeOwnPassword(
    user.username,
    String(req.body?.currentPassword || ''),
    String(req.body?.newPassword || '')
  );
  broadcastDbChanged();
  res.json({ ok: true });
});

app.put('/api/auth/preferences', (req, res) => {
  const user = res.locals.user as AppUser;
  const updated = db.updateUserPreferences(user.username, {
    color_mode: req.body?.color_mode,
    table_header_theme: req.body?.table_header_theme,
    sidebar_theme: req.body?.sidebar_theme,
  });
  res.json({ user: updated });
});

app.get('/api/users', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  res.json(db.listUsers());
});

app.post('/api/users', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const rawPass = req.body?.password !== undefined ? String(req.body.password).trim() : '';
  const created = db.createUser({
    username: String(req.body?.username || ''),
    display_name: String(req.body?.display_name || ''),
    email: req.body?.email !== undefined ? String(req.body.email) : undefined,
    role: req.body?.role === 'admin' ? 'admin' : 'user',
    password: rawPass || undefined,
  });
  res.json(created);
});

app.put('/api/users/:username', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const target = String(req.params.username || '').trim().toLowerCase();
  if (target === 'admin' && admin.username !== 'admin') {
    res.status(403).json({
      error: 'Only the master admin account (@admin) can modify the Administrator account.',
    });
    return;
  }
  const updated = db.updateUser(target, req.body || {});
  res.json(updated);
});

app.delete('/api/users/:username', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const target = String(req.params.username || '').trim().toLowerCase();
  if (target === admin.username) {
    res.status(400).json({ error: 'You cannot delete your own active account.' });
    return;
  }
  if (target === 'admin') {
    res.status(403).json({ error: 'The master admin account (@admin) cannot be deleted.' });
    return;
  }
  db.deleteUser(target);
  res.json({ ok: true });
});

// SSE event stream
app.get('/api/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write('event: connected\ndata: {}\n\n');
  sseClients.add(res);
  req.on('close', () => {
    sseClients.delete(res);
  });
});

// App info
app.get('/api/app-info', (_req, res) => {
  res.json({
    name: 'DonorBuilder Web',
    version: '1.0.0',
    platform: process.platform,
    arch: process.arch,
    electronVersion: 'Web Server',
    chromeVersion: 'Browser',
    nodeVersion: process.version,
    dbPath: DB_PATH,
    counts: db.getRecordCounts(),
  });
});

// Admin security & database utilities
app.post('/api/admin/setup-passphrase', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  db.setupAdminPassphrase(String(req.body?.passphrase || ''));
  broadcastDbChanged();
  res.json(db.getAdminStatus());
});

app.post('/api/admin/verify-passphrase', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const ok = db.verifyAdminPassphrase(String(req.body?.passphrase || ''), admin.username);
  res.json({ ok });
});

// Admin-only Outbound Email (SMTP) Settings for Password Reset Links
app.get('/api/admin/smtp-settings', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  res.json(db.getSmtpSettings());
});

app.put('/api/admin/smtp-settings', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const updated = db.updateSmtpSettings(req.body || {});
  broadcastDbChanged();
  res.json(updated);
});

app.post('/api/admin/smtp-settings/test', async (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const toEmail = String(req.body?.toEmail || '').trim().toLowerCase();
  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    res.status(400).json({ error: 'Please enter a valid recipient email address for the test email.' });
    return;
  }
  const smtpConfig = db.getSmtpTransportConfig();
  if (!smtpConfig.enabled) {
    res.status(400).json({
      error: 'Please save your SMTP Host and From Email Address before sending a test email.',
    });
    return;
  }
  const org = db.getOrgSettings();
  try {
    await sendTestSmtpEmail({
      config: smtpConfig,
      toEmail,
      orgName: org.org_name || '',
      triggeredBy: admin.username,
    });
    res.json({ ok: true, sentTo: toEmail });
  } catch (err) {
    const rawMsg = (err as Error).message || 'Unable to send test email';
    const isGoogleHost = /gmail\.com$/i.test(smtpConfig.smtp_host);
    let friendlyHint = '';
    if (
      isGoogleHost &&
      /534[\s-]5\.7\.9|Application-specific password required|InvalidSecondFactor/i.test(rawMsg)
    ) {
      friendlyHint =
        ' — Google rejected a regular account password. Sign in to that Google account, visit https://myaccount.google.com/apppasswords, generate a 16-character App Password, and paste that 16-character code into the SMTP Password field.';
    } else if (/535[\s-]5\.7\.8|Username and Password not accepted|BadCredentials/i.test(rawMsg)) {
      friendlyHint = isGoogleHost
        ? ' — Google rejected the username or password. Make sure 2-Step Verification is enabled on that exact mailbox and paste a 16-character Google App Password (not your regular login password).'
        : ' — The SMTP server rejected the username or password. Verify your SMTP login and App Password / API key for this provider.';
    }
    res.status(400).json({
      error: `SMTP delivery failed: ${rawMsg}${friendlyHint}`,
    });
  }
});

// Admin-only Anonymous Donor Code Mappings
app.get('/api/admin/anonymous-codes', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  res.json(db.listAnonymousDonorCodes());
});

app.post('/api/admin/anonymous-codes', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const created = db.createAnonymousDonorCode(req.body || {});
  broadcastDbChanged();
  res.json(created);
});

app.put('/api/admin/anonymous-codes/:id', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const updated = db.updateAnonymousDonorCode(Number(req.params.id), req.body || {});
  broadcastDbChanged();
  res.json(updated);
});

app.delete('/api/admin/anonymous-codes/:id', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  db.deleteAnonymousDonorCode(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});

app.post('/api/admin/change-passphrase', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  db.changeAdminPassphrase(
    String(req.body?.currentPassphrase || ''),
    String(req.body?.newPassphrase || '')
  );
  broadcastDbChanged();
  res.json({ ok: true });
});

app.post('/api/admin/zero-out', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  if (admin.username !== 'admin') {
    res.status(403).json({
      error: 'Only the master admin account (@admin) can zero out the application.',
    });
    return;
  }
  const status = db.zeroOutForNewOrganization(
    String(req.body?.adminPassphrase || ''),
    Boolean(req.body?.resetAdminPassphrase),
    admin.username
  );
  broadcastDbChanged();
  res.json({ ok: true, status, counts: db.getRecordCounts() });
});

app.post('/api/admin/zero-out-donors', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const passphrase = String(req.body?.adminPassphrase || '');
  const result = db.zeroOutDonorData(passphrase, admin.username, !passphrase);
  broadcastDbChanged();
  res.json({ ok: true, ...result, counts: db.getRecordCounts() });
});

app.post('/api/admin/zero-out-community', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const passphrase = String(req.body?.adminPassphrase || '');
  const result = db.zeroOutCommunityData(passphrase, admin.username, !passphrase);
  broadcastDbChanged();
  res.json({ ok: true, ...result, counts: db.getRecordCounts() });
});

app.post('/api/admin/seed-demo', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const passphrase = String(req.body?.adminPassphrase || '');
  if (passphrase && !db.verifyAdminPassphrase(passphrase, admin.username)) {
    res.status(403).json({
      error: 'Administrator password verification failed. Sample data cannot overwrite an existing database.',
    });
    return;
  }
  seedDemoData(db);
  broadcastDbChanged();
  res.json({ ok: true, counts: db.getRecordCounts() });
});

// Backup & Restore SQLite
app.get('/api/backup/sqlite', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const tmpFile = path.join(os.tmpdir(), `donorbuilder-backup-${Date.now()}.sqlite`);
  db.backupTo(tmpFile);
  const stamp = new Date().toISOString().slice(0, 10);
  res.download(tmpFile, `donorbuilder-backup-${stamp}.sqlite`, () => {
    fs.rmSync(tmpFile, { force: true });
  });
});

app.post(
  '/api/restore/sqlite',
  express.raw({ type: 'application/octet-stream', limit: '100mb' }),
  (req, res) => {
    const admin = requireAdminUser(req, res);
    if (!admin) return;
    const passphrase = String(req.header('x-admin-passphrase') || '');
    if (passphrase && !db.verifyAdminPassphrase(passphrase, admin.username)) {
      res.status(403).json({
        error: 'Administrator password verification failed. Cannot restore database.',
      });
      return;
    }
    const buf = req.body as Buffer;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      res.status(400).json({ error: 'Empty SQLite backup upload.' });
      return;
    }
    const tmpFile = path.join(os.tmpdir(), `donorbuilder-restore-${Date.now()}.sqlite`);
    try {
      fs.writeFileSync(tmpFile, buf);
      db.restoreFrom(tmpFile);
      broadcastDbChanged();
      res.json({
        canceled: false,
        filePath: String(req.header('x-file-name') || 'backup.sqlite'),
        counts: db.getRecordCounts(),
      });
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
  }
);

// CSV / JSON Import & Export
app.post('/api/import/donors-csv', (req, res) => {
  const summary = db.importDonorsCsv(String(req.body?.csvContent || ''));
  broadcastDbChanged();
  res.json(summary);
});

app.post('/api/import/donations-csv', (req, res) => {
  const summary = db.importDonationsCsv(String(req.body?.csvContent || ''));
  broadcastDbChanged();
  res.json(summary);
});

app.post('/api/import/grants-csv', (req, res) => {
  const summary = db.importGrantsCsv(String(req.body?.csvContent || ''));
  broadcastDbChanged();
  res.json(summary);
});

app.post('/api/import/community-csv', (req, res) => {
  const summary = db.importCommunityContactsCsv(String(req.body?.csvContent || ''));
  broadcastDbChanged();
  res.json(summary);
});

app.post('/api/import/csv-preview', (req, res) => {
  const csvContent = String(req.body?.csvContent || '');
  const fileName = String(req.body?.fileName || 'import.csv');
  const parsed = parseCsvWithHeaders(csvContent);
  const token = cacheCsvContent(csvContent);
  const preview: CsvPreviewResult = {
    canceled: false,
    filePath: token,
    fileName,
    rawHeaders: parsed.rawHeaders,
    normalizedHeaders: parsed.normalizedHeaders,
    sampleRows: parsed.rows.slice(0, 5),
    totalRows: parsed.rows.length,
  };
  res.json(preview);
});

app.post('/api/import/mapped-csv', (req, res) => {
  const target = req.body?.target as CsvImportTarget;
  const sourcePath = String(req.body?.sourcePath || '');
  const csvContent =
    typeof req.body?.csvContent === 'string'
      ? req.body.csvContent
      : csvPreviewCache.get(sourcePath) || '';
  if (!csvContent) {
    res.status(400).json({ error: 'CSV upload session expired. Please re-select the CSV file.' });
    return;
  }
  const summary = db.importMappedCsv(target, csvContent, req.body?.columnMapping || {});
  broadcastDbChanged();
  res.json(summary);
});

app.get('/api/export/json', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const json = db.exportJsonArchive();
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="donorbuilder-archive-${stamp}.json"`
  );
  res.send(json);
});

app.post('/api/import/json', (req, res) => {
  const summary = db.importJsonArchive(String(req.body?.jsonContent || ''));
  broadcastDbChanged();
  res.json(summary);
});

app.post('/api/import/json-overwrite', (req, res) => {
  const admin = requireAdminUser(req, res);
  if (!admin) return;
  const passphrase = String(req.body?.adminPassphrase || '');
  const summary = db.overwriteFromJsonArchive(
    String(req.body?.jsonContent || ''),
    passphrase,
    admin.username,
    !passphrase
  );
  broadcastDbChanged();
  res.json(summary);
});

// Organization Settings, Logo Upload & Onboarding
app.post('/api/org/logo', (req, res) => {
  if (!requireAdminUser(req, res)) return;
  const rawName = String(req.body?.fileName || '').trim();
  const dataBase64 = String(req.body?.dataBase64 || '').trim();
  if (!rawName || !dataBase64) {
    res.status(400).json({ error: 'Missing logo filename or image data.' });
    return;
  }
  const ext = path.extname(rawName).toLowerCase();
  const allowedExts = new Set(['.png', '.jpg', '.jpeg', '.svg', '.webp', '.gif']);
  if (!allowedExts.has(ext)) {
    res.status(400).json({ error: 'Unsupported image format. Please use PNG, JPG, SVG, WEBP, or GIF.' });
    return;
  }
  const baseName = path
    .basename(rawName, ext)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64) || 'logo';
  const safeFileName = `${baseName}${ext}`;
  const buffer = Buffer.from(dataBase64, 'base64');

  const dataImagesDir = path.join(DATA_DIR, 'images');
  fs.mkdirSync(dataImagesDir, { recursive: true });
  fs.writeFileSync(path.join(dataImagesDir, safeFileName), buffer);

  try {
    const publicImagesDir = path.resolve(process.cwd(), 'public', 'images');
    fs.mkdirSync(publicImagesDir, { recursive: true });
    fs.writeFileSync(path.join(publicImagesDir, safeFileName), buffer);
  } catch {
    // Ignore if public/images is not writable in deployed environment
  }

  try {
    const distImagesDir = path.resolve(process.cwd(), 'dist', 'images');
    if (fs.existsSync(path.resolve(process.cwd(), 'dist'))) {
      fs.mkdirSync(distImagesDir, { recursive: true });
      fs.writeFileSync(path.join(distImagesDir, safeFileName), buffer);
    }
  } catch {
    // Ignore if dist/images is not writable
  }

  res.json({ canceled: false, logoUrl: `./images/${safeFileName}` });
});
app.get('/api/org', (_req, res) => {
  res.json(db.getOrgSettings());
});

app.put('/api/org', (req, res) => {
  if (
    req.body?.community_directory_title !== undefined &&
    (res.locals.user as AppUser | undefined)?.role !== 'admin'
  ) {
    res.status(403).json({ error: 'Administrator privileges required' });
    return;
  }
  const updated = db.updateOrgSettings(req.body || {});
  broadcastDbChanged();
  res.json(updated);
});

app.post('/api/org/initialize', (req, res) => {
  const updated = db.initializeNewOrganization(req.body?.settings || {}, req.body?.options);
  broadcastDbChanged();
  res.json(updated);
});

// Funds
app.get('/api/funds', (_req, res) => res.json(db.listFunds()));
app.post('/api/funds', (req, res) => {
  const fund = db.createFund(req.body);
  broadcastDbChanged();
  res.json(fund);
});
app.put('/api/funds/:id', (req, res) => {
  const fund = db.updateFund(Number(req.params.id), req.body);
  broadcastDbChanged();
  res.json(fund);
});
app.delete('/api/funds/:id', (req, res) => {
  db.deleteFund(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});

// Donors
app.get('/api/donors', (req, res) => {
  res.json(
    db.listDonors({
      search: req.query.search ? String(req.query.search) : undefined,
      donorType: req.query.donorType ? String(req.query.donorType) : undefined,
      donorTier: req.query.donorTier ? String(req.query.donorTier) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      year: req.query.year ? Number(req.query.year) : undefined,
    })
  );
});
app.get('/api/donors/:id', (req, res) => {
  res.json(db.getDonor(Number(req.params.id)));
});
app.post('/api/donors', (req, res) => {
  const donor = db.createDonor(req.body);
  broadcastDbChanged();
  res.json(donor);
});
app.put('/api/donors/:id', (req, res) => {
  const donor = db.updateDonor(Number(req.params.id), req.body);
  broadcastDbChanged();
  res.json(donor);
});
app.delete('/api/donors/:id', (req, res) => {
  db.deleteDonor(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});

// Donations
app.get('/api/donations', (req, res) => {
  res.json(
    db.listDonations({
      donorId: req.query.donorId ? Number(req.query.donorId) : undefined,
      fundId: req.query.fundId ? Number(req.query.fundId) : undefined,
      thankYouStatus: req.query.thankYouStatus ? String(req.query.thankYouStatus) : undefined,
      paymentMethod: req.query.paymentMethod ? String(req.query.paymentMethod) : undefined,
      startDate: req.query.startDate ? String(req.query.startDate) : undefined,
      endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    })
  );
});
app.get('/api/donations/:id', (req, res) => {
  res.json(db.getDonation(Number(req.params.id)));
});
app.post('/api/donations', (req, res) => {
  const donation = db.createDonation(req.body);
  broadcastDbChanged();
  res.json(donation);
});
app.put('/api/donations/:id', (req, res) => {
  const donation = db.updateDonation(Number(req.params.id), req.body);
  broadcastDbChanged();
  res.json(donation);
});
app.delete('/api/donations/:id', (req, res) => {
  db.deleteDonation(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});
app.post('/api/donations/mark-thank-you-sent', (req, res) => {
  const count = db.markThankYouSent(
    Array.isArray(req.body?.donationIds) ? req.body.donationIds : [],
    String(req.body?.sentDate || ''),
    (req.body?.method ?? '') as Parameters<typeof db.markThankYouSent>[2],
    String(req.body?.sentBy || '')
  );
  broadcastDbChanged();
  res.json({ count });
});

app.post('/api/donations/personal-delivery-printed', (req, res) => {
  const count = db.recordPersonalDeliveryPrint(
    Array.isArray(req.body?.donationIds) ? req.body.donationIds.map(Number) : []
  );
  if (count > 0) {
    broadcastDbChanged();
  }
  res.json({ count });
});

// Grantors
app.get('/api/grantors', (req, res) => {
  res.json(
    db.listGrantors({
      search: req.query.search ? String(req.query.search) : undefined,
      grantorType: req.query.grantorType ? String(req.query.grantorType) : undefined,
      relationshipStatus: req.query.relationshipStatus
        ? String(req.query.relationshipStatus)
        : undefined,
    })
  );
});
app.get('/api/grantors/:id', (req, res) => {
  res.json(db.getGrantor(Number(req.params.id)));
});
app.post('/api/grantors', (req, res) => {
  const grantor = db.createGrantor(req.body);
  broadcastDbChanged();
  res.json(grantor);
});
app.put('/api/grantors/:id', (req, res) => {
  const grantor = db.updateGrantor(Number(req.params.id), req.body);
  broadcastDbChanged();
  res.json(grantor);
});
app.delete('/api/grantors/:id', (req, res) => {
  db.deleteGrantor(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});

// Grant Applications
app.get('/api/grants', (req, res) => {
  res.json(
    db.listGrantApplications({
      grantorId: req.query.grantorId ? Number(req.query.grantorId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    })
  );
});
app.get('/api/grants/:id', (req, res) => {
  res.json(db.getGrantApplication(Number(req.params.id)));
});
app.post('/api/grants', (req, res) => {
  const grant = db.createGrantApplication(req.body);
  broadcastDbChanged();
  res.json(grant);
});
app.put('/api/grants/:id', (req, res) => {
  const grant = db.updateGrantApplication(Number(req.params.id), req.body);
  broadcastDbChanged();
  res.json(grant);
});
app.delete('/api/grants/:id', (req, res) => {
  db.deleteGrantApplication(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});

// Grant Payments
app.get('/api/grant-payments', (req, res) => {
  res.json(
    db.listGrantPayments(req.query.grantId ? Number(req.query.grantId) : undefined)
  );
});
app.post('/api/grant-payments', (req, res) => {
  const payment = db.createGrantPayment(req.body);
  broadcastDbChanged();
  res.json(payment);
});
app.delete('/api/grant-payments/:id', (req, res) => {
  db.deleteGrantPayment(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});

// Community Contacts
app.get('/api/community', (req, res) => {
  res.json(
    db.listCommunityContacts({
      search: req.query.search ? String(req.query.search) : undefined,
      category: req.query.category ? String(req.query.category) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
    })
  );
});
app.get('/api/community/:id', (req, res) => {
  res.json(db.getCommunityContact(Number(req.params.id)));
});
app.post('/api/community', (req, res) => {
  const contact = db.createCommunityContact(req.body);
  broadcastDbChanged();
  res.json(contact);
});
app.put('/api/community/:id', (req, res) => {
  const contact = db.updateCommunityContact(Number(req.params.id), req.body);
  broadcastDbChanged();
  res.json(contact);
});
app.delete('/api/community/:id', (req, res) => {
  db.deleteCommunityContact(Number(req.params.id));
  broadcastDbChanged();
  res.json({ ok: true });
});
app.post('/api/community/:id/promote', (req, res) => {
  const donor = db.promoteCommunityContactToDonor(Number(req.params.id));
  broadcastDbChanged();
  res.json(donor);
});

// Dashboard, Reports & Mailings
app.get('/api/dashboard/summary', (_req, res) => {
  res.json(db.getDashboardSummary());
});

app.get('/api/reports/bundle', (req, res) => {
  res.json(
    db.getReportsBundle(
      String(req.query.startDate || ''),
      String(req.query.endDate || ''),
      req.query.referenceYear ? Number(req.query.referenceYear) : undefined
    )
  );
});

app.get('/api/reports/tax-statements', (req, res) => {
  res.json(
    db.getAnnualTaxStatements(
      Number(req.query.year || new Date().getFullYear()),
      req.query.donorId ? Number(req.query.donorId) : undefined
    )
  );
});

app.post('/api/mailings/recipients', (req, res) => {
  res.json(db.getMailingRecipients(req.body));
});

// JSON error handler for API routes
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(400).json({ error: message });
});

// Serve uploaded custom logos from DATA_DIR/images
const dataImagesDir = path.join(DATA_DIR, 'images');
if (!fs.existsSync(dataImagesDir)) {
  fs.mkdirSync(dataImagesDir, { recursive: true });
}
app.use('/images', express.static(dataImagesDir, staticNoCacheOptions));

// Serve built React frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, staticNoCacheOptions));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'), {
      etag: false,
      lastModified: false,
      cacheControl: false,
      headers: NO_CACHE_HEADERS,
    });
  });
}

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`DonorBuilder Web server listening at http://${HOST}:${PORT}`);
    console.log(`SQLite database: ${DB_PATH}`);
  });
}

export { app, db };
