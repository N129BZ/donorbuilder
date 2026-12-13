"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = exports.app = void 0;
const express_1 = __importDefault(require("express"));
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const database_1 = require("./database");
const seed_1 = require("./seed");
const formatters_1 = require("../shared/formatters");
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DONORBUILDER_DATA_DIR || node_path_1.default.resolve(process.cwd(), 'data');
const DB_PATH = process.env.DONORBUILDER_DB_PATH || node_path_1.default.join(DATA_DIR, 'donorbuilder.sqlite');
node_fs_1.default.mkdirSync(node_path_1.default.dirname(DB_PATH), { recursive: true });
const db = new database_1.DonorDatabase(DB_PATH);
exports.db = db;
// SSE clients for real-time db:changed sync across browser tabs
const sseClients = new Set();
function broadcastDbChanged() {
    for (const res of sseClients) {
        res.write('event: db-changed\ndata: {}\n\n');
    }
}
// Short-lived in-memory cache for CSV Field Mapper uploads
const csvPreviewCache = new Map();
function cacheCsvContent(csvContent) {
    const token = `upload-${node_crypto_1.default.randomUUID()}.csv`;
    csvPreviewCache.set(token, csvContent);
    if (csvPreviewCache.size > 20) {
        const oldestKey = csvPreviewCache.keys().next().value;
        if (oldestKey)
            csvPreviewCache.delete(oldestKey);
    }
    return token;
}
const app = (0, express_1.default)();
exports.app = app;
app.use(express_1.default.json({ limit: '50mb' }));
const SESSION_COOKIE_NAME = 'donorbuilder_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
function parseCookies(header) {
    const cookies = {};
    if (!header)
        return cookies;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1)
            continue;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) {
            try {
                cookies[key] = decodeURIComponent(val);
            }
            catch {
                cookies[key] = val;
            }
        }
    }
    return cookies;
}
function getSessionTokenFromReq(req) {
    const cookies = parseCookies(req.headers.cookie);
    return cookies[SESSION_COOKIE_NAME] || '';
}
function setSessionCookie(res, token) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}`);
}
function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}
function getAuthenticatedUser(req) {
    const token = getSessionTokenFromReq(req);
    if (!token)
        return null;
    return db.getSessionUser(token);
}
function requireAdminUser(req, res) {
    const user = res.locals.user || getAuthenticatedUser(req);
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
app.get('/api/auth/status', (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json({
        authenticated: Boolean(user),
        needsSetup: !db.hasAnyUsers(),
        user,
    });
});
app.post('/api/auth/setup', (req, res) => {
    if (db.hasAnyUsers()) {
        res.status(403).json({ error: 'Initial administrator account has already been created.' });
        return;
    }
    const user = db.createInitialAdmin({
        username: String(req.body?.username || ''),
        password: String(req.body?.password || ''),
        display_name: String(req.body?.display_name || ''),
        email: String(req.body?.email || ''),
    });
    const session = db.createSession(user.id);
    setSessionCookie(res, session.token);
    res.json({ user });
});
app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '');
    const password = String(req.body?.password || '');
    let user = null;
    try {
        user = db.authenticateUser(username, password);
    }
    catch (err) {
        res.status(403).json({ error: err.message });
        return;
    }
    if (!user) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
    }
    const session = db.createSession(user.id);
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
// Require authentication for all remaining /api/* routes
app.use('/api', (req, res, next) => {
    if (req.path === '/auth/status' ||
        req.path === '/auth/setup' ||
        req.path === '/auth/login' ||
        req.path === '/auth/logout') {
        next();
        return;
    }
    const user = getAuthenticatedUser(req);
    if (!user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    res.locals.user = user;
    next();
});
// Authenticated User & Account Management Routes
app.post('/api/auth/change-password', (req, res) => {
    const user = res.locals.user;
    db.changeOwnPassword(user.id, String(req.body?.currentPassword || ''), String(req.body?.newPassword || ''));
    res.json({ ok: true });
});
app.get('/api/users', (req, res) => {
    if (!requireAdminUser(req, res))
        return;
    res.json(db.listUsers());
});
app.post('/api/users', (req, res) => {
    if (!requireAdminUser(req, res))
        return;
    const created = db.createUser({
        username: String(req.body?.username || ''),
        display_name: String(req.body?.display_name || ''),
        email: String(req.body?.email || ''),
        role: req.body?.role === 'admin' ? 'admin' : 'staff',
        password: String(req.body?.password || ''),
    });
    res.json(created);
});
app.put('/api/users/:id', (req, res) => {
    const admin = requireAdminUser(req, res);
    if (!admin)
        return;
    const updated = db.updateUser(Number(req.params.id), req.body, admin.id);
    res.json(updated);
});
app.post('/api/users/:id/reset-password', (req, res) => {
    if (!requireAdminUser(req, res))
        return;
    db.resetUserPassword(Number(req.params.id), String(req.body?.newPassword || ''));
    res.json({ ok: true });
});
app.delete('/api/users/:id', (req, res) => {
    const admin = requireAdminUser(req, res);
    if (!admin)
        return;
    db.deleteUser(Number(req.params.id), admin.id);
    res.json({ ok: true });
});
// SSE event stream
app.get('/api/events', (req, res) => {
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
app.get('/api/admin/status', (_req, res) => {
    res.json(db.getAdminStatus());
});
app.post('/api/admin/setup-passphrase', (req, res) => {
    const status = db.setupAdminPassphrase(String(req.body?.passphrase || ''));
    broadcastDbChanged();
    res.json(status);
});
app.post('/api/admin/verify-passphrase', (req, res) => {
    const ok = db.verifyAdminPassphrase(String(req.body?.passphrase || ''));
    res.json({ ok });
});
app.post('/api/admin/change-passphrase', (req, res) => {
    const ok = db.changeAdminPassphrase(String(req.body?.currentPassphrase || ''), String(req.body?.newPassphrase || ''));
    broadcastDbChanged();
    res.json({ ok });
});
app.post('/api/admin/zero-out', (req, res) => {
    const status = db.zeroOutForNewOrganization(String(req.body?.adminPassphrase || ''), Boolean(req.body?.resetAdminPassphrase));
    broadcastDbChanged();
    res.json({ ok: true, status, counts: db.getRecordCounts() });
});
app.post('/api/admin/zero-out-donors', (req, res) => {
    const result = db.zeroOutDonorData(String(req.body?.adminPassphrase || ''));
    broadcastDbChanged();
    res.json({ ok: true, ...result, counts: db.getRecordCounts() });
});
app.post('/api/admin/zero-out-community', (req, res) => {
    const result = db.zeroOutCommunityData(String(req.body?.adminPassphrase || ''));
    broadcastDbChanged();
    res.json({ ok: true, ...result, counts: db.getRecordCounts() });
});
app.post('/api/admin/seed-demo', (req, res) => {
    if (!db.isDatabaseEmpty()) {
        if (!db.verifyAdminPassphrase(String(req.body?.adminPassphrase || ''))) {
            res.status(403).json({
                error: 'Administrator password verification failed. Sample data cannot overwrite an existing database.',
            });
            return;
        }
    }
    (0, seed_1.seedDemoData)(db);
    broadcastDbChanged();
    res.json({ ok: true, counts: db.getRecordCounts() });
});
// Backup & Restore SQLite
app.get('/api/backup/sqlite', (_req, res) => {
    const tmpFile = node_path_1.default.join(node_os_1.default.tmpdir(), `donorbuilder-backup-${Date.now()}.sqlite`);
    db.backupTo(tmpFile);
    const stamp = new Date().toISOString().slice(0, 10);
    res.download(tmpFile, `donorbuilder-backup-${stamp}.sqlite`, () => {
        node_fs_1.default.rmSync(tmpFile, { force: true });
    });
});
app.post('/api/restore/sqlite', express_1.default.raw({ type: 'application/octet-stream', limit: '100mb' }), (req, res) => {
    const passphrase = String(req.header('x-admin-passphrase') || '');
    if (!db.isDatabaseEmpty() && !db.verifyAdminPassphrase(passphrase)) {
        res.status(403).json({
            error: 'Administrator password verification failed. Cannot restore database.',
        });
        return;
    }
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
        res.status(400).json({ error: 'Empty SQLite backup upload.' });
        return;
    }
    const tmpFile = node_path_1.default.join(node_os_1.default.tmpdir(), `donorbuilder-restore-${Date.now()}.sqlite`);
    try {
        node_fs_1.default.writeFileSync(tmpFile, buf);
        db.restoreFrom(tmpFile);
        broadcastDbChanged();
        res.json({
            canceled: false,
            filePath: String(req.header('x-file-name') || 'backup.sqlite'),
            counts: db.getRecordCounts(),
        });
    }
    finally {
        node_fs_1.default.rmSync(tmpFile, { force: true });
    }
});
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
    const parsed = (0, formatters_1.parseCsvWithHeaders)(csvContent);
    const token = cacheCsvContent(csvContent);
    const preview = {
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
    const target = req.body?.target;
    const sourcePath = String(req.body?.sourcePath || '');
    const csvContent = typeof req.body?.csvContent === 'string'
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
app.get('/api/export/json', (_req, res) => {
    const json = db.exportJsonArchive();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="donorbuilder-archive-${stamp}.json"`);
    res.send(json);
});
app.post('/api/import/json', (req, res) => {
    const summary = db.importJsonArchive(String(req.body?.jsonContent || ''));
    broadcastDbChanged();
    res.json(summary);
});
app.post('/api/import/json-overwrite', (req, res) => {
    const summary = db.overwriteFromJsonArchive(String(req.body?.jsonContent || ''), String(req.body?.adminPassphrase || ''));
    broadcastDbChanged();
    res.json(summary);
});
// Organization Settings & Onboarding
app.get('/api/org', (_req, res) => {
    res.json(db.getOrgSettings());
});
app.put('/api/org', (req, res) => {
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
    res.json(db.listDonors({
        search: req.query.search ? String(req.query.search) : undefined,
        donorType: req.query.donorType ? String(req.query.donorType) : undefined,
        donorTier: req.query.donorTier ? String(req.query.donorTier) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        year: req.query.year ? Number(req.query.year) : undefined,
    }));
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
    res.json(db.listDonations({
        donorId: req.query.donorId ? Number(req.query.donorId) : undefined,
        fundId: req.query.fundId ? Number(req.query.fundId) : undefined,
        thankYouStatus: req.query.thankYouStatus ? String(req.query.thankYouStatus) : undefined,
        paymentMethod: req.query.paymentMethod ? String(req.query.paymentMethod) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
    }));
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
    const count = db.markThankYouSent(Array.isArray(req.body?.donationIds) ? req.body.donationIds : [], String(req.body?.sentDate || ''), req.body?.method || 'Mail / Printed Letter', String(req.body?.sentBy || ''));
    broadcastDbChanged();
    res.json({ count });
});
// Grantors
app.get('/api/grantors', (req, res) => {
    res.json(db.listGrantors({
        search: req.query.search ? String(req.query.search) : undefined,
        grantorType: req.query.grantorType ? String(req.query.grantorType) : undefined,
        relationshipStatus: req.query.relationshipStatus
            ? String(req.query.relationshipStatus)
            : undefined,
    }));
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
    res.json(db.listGrantApplications({
        grantorId: req.query.grantorId ? Number(req.query.grantorId) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
    }));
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
    res.json(db.listGrantPayments(req.query.grantId ? Number(req.query.grantId) : undefined));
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
    res.json(db.listCommunityContacts({
        search: req.query.search ? String(req.query.search) : undefined,
        category: req.query.category ? String(req.query.category) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
    }));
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
    res.json(db.getReportsBundle(String(req.query.startDate || ''), String(req.query.endDate || ''), req.query.referenceYear ? Number(req.query.referenceYear) : undefined));
});
app.get('/api/reports/tax-statements', (req, res) => {
    res.json(db.getAnnualTaxStatements(Number(req.query.year || new Date().getFullYear()), req.query.donorId ? Number(req.query.donorId) : undefined));
});
app.post('/api/mailings/recipients', (req, res) => {
    res.json(db.getMailingRecipients(req.body));
});
// JSON error handler for API routes
app.use('/api', (err, _req, res, _next) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(400).json({ error: message });
});
// Serve built React frontend in production
const distDir = node_path_1.default.resolve(process.cwd(), 'dist');
if (node_fs_1.default.existsSync(distDir)) {
    app.use(express_1.default.static(distDir));
    app.get('/{*splat}', (_req, res) => {
        res.sendFile(node_path_1.default.join(distDir, 'index.html'));
    });
}
if (require.main === module) {
    app.listen(PORT, HOST, () => {
        console.log(`DonorBuilder Web server listening at http://${HOST}:${PORT}`);
        console.log(`SQLite database: ${DB_PATH}`);
    });
}
