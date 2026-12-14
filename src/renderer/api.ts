import type {
  AdminStatus,
  AnnualTaxStatement,
  AnonymousDonorCode,
  AnonymousDonorCodeInput,
  AppUser,
  CommunityContact,
  CommunityContactInput,
  CreateUserInput,
  CsvImportTarget,
  CsvPreviewResult,
  DashboardSummary,
  Donation,
  DonationInput,
  Donor,
  DonorInput,
  Fund,
  FundInput,
  GrantApplication,
  GrantApplicationInput,
  Grantor,
  GrantorInput,
  GrantPayment,
  GrantPaymentInput,
  ImportSummary,
  MailingRecipient,
  MenuCommand,
  OrgSettings,
  PasswordResetTokenVerification,
  ReportsBundle,
  SmtpSettings,
  SmtpSettingsInput,
  ThankYouMethod,
  UpdateUserInput,
  UserRole,
  UserThemePreferences,
} from '../shared/types';

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  arch: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  dbPath: string;
  counts: {
    donors: number;
    donations: number;
    grantors: number;
    grants: number;
    funds: number;
    communityContacts: number;
  };
}

export interface DonorApi {
  getAppInfo(): Promise<AppInfo>;
  backupDatabase(targetPath?: string): Promise<{ canceled: boolean; filePath?: string }>;
  restoreDatabase(
    adminPassphrase?: string,
    sourcePath?: string
  ): Promise<{
    canceled: boolean;
    filePath?: string;
    counts?: AppInfo['counts'];
  }>;
  seedDemoData(adminPassphrase?: string): Promise<{ ok: boolean; counts: AppInfo['counts'] }>;
  saveCsvFile(
    defaultFilename: string,
    csvContent: string,
    targetPath?: string
  ): Promise<{ canceled: boolean; filePath?: string }>;
  importDonorsCsvDialog(sourcePath?: string): Promise<ImportSummary>;
  importDonationsCsvDialog(sourcePath?: string): Promise<ImportSummary>;
  importGrantsCsvDialog(sourcePath?: string): Promise<ImportSummary>;
  importCommunityCsvDialog(sourcePath?: string): Promise<ImportSummary>;
  previewCsvFile(sourcePath?: string): Promise<CsvPreviewResult>;
  importMappedCsv(
    target: CsvImportTarget,
    sourcePath: string,
    columnMapping: Record<string, string>
  ): Promise<ImportSummary>;
  exportJsonArchiveDialog(
    targetPath?: string
  ): Promise<{ canceled: boolean; filePath?: string }>;
  importJsonArchiveDialog(sourcePath?: string): Promise<ImportSummary>;
  overwriteJsonArchiveDialog(
    adminPassphrase: string,
    sourcePath?: string
  ): Promise<ImportSummary>;
  exportCurrentViewPdf(
    defaultFilename: string,
    options?: { landscape?: boolean; pageSize?: 'Letter' | 'A4'; noMargins?: boolean },
    targetPath?: string
  ): Promise<{ canceled: boolean; filePath?: string; byteLength?: number }>;
  printCurrentView(options?: {
    noMargins?: boolean;
    landscape?: boolean;
  }): Promise<{ ok: boolean }>;
  importLogoImage(): Promise<{ canceled: boolean; logoUrl?: string }>;

  getCurrentUser(): Promise<AppUser | null>;
  login(username: string, password: string): Promise<AppUser | null>;
  logout(): Promise<{ ok: boolean }>;
  requestPasswordReset(email: string): Promise<{ ok: boolean; message: string }>;
  verifyPasswordResetToken(token: string): Promise<PasswordResetTokenVerification>;
  resetPasswordWithToken(token: string, newPassword: string): Promise<{ ok: boolean }>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean }>;
  updateUserPreferences(prefs: UserThemePreferences): Promise<AppUser>;
  listUsers(): Promise<AppUser[]>;
  createUser(input: CreateUserInput): Promise<AppUser>;
  updateUser(
    username: string,
    updates: UpdateUserInput
  ): Promise<AppUser>;
  deleteUser(username: string): Promise<{ ok: boolean }>;
  onUnauthorized(callback: () => void): () => void;

  getAdminStatus(): Promise<AdminStatus>;
  getSmtpSettings(): Promise<SmtpSettings>;
  updateSmtpSettings(input: SmtpSettingsInput): Promise<SmtpSettings>;
  sendTestSmtpEmail(toEmail: string): Promise<{ ok: boolean; sentTo: string }>;
  setupAdminPassphrase(passphrase: string): Promise<AdminStatus>;
  verifyAdminPassphrase(passphrase: string): Promise<boolean>;
  changeAdminPassphrase(
    currentPassphrase: string,
    newPassphrase: string
  ): Promise<{ ok: boolean }>;
  zeroOutForNewOrganization(
    adminPassphrase: string,
    resetAdminPassphrase?: boolean
  ): Promise<{ ok: boolean; status: AdminStatus; counts: AppInfo['counts'] }>;
  zeroOutDonorData(adminPassphrase: string): Promise<{
    ok: boolean;
    deletedDonors: number;
    deletedDonations: number;
    counts: AppInfo['counts'];
  }>;
  zeroOutCommunityData(adminPassphrase: string): Promise<{
    ok: boolean;
    deletedCommunityContacts: number;
    counts: AppInfo['counts'];
  }>;

  listAnonymousDonorCodes(): Promise<AnonymousDonorCode[]>;
  createAnonymousDonorCode(input: AnonymousDonorCodeInput): Promise<AnonymousDonorCode>;
  updateAnonymousDonorCode(
    id: number,
    input: Partial<AnonymousDonorCodeInput>
  ): Promise<AnonymousDonorCode>;
  deleteAnonymousDonorCode(id: number): Promise<{ ok: boolean }>;

  getOrgSettings(): Promise<OrgSettings>;
  updateOrgSettings(settings: Partial<OrgSettings>): Promise<OrgSettings>;
  initializeNewOrganization(
    settings: Partial<OrgSettings>,
    options?: { adminPassphrase?: string; createDefaultFund?: boolean }
  ): Promise<OrgSettings>;

  listFunds(): Promise<Fund[]>;
  createFund(input: FundInput): Promise<Fund>;
  updateFund(id: number, input: Partial<FundInput>): Promise<Fund>;
  deleteFund(id: number): Promise<void>;

  listDonors(filters?: {
    search?: string;
    donorType?: string;
    donorTier?: string;
    status?: string;
    year?: number;
  }): Promise<Donor[]>;
  getDonor(id: number): Promise<Donor | null>;
  createDonor(input: DonorInput): Promise<Donor>;
  updateDonor(id: number, input: Partial<DonorInput>): Promise<Donor>;
  deleteDonor(id: number): Promise<void>;

  listDonations(filters?: {
    donorId?: number;
    fundId?: number;
    thankYouStatus?: string;
    paymentMethod?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<Donation[]>;
  getDonation(id: number): Promise<Donation | null>;
  createDonation(input: DonationInput): Promise<Donation>;
  updateDonation(id: number, input: Partial<DonationInput>): Promise<Donation>;
  deleteDonation(id: number): Promise<void>;
  markThankYouSent(
    donationIds: number[],
    sentDate: string,
    method: ThankYouMethod,
    sentBy: string
  ): Promise<number>;
  recordPersonalDeliveryPrint(donationIds: number[]): Promise<number>;

  listGrantors(filters?: {
    search?: string;
    grantorType?: string;
    relationshipStatus?: string;
  }): Promise<Grantor[]>;
  getGrantor(id: number): Promise<Grantor | null>;
  createGrantor(input: GrantorInput): Promise<Grantor>;
  updateGrantor(id: number, input: Partial<GrantorInput>): Promise<Grantor>;
  deleteGrantor(id: number): Promise<void>;

  listGrantApplications(filters?: {
    grantorId?: number;
    status?: string;
    search?: string;
  }): Promise<GrantApplication[]>;
  getGrantApplication(id: number): Promise<GrantApplication | null>;
  createGrantApplication(input: GrantApplicationInput): Promise<GrantApplication>;
  updateGrantApplication(
    id: number,
    input: Partial<GrantApplicationInput>
  ): Promise<GrantApplication>;
  deleteGrantApplication(id: number): Promise<void>;

  listGrantPayments(grantId?: number): Promise<GrantPayment[]>;
  createGrantPayment(input: GrantPaymentInput): Promise<GrantPayment>;
  deleteGrantPayment(id: number): Promise<void>;

  listCommunityContacts(filters?: {
    search?: string;
    category?: string;
    status?: string;
  }): Promise<CommunityContact[]>;
  getCommunityContact(id: number): Promise<CommunityContact>;
  createCommunityContact(input: CommunityContactInput): Promise<CommunityContact>;
  updateCommunityContact(
    id: number,
    input: Partial<CommunityContactInput>
  ): Promise<CommunityContact>;
  deleteCommunityContact(id: number): Promise<void>;
  promoteCommunityContactToDonor(id: number): Promise<Donor>;

  getDashboardSummary(): Promise<DashboardSummary>;
  getReportsBundle(
    startDate: string,
    endDate: string,
    referenceYear?: number
  ): Promise<ReportsBundle>;
  getAnnualTaxStatements(year: number, donorId?: number): Promise<AnnualTaxStatement[]>;
  getMailingRecipients(options: {
    audience: 'donors' | 'grantors' | 'both' | 'community' | 'all';
    respectMailOptIn?: boolean;
    onlyCompleteAddresses?: boolean;
    donorTier?: string;
    communityCategory?: string;
    fundId?: number | null;
    donatedStartDate?: string;
    donatedEndDate?: string;
    minLifetimeDonated?: number;
    onlyPendingThankYou?: boolean;
    nameFormat?: 'envelope' | 'full_name' | 'organization_first';
  }): Promise<MailingRecipient[]>;

  getZoomFactor(): Promise<number>;
  setZoomFactor(factor: number): Promise<number>;
  getTheme(): Promise<'light' | 'dark'>;
  setTheme(theme: 'light' | 'dark'): Promise<'light' | 'dark'>;
  onZoomChanged(callback: (factor: number) => void): () => void;

  onMenuCommand(callback: (cmd: MenuCommand) => void): () => void;
  onDatabaseChanged(callback: () => void): () => void;
}

const ZOOM_STORAGE_KEY = 'donorbuilder.zoomFactor';
const THEME_STORAGE_KEY = 'donorbuilder.theme';
const ACTIVE_TAB_SESSION_KEY = 'donorbuilder.activeTabSession';
const TAB_UNLOADED_AT_KEY = 'donorbuilder.tabUnloadedAt';
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.5;
const zoomListeners = new Set<(factor: number) => void>();
const unauthorizedListeners = new Set<() => void>();

function clearTabSessionMarkers(): void {
  try {
    sessionStorage.removeItem(ACTIVE_TAB_SESSION_KEY);
    sessionStorage.removeItem(TAB_UNLOADED_AT_KEY);
  } catch {
    // Ignore storage errors
  }
}

function notifyUnauthorized(): void {
  clearTabSessionMarkers();
  for (const cb of unauthorizedListeners) {
    cb();
  }
}

function clampZoom(factor: number): number {
  if (!Number.isFinite(factor)) return 1.0;
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, factor)) * 100) / 100;
}

function applyZoomToDocument(factor: number): void {
  if (typeof document !== 'undefined') {
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom =
      String(factor);
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/')) {
      notifyUnauthorized();
    }
    const msg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  const q = sp.toString();
  return q ? `?${q}` : '';
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pickLocalFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files?.[0] || null));
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

function emptyImportSummary(): ImportSummary {
  return {
    canceled: true,
    donorsImported: 0,
    donationsImported: 0,
    grantorsImported: 0,
    grantsImported: 0,
    fundsImported: 0,
    communityContactsImported: 0,
    skipped: 0,
  };
}

function printWithPageOptions(
  options?: {
    noMargins?: boolean;
    landscape?: boolean;
    pageSize?: 'Letter' | 'A4';
  },
  defaultFilename?: string
): void {
  const size = options?.pageSize || 'Letter';
  const orientation = options?.landscape ? 'landscape' : 'portrait';
  const margin = options?.noMargins ? '0' : '0.4in';
  const style = document.createElement('style');
  style.textContent = `@media print { @page { size: ${size} ${orientation}; margin: ${margin}; } }`;
  document.head.appendChild(style);

  const previousTitle = document.title;
  const desiredTitle = defaultFilename
    ? defaultFilename.replace(/\.pdf$/i, '').trim()
    : '';
  if (desiredTitle) {
    document.title = desiredTitle;
  }

  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    style.remove();
    if (desiredTitle) {
      document.title = previousTitle;
    }
    window.removeEventListener('afterprint', restore);
  };

  window.addEventListener('afterprint', restore, { once: true });
  try {
    window.print();
  } catch (err) {
    restore();
    throw err;
  }
}

class HttpDonorApi implements DonorApi {
  constructor() {
    try {
      const saved = Number(localStorage.getItem(ZOOM_STORAGE_KEY) || '1');
      applyZoomToDocument(clampZoom(saved));
    } catch {
      // Ignore storage errors
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => {
        try {
          if (sessionStorage.getItem(ACTIVE_TAB_SESSION_KEY) === '1') {
            sessionStorage.setItem(TAB_UNLOADED_AT_KEY, String(Date.now()));
          }
        } catch {
          // Ignore storage errors
        }
      });
    }
  }

  getAppInfo(): Promise<AppInfo> {
    return requestJson('/api/app-info');
  }

  async backupDatabase(): Promise<{ canceled: boolean; filePath?: string }> {
    const res = await fetch('/api/backup/sqlite', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to download SQLite backup');
    const blob = await res.blob();
    const filename = `donorbuilder-backup-${new Date().toISOString().slice(0, 10)}.sqlite`;
    triggerBrowserDownload(blob, filename);
    return { canceled: false, filePath: filename };
  }

  async restoreDatabase(adminPassphrase?: string): Promise<{
    canceled: boolean;
    filePath?: string;
    counts?: AppInfo['counts'];
  }> {
    const file = await pickLocalFile('.sqlite,.db,application/octet-stream');
    if (!file) return { canceled: true };
    const buf = await file.arrayBuffer();
    const res = await fetch('/api/restore/sqlite', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-admin-passphrase': adminPassphrase || '',
        'x-file-name': file.name,
      },
      body: buf,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Restore failed');
    return data;
  }

  seedDemoData(adminPassphrase?: string): Promise<{ ok: boolean; counts: AppInfo['counts'] }> {
    return requestJson('/api/admin/seed-demo', {
      method: 'POST',
      body: JSON.stringify({ adminPassphrase }),
    });
  }

  async saveCsvFile(
    defaultFilename: string,
    csvContent: string
  ): Promise<{ canceled: boolean; filePath?: string }> {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    triggerBrowserDownload(blob, defaultFilename);
    return { canceled: false, filePath: defaultFilename };
  }

  private async importCsvViaPicker(endpoint: string): Promise<ImportSummary> {
    const file = await pickLocalFile('.csv,text/csv');
    if (!file) return emptyImportSummary();
    const csvContent = await file.text();
    return requestJson<ImportSummary>(endpoint, {
      method: 'POST',
      body: JSON.stringify({ csvContent }),
    });
  }

  importDonorsCsvDialog(): Promise<ImportSummary> {
    return this.importCsvViaPicker('/api/import/donors-csv');
  }

  importDonationsCsvDialog(): Promise<ImportSummary> {
    return this.importCsvViaPicker('/api/import/donations-csv');
  }

  importGrantsCsvDialog(): Promise<ImportSummary> {
    return this.importCsvViaPicker('/api/import/grants-csv');
  }

  importCommunityCsvDialog(): Promise<ImportSummary> {
    return this.importCsvViaPicker('/api/import/community-csv');
  }

  async previewCsvFile(): Promise<CsvPreviewResult> {
    const file = await pickLocalFile('.csv,text/csv');
    if (!file) {
      return {
        canceled: true,
        rawHeaders: [],
        normalizedHeaders: [],
        sampleRows: [],
        totalRows: 0,
      };
    }
    const csvContent = await file.text();
    return requestJson<CsvPreviewResult>('/api/import/csv-preview', {
      method: 'POST',
      body: JSON.stringify({ csvContent, fileName: file.name }),
    });
  }

  importMappedCsv(
    target: CsvImportTarget,
    sourcePath: string,
    columnMapping: Record<string, string>
  ): Promise<ImportSummary> {
    return requestJson('/api/import/mapped-csv', {
      method: 'POST',
      body: JSON.stringify({ target, sourcePath, columnMapping }),
    });
  }

  async exportJsonArchiveDialog(): Promise<{ canceled: boolean; filePath?: string }> {
    const res = await fetch('/api/export/json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to export JSON archive');
    const blob = await res.blob();
    const filename = `donorbuilder-archive-${new Date().toISOString().slice(0, 10)}.json`;
    triggerBrowserDownload(blob, filename);
    return { canceled: false, filePath: filename };
  }

  async importJsonArchiveDialog(): Promise<ImportSummary> {
    const file = await pickLocalFile('.json,application/json');
    if (!file) return emptyImportSummary();
    const jsonContent = await file.text();
    return requestJson<ImportSummary>('/api/import/json', {
      method: 'POST',
      body: JSON.stringify({ jsonContent }),
    });
  }

  async overwriteJsonArchiveDialog(adminPassphrase: string): Promise<ImportSummary> {
    const file = await pickLocalFile('.json,application/json');
    if (!file) return emptyImportSummary();
    const jsonContent = await file.text();
    return requestJson<ImportSummary>('/api/import/json-overwrite', {
      method: 'POST',
      body: JSON.stringify({ jsonContent, adminPassphrase }),
    });
  }

  async exportCurrentViewPdf(
    defaultFilename: string,
    options?: { landscape?: boolean; pageSize?: 'Letter' | 'A4'; noMargins?: boolean }
  ): Promise<{ canceled: boolean; filePath?: string; byteLength?: number }> {
    printWithPageOptions(options, defaultFilename);
    return { canceled: false, filePath: defaultFilename };
  }

  async printCurrentView(options?: {
    noMargins?: boolean;
    landscape?: boolean;
  }): Promise<{ ok: boolean }> {
    printWithPageOptions(options);
    return { ok: true };
  }

  getAdminStatus(): Promise<AdminStatus> {
    return requestJson('/api/admin/status');
  }

  getSmtpSettings(): Promise<SmtpSettings> {
    return requestJson('/api/admin/smtp-settings');
  }

  updateSmtpSettings(input: SmtpSettingsInput): Promise<SmtpSettings> {
    return requestJson('/api/admin/smtp-settings', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  sendTestSmtpEmail(toEmail: string): Promise<{ ok: boolean; sentTo: string }> {
    return requestJson('/api/admin/smtp-settings/test', {
      method: 'POST',
      body: JSON.stringify({ toEmail }),
    });
  }

  setupAdminPassphrase(passphrase: string): Promise<AdminStatus> {
    return requestJson('/api/admin/setup-passphrase', {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    });
  }

  async verifyAdminPassphrase(passphrase: string): Promise<boolean> {
    const res = await requestJson<{ ok: boolean }>('/api/admin/verify-passphrase', {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    });
    return res.ok;
  }

  changeAdminPassphrase(
    currentPassphrase: string,
    newPassphrase: string
  ): Promise<{ ok: boolean }> {
    return requestJson('/api/admin/change-passphrase', {
      method: 'POST',
      body: JSON.stringify({ currentPassphrase, newPassphrase }),
    });
  }

  zeroOutForNewOrganization(
    adminPassphrase: string,
    resetAdminPassphrase?: boolean
  ): Promise<{ ok: boolean; status: AdminStatus; counts: AppInfo['counts'] }> {
    return requestJson('/api/admin/zero-out', {
      method: 'POST',
      body: JSON.stringify({ adminPassphrase, resetAdminPassphrase }),
    });
  }

  zeroOutDonorData(adminPassphrase: string): Promise<{
    ok: boolean;
    deletedDonors: number;
    deletedDonations: number;
    counts: AppInfo['counts'];
  }> {
    return requestJson('/api/admin/zero-out-donors', {
      method: 'POST',
      body: JSON.stringify({ adminPassphrase }),
    });
  }

  zeroOutCommunityData(adminPassphrase: string): Promise<{
    ok: boolean;
    deletedCommunityContacts: number;
    counts: AppInfo['counts'];
  }> {
    return requestJson('/api/admin/zero-out-community', {
      method: 'POST',
      body: JSON.stringify({ adminPassphrase }),
    });
  }

  listAnonymousDonorCodes(): Promise<AnonymousDonorCode[]> {
    return requestJson('/api/admin/anonymous-codes');
  }

  createAnonymousDonorCode(input: AnonymousDonorCodeInput): Promise<AnonymousDonorCode> {
    return requestJson('/api/admin/anonymous-codes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateAnonymousDonorCode(
    id: number,
    input: Partial<AnonymousDonorCodeInput>
  ): Promise<AnonymousDonorCode> {
    return requestJson(`/api/admin/anonymous-codes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  deleteAnonymousDonorCode(id: number): Promise<{ ok: boolean }> {
    return requestJson(`/api/admin/anonymous-codes/${id}`, {
      method: 'DELETE',
    });
  }

  getOrgSettings(): Promise<OrgSettings> {
    return requestJson('/api/org');
  }

  updateOrgSettings(settings: Partial<OrgSettings>): Promise<OrgSettings> {
    return requestJson('/api/org', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  }

  initializeNewOrganization(
    settings: Partial<OrgSettings>,
    options?: { adminPassphrase?: string; createDefaultFund?: boolean }
  ): Promise<OrgSettings> {
    return requestJson('/api/org/initialize', {
      method: 'POST',
      body: JSON.stringify({ settings, options }),
    });
  }

  listFunds(): Promise<Fund[]> {
    return requestJson('/api/funds');
  }

  createFund(input: FundInput): Promise<Fund> {
    return requestJson('/api/funds', { method: 'POST', body: JSON.stringify(input) });
  }

  updateFund(id: number, input: Partial<FundInput>): Promise<Fund> {
    return requestJson(`/api/funds/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async deleteFund(id: number): Promise<void> {
    await requestJson(`/api/funds/${id}`, { method: 'DELETE' });
  }

  listDonors(filters?: {
    search?: string;
    donorType?: string;
    donorTier?: string;
    status?: string;
    year?: number;
  }): Promise<Donor[]> {
    return requestJson(`/api/donors${buildQuery(filters || {})}`);
  }

  getDonor(id: number): Promise<Donor | null> {
    return requestJson(`/api/donors/${id}`);
  }

  createDonor(input: DonorInput): Promise<Donor> {
    return requestJson('/api/donors', { method: 'POST', body: JSON.stringify(input) });
  }

  updateDonor(id: number, input: Partial<DonorInput>): Promise<Donor> {
    return requestJson(`/api/donors/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async deleteDonor(id: number): Promise<void> {
    await requestJson(`/api/donors/${id}`, { method: 'DELETE' });
  }

  listDonations(filters?: {
    donorId?: number;
    fundId?: number;
    thankYouStatus?: string;
    paymentMethod?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<Donation[]> {
    return requestJson(`/api/donations${buildQuery(filters || {})}`);
  }

  getDonation(id: number): Promise<Donation | null> {
    return requestJson(`/api/donations/${id}`);
  }

  createDonation(input: DonationInput): Promise<Donation> {
    return requestJson('/api/donations', { method: 'POST', body: JSON.stringify(input) });
  }

  updateDonation(id: number, input: Partial<DonationInput>): Promise<Donation> {
    return requestJson(`/api/donations/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async deleteDonation(id: number): Promise<void> {
    await requestJson(`/api/donations/${id}`, { method: 'DELETE' });
  }

  async markThankYouSent(
    donationIds: number[],
    sentDate: string,
    method: ThankYouMethod,
    sentBy: string
  ): Promise<number> {
    const res = await requestJson<{ count: number }>('/api/donations/mark-thank-you-sent', {
      method: 'POST',
      body: JSON.stringify({ donationIds, sentDate, method, sentBy }),
    });
    return res.count;
  }

  async recordPersonalDeliveryPrint(donationIds: number[]): Promise<number> {
    const res = await requestJson<{ count: number }>(
      '/api/donations/personal-delivery-printed',
      {
        method: 'POST',
        body: JSON.stringify({ donationIds }),
      }
    );
    return res.count;
  }

  listGrantors(filters?: {
    search?: string;
    grantorType?: string;
    relationshipStatus?: string;
  }): Promise<Grantor[]> {
    return requestJson(`/api/grantors${buildQuery(filters || {})}`);
  }

  getGrantor(id: number): Promise<Grantor | null> {
    return requestJson(`/api/grantors/${id}`);
  }

  createGrantor(input: GrantorInput): Promise<Grantor> {
    return requestJson('/api/grantors', { method: 'POST', body: JSON.stringify(input) });
  }

  updateGrantor(id: number, input: Partial<GrantorInput>): Promise<Grantor> {
    return requestJson(`/api/grantors/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async deleteGrantor(id: number): Promise<void> {
    await requestJson(`/api/grantors/${id}`, { method: 'DELETE' });
  }

  listGrantApplications(filters?: {
    grantorId?: number;
    status?: string;
    search?: string;
  }): Promise<GrantApplication[]> {
    return requestJson(`/api/grants${buildQuery(filters || {})}`);
  }

  getGrantApplication(id: number): Promise<GrantApplication | null> {
    return requestJson(`/api/grants/${id}`);
  }

  createGrantApplication(input: GrantApplicationInput): Promise<GrantApplication> {
    return requestJson('/api/grants', { method: 'POST', body: JSON.stringify(input) });
  }

  updateGrantApplication(
    id: number,
    input: Partial<GrantApplicationInput>
  ): Promise<GrantApplication> {
    return requestJson(`/api/grants/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async deleteGrantApplication(id: number): Promise<void> {
    await requestJson(`/api/grants/${id}`, { method: 'DELETE' });
  }

  listGrantPayments(grantId?: number): Promise<GrantPayment[]> {
    return requestJson(`/api/grant-payments${buildQuery({ grantId })}`);
  }

  createGrantPayment(input: GrantPaymentInput): Promise<GrantPayment> {
    return requestJson('/api/grant-payments', { method: 'POST', body: JSON.stringify(input) });
  }

  async deleteGrantPayment(id: number): Promise<void> {
    await requestJson(`/api/grant-payments/${id}`, { method: 'DELETE' });
  }

  listCommunityContacts(filters?: {
    search?: string;
    category?: string;
    status?: string;
  }): Promise<CommunityContact[]> {
    return requestJson(`/api/community${buildQuery(filters || {})}`);
  }

  getCommunityContact(id: number): Promise<CommunityContact> {
    return requestJson(`/api/community/${id}`);
  }

  createCommunityContact(input: CommunityContactInput): Promise<CommunityContact> {
    return requestJson('/api/community', { method: 'POST', body: JSON.stringify(input) });
  }

  updateCommunityContact(
    id: number,
    input: Partial<CommunityContactInput>
  ): Promise<CommunityContact> {
    return requestJson(`/api/community/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async deleteCommunityContact(id: number): Promise<void> {
    await requestJson(`/api/community/${id}`, { method: 'DELETE' });
  }

  promoteCommunityContactToDonor(id: number): Promise<Donor> {
    return requestJson(`/api/community/${id}/promote`, { method: 'POST' });
  }

  getDashboardSummary(): Promise<DashboardSummary> {
    return requestJson('/api/dashboard/summary');
  }

  getReportsBundle(
    startDate: string,
    endDate: string,
    referenceYear?: number
  ): Promise<ReportsBundle> {
    return requestJson(
      `/api/reports/bundle${buildQuery({ startDate, endDate, referenceYear })}`
    );
  }

  getAnnualTaxStatements(year: number, donorId?: number): Promise<AnnualTaxStatement[]> {
    return requestJson(`/api/reports/tax-statements${buildQuery({ year, donorId })}`);
  }

  getMailingRecipients(options: {
    audience: 'donors' | 'grantors' | 'both' | 'community' | 'all';
    respectMailOptIn?: boolean;
    onlyCompleteAddresses?: boolean;
    donorTier?: string;
    communityCategory?: string;
    fundId?: number | null;
    donatedStartDate?: string;
    donatedEndDate?: string;
    minLifetimeDonated?: number;
    onlyPendingThankYou?: boolean;
    nameFormat?: 'envelope' | 'full_name' | 'organization_first';
  }): Promise<MailingRecipient[]> {
    return requestJson('/api/mailings/recipients', {
      method: 'POST',
      body: JSON.stringify(options),
    });
  }

  async importLogoImage(): Promise<{ canceled: boolean; logoUrl?: string }> {
    const file = await pickLocalFile('.png,.jpg,.jpeg,.svg,.webp,.gif,image/*');
    if (!file) {
      return { canceled: true };
    }
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const dataBase64 = btoa(binary);
    return requestJson('/api/org/logo', {
      method: 'POST',
      body: JSON.stringify({ fileName: file.name, dataBase64 }),
    });
  }

  async getCurrentUser(): Promise<AppUser | null> {
    let hasLiveTabSession = false;
    try {
      hasLiveTabSession = sessionStorage.getItem(ACTIVE_TAB_SESSION_KEY) === '1';
      const unloadedAtRaw = sessionStorage.getItem(TAB_UNLOADED_AT_KEY);
      if (unloadedAtRaw) {
        sessionStorage.removeItem(TAB_UNLOADED_AT_KEY);
        const navEntry =
          typeof performance !== 'undefined'
            ? (performance.getEntriesByType?.('navigation')?.[0] as
                | PerformanceNavigationTiming
                | undefined)
            : undefined;
        const isLiveReload =
          navEntry?.type === 'reload' && Date.now() - Number(unloadedAtRaw) < 10000;
        if (!isLiveReload) {
          hasLiveTabSession = false;
        }
      }
    } catch {
      hasLiveTabSession = false;
    }

    if (!hasLiveTabSession) {
      clearTabSessionMarkers();
      await requestJson('/api/auth/logout', { method: 'POST' }).catch(() => {});
      return null;
    }

    const res = await requestJson<{ user: AppUser | null }>('/api/auth/current-user');
    if (!res.user) {
      clearTabSessionMarkers();
      return null;
    }
    return res.user;
  }

  async login(username: string, password: string): Promise<AppUser | null> {
    try {
      const res = await requestJson<{ user: AppUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      if (res.user) {
        try {
          sessionStorage.setItem(ACTIVE_TAB_SESSION_KEY, '1');
          sessionStorage.removeItem(TAB_UNLOADED_AT_KEY);
        } catch {
          // Ignore storage errors
        }
      }
      return res.user ?? null;
    } catch {
      return null;
    }
  }

  async logout(): Promise<{ ok: boolean }> {
    clearTabSessionMarkers();
    return requestJson('/api/auth/logout', {
      method: 'POST',
    });
  }

  requestPasswordReset(email: string): Promise<{ ok: boolean; message: string }> {
    return requestJson('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  verifyPasswordResetToken(token: string): Promise<PasswordResetTokenVerification> {
    return requestJson(`/api/auth/reset-password/verify${buildQuery({ token })}`);
  }

  resetPasswordWithToken(token: string, newPassword: string): Promise<{ ok: boolean }> {
    return requestJson('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  }

  changeOwnPassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean }> {
    return requestJson('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async updateUserPreferences(prefs: UserThemePreferences): Promise<AppUser> {
    const res = await requestJson<{ user: AppUser }>('/api/auth/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
    return res.user;
  }

  listUsers(): Promise<AppUser[]> {
    return requestJson('/api/users');
  }

  createUser(input: CreateUserInput): Promise<AppUser> {
    return requestJson('/api/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateUser(
    username: string,
    updates: UpdateUserInput
  ): Promise<AppUser> {
    return requestJson(`/api/users/${encodeURIComponent(username)}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  deleteUser(username: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/users/${encodeURIComponent(username)}`, {
      method: 'DELETE',
    });
  }

  onUnauthorized(callback: () => void): () => void {
    unauthorizedListeners.add(callback);
    return () => {
      unauthorizedListeners.delete(callback);
    };
  }

  async getZoomFactor(): Promise<number> {
    try {
      return clampZoom(Number(localStorage.getItem(ZOOM_STORAGE_KEY) || '1'));
    } catch {
      return 1.0;
    }
  }

  async setZoomFactor(factor: number): Promise<number> {
    const clamped = clampZoom(factor);
    try {
      localStorage.setItem(ZOOM_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
    applyZoomToDocument(clamped);
    for (const cb of zoomListeners) cb(clamped);
    return clamped;
  }

  async getTheme(): Promise<'light' | 'dark'> {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  async setTheme(theme: 'light' | 'dark'): Promise<'light' | 'dark'> {
    const normalized: 'light' | 'dark' = theme === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
    return normalized;
  }

  onZoomChanged(callback: (factor: number) => void): () => void {
    zoomListeners.add(callback);
    return () => {
      zoomListeners.delete(callback);
    };
  }

  onMenuCommand(_callback: (cmd: MenuCommand) => void): () => void {
    return () => {};
  }

  onDatabaseChanged(callback: () => void): () => void {
    if (typeof EventSource === 'undefined') return () => {};
    const es = new EventSource('/api/events');
    const handler = () => callback();
    es.addEventListener('db-changed', handler);
    return () => {
      es.removeEventListener('db-changed', handler);
      es.close();
    };
  }
}

export const api: DonorApi = new HttpDonorApi();
