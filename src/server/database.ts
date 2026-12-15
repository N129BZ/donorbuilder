import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminStatus,
  AnnualTaxStatement,
  AnonymousDonorCode,
  AnonymousDonorCodeInput,
  AppUser,
  CommunityCategory,
  CommunityContact,
  CommunityContactInput,
  CommunityStatus,
  CreateUserInput,
  CsvImportTarget,
  DashboardSummary,
  Donation,
  DonationInput,
  Donor,
  DonorInput,
  DonorRetentionRecord,
  DonorStatus,
  DonorTier,
  DonorType,
  Fund,
  FundInput,
  GrantApplication,
  GrantApplicationInput,
  Grantor,
  GrantorInput,
  GrantPayment,
  GrantPaymentInput,
  GrantStatus,
  ImportSummary,
  MailingRecipient,
  OrgSettings,
  PasswordResetTokenVerification,
  ReportsBundle,
  SidebarTheme,
  SmtpSettings,
  SmtpSettingsInput,
  TableHeaderTheme,
  ThankYouMethod,
  UpdateUserInput,
  UserRole,
  UserThemePreferences,
} from '../shared/types';
import {
  computeDonorDisplayName,
  computeEnvelopeName,
  computeSalutation,
  parseCsvString,
  parseCsvWithHeaders,
  parsePersonOrCoupleName,
  parseSmartDonorCsvRow,
} from '../shared/formatters';
import { applyColumnMappingToRow } from '../shared/csvMapping';
import {
  inferSmtpProviderFromHost,
  isValidSmtpProviderId,
} from '../shared/smtpProviders';

const BLANK_ORG_SETTINGS: OrgSettings = {
  org_name: '',
  tagline: '',
  ein: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'USA',
  phone: '',
  email: '',
  website: '',
  signatory_name: '',
  signatory_title: '',
  thank_you_template: `Dear {{salutation}},

On behalf of {{org_name}}, thank you sincerely for your generous gift of {{amount}} received on {{donation_date}} in support of our {{fund_name}}.{{tribute_note}}

Your partnership directly sustains our mission and makes a lasting impact in our community.

{{tax_statement}}`,
  personal_delivery_thank_you_template: `On behalf of {{org_name}}, thank you sincerely for your generous gift of {{amount}} received on {{donation_date}} in support of our {{fund_name}}.{{tribute_note}}

Your partnership directly sustains our mission and makes a lasting impact in our community.

{{tax_statement}}`,
  tax_statement_boilerplate:
    'No goods or services were provided in exchange for this contribution. {{org_name}} is a registered 501(c)(3) tax-exempt non-profit organization (EIN: {{ein}}). Please retain this letter for your tax records.',
  document_header_template:
    '{{address_line1}}\n{{city_state_zip}}\n{{phone}}\nEIN: {{ein}}',
  tax_statement_body_template:
    'Dear {{salutation}}, thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}',
  personal_delivery_tax_statement_body_template:
    'Thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}',
  tax_statement_footer_template:
    'With sincere thanks for your support in {{year}},\n\n{{signature}}\n{{signatory_name}}\n{{signatory_title}}\n{{org_name}}',
  tax_statement_table_font_size: 10,
  tax_statement_table_header_font_size: 10,
  document_top_margin_in: 0.75,
  document_bottom_margin_in: 0.75,
  document_header_font_size: 12,
  thank_you_body_font_size: 14,
  tax_statement_body_font_size: 14,
  document_footer_font_size: 12,
  thank_you_logo_enabled: true,
  thank_you_logo_url: './images/donorbuilder-icon.svg',
  thank_you_logo_position: 'top-left',
  thank_you_logo_height: 56,
  thank_you_logo_offset_x: 0,
  thank_you_logo_offset_y: 0,
  thank_you_signature_enabled: false,
  thank_you_signature_font: 'Great Vibes',
  thank_you_signature_text: '',
  thank_you_signature_size: 32,
  thank_you_signature_color: '#1e3a8a',
  default_donation_fund_id: null,
  fiscal_year_start_month: 1,
  currency_symbol: '$',
  gift_amount_increment: 1,
  community_directory_title: 'Community Directory',
  table_header_theme: 'emerald',
  org_initialized: false,
};

function hashPassphrase(passphrase: string, saltHex?: string): string {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passphrase, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassphraseHash(passphrase: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const candidateHex = crypto.scryptSync(passphrase, salt, 64).toString('hex');
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(candidateHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface MailingFilterOptions {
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
}

export class DonorDatabase {
  private db!: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    this.openConnection();
  }

  private openConnection(): void {
    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.initializeSchema();
  }

  public close(): void {
    if (this.db) {
      this.db.close();
    }
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS org_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_security (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS funds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        code TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        goal_amount REAL NOT NULL DEFAULT 0,
        is_restricted INTEGER NOT NULL DEFAULT 0,
        can_receive_grants INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS donors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        donor_type TEXT NOT NULL DEFAULT 'Individual',
        title TEXT NOT NULL DEFAULT '',
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        organization_name TEXT NOT NULL DEFAULT '',
        envelope_name TEXT NOT NULL DEFAULT '',
        salutation TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        alt_phone TEXT NOT NULL DEFAULT '',
        preferred_contact TEXT NOT NULL DEFAULT 'Email',
        address_line1 TEXT NOT NULL DEFAULT '',
        address_line2 TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        postal_code TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'USA',
        opt_in_mail INTEGER NOT NULL DEFAULT 1,
        opt_in_email INTEGER NOT NULL DEFAULT 1,
        is_anonymous_default INTEGER NOT NULL DEFAULT 0,
        employer TEXT NOT NULL DEFAULT '',
        matching_gift_eligible INTEGER NOT NULL DEFAULT 0,
        donor_tier TEXT NOT NULL DEFAULT 'Standard',
        tags TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Active',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS donations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        donor_id INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
        fund_id INTEGER REFERENCES funds(id) ON DELETE SET NULL,
        donation_date TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount >= 0),
        tax_deductible_amount REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL DEFAULT 'Check',
        reference_number TEXT NOT NULL DEFAULT '',
        donation_type TEXT NOT NULL DEFAULT 'One-Time',
        campaign_name TEXT NOT NULL DEFAULT '',
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        goods_services_provided INTEGER NOT NULL DEFAULT 0,
        goods_services_description TEXT NOT NULL DEFAULT '',
        goods_services_value REAL NOT NULL DEFAULT 0,
        in_kind_description TEXT NOT NULL DEFAULT '',
        tribute_type TEXT NOT NULL DEFAULT '',
        tribute_name TEXT NOT NULL DEFAULT '',
        personal_delivery INTEGER NOT NULL DEFAULT 0,
        thank_you_status TEXT NOT NULL DEFAULT 'Pending',
        thank_you_sent_date TEXT NOT NULL DEFAULT '',
        thank_you_method TEXT NOT NULL DEFAULT '',
        thank_you_sent_by TEXT NOT NULL DEFAULT '',
        receipt_number TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS grantors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        organization_name TEXT NOT NULL,
        grantor_type TEXT NOT NULL DEFAULT 'Private Foundation',
        contact_name TEXT NOT NULL DEFAULT '',
        contact_title TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        website TEXT NOT NULL DEFAULT '',
        portal_url TEXT NOT NULL DEFAULT '',
        ein TEXT NOT NULL DEFAULT '',
        address_line1 TEXT NOT NULL DEFAULT '',
        address_line2 TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        postal_code TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'USA',
        typical_grant_min REAL NOT NULL DEFAULT 0,
        typical_grant_max REAL NOT NULL DEFAULT 0,
        focus_areas TEXT NOT NULL DEFAULT '',
        application_guidelines TEXT NOT NULL DEFAULT '',
        relationship_status TEXT NOT NULL DEFAULT 'Prospect',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS grant_applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        grantor_id INTEGER NOT NULL REFERENCES grantors(id) ON DELETE CASCADE,
        fund_id INTEGER REFERENCES funds(id) ON DELETE SET NULL,
        grant_title TEXT NOT NULL,
        grant_number TEXT NOT NULL DEFAULT '',
        program_area TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Researching',
        loi_due_date TEXT NOT NULL DEFAULT '',
        application_deadline TEXT NOT NULL DEFAULT '',
        submitted_date TEXT NOT NULL DEFAULT '',
        decision_date TEXT NOT NULL DEFAULT '',
        project_start_date TEXT NOT NULL DEFAULT '',
        project_end_date TEXT NOT NULL DEFAULT '',
        next_report_due_date TEXT NOT NULL DEFAULT '',
        amount_requested REAL NOT NULL DEFAULT 0,
        amount_awarded REAL NOT NULL DEFAULT 0,
        match_required REAL NOT NULL DEFAULT 0,
        lead_writer TEXT NOT NULL DEFAULT '',
        restrictions TEXT NOT NULL DEFAULT '',
        reporting_requirements TEXT NOT NULL DEFAULT '',
        acknowledgment_sent INTEGER NOT NULL DEFAULT 0,
        acknowledgment_date TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS grant_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        grant_id INTEGER NOT NULL REFERENCES grant_applications(id) ON DELETE CASCADE,
        payment_date TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount >= 0),
        payment_method TEXT NOT NULL DEFAULT 'Check',
        reference_number TEXT NOT NULL DEFAULT '',
        thank_you_sent INTEGER NOT NULL DEFAULT 0,
        thank_you_date TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS community_contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        organization_name TEXT NOT NULL DEFAULT '',
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        address_line1 TEXT NOT NULL DEFAULT '',
        address_line2 TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        postal_code TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'USA',
        category TEXT NOT NULL DEFAULT 'Chamber Member',
        opt_in_email INTEGER NOT NULL DEFAULT 1,
        opt_in_mail INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'Active',
        tags TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_donations_donor_id ON donations(donor_id);
      CREATE INDEX IF NOT EXISTS idx_donations_date ON donations(donation_date);
      CREATE INDEX IF NOT EXISTS idx_donations_thank_you ON donations(thank_you_status);
      CREATE INDEX IF NOT EXISTS idx_grants_grantor_id ON grant_applications(grantor_id);
      CREATE INDEX IF NOT EXISTS idx_grants_status ON grant_applications(status);
      CREATE INDEX IF NOT EXISTS idx_grant_payments_grant_id ON grant_payments(grant_id);
      CREATE INDEX IF NOT EXISTS idx_community_category ON community_contacts(category);
      CREATE INDEX IF NOT EXISTS idx_community_status ON community_contacts(status);

      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'user',
        password_hash TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        must_change_password INTEGER NOT NULL DEFAULT 0,
        color_mode TEXT NOT NULL DEFAULT 'light',
        table_header_theme TEXT NOT NULL DEFAULT 'emerald',
        sidebar_theme TEXT NOT NULL DEFAULT 'slate-dark',
        last_login_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS user_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        used_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
      CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON password_reset_tokens(expires_at);

      CREATE TABLE IF NOT EXISTS anonymous_donor_codes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE COLLATE NOCASE,
        donor_name TEXT NOT NULL DEFAULT '',
        donor_type TEXT NOT NULL DEFAULT 'Individual',
        donor_tier TEXT NOT NULL DEFAULT 'Standard',
        status TEXT NOT NULL DEFAULT 'Active',
        title TEXT NOT NULL DEFAULT '',
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        organization_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        address_line1 TEXT NOT NULL DEFAULT '',
        address_line2 TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        postal_code TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'USA',
        tags TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        donor_id INTEGER REFERENCES donors(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    // Auto-migrate existing anonymous_donor_codes table if created before full donor profile fields were added
    const anonCols = this.db
      .prepare('PRAGMA table_info(anonymous_donor_codes)')
      .all() as Array<{ name: string }>;
    const missingAnonCols: Array<[string, string]> = [
      ['donor_type', "TEXT NOT NULL DEFAULT 'Individual'"],
      ['donor_tier', "TEXT NOT NULL DEFAULT 'Standard'"],
      ['status', "TEXT NOT NULL DEFAULT 'Active'"],
      ['title', "TEXT NOT NULL DEFAULT ''"],
      ['first_name', "TEXT NOT NULL DEFAULT ''"],
      ['last_name', "TEXT NOT NULL DEFAULT ''"],
      ['organization_name', "TEXT NOT NULL DEFAULT ''"],
      ['email', "TEXT NOT NULL DEFAULT ''"],
      ['phone', "TEXT NOT NULL DEFAULT ''"],
      ['address_line1', "TEXT NOT NULL DEFAULT ''"],
      ['address_line2', "TEXT NOT NULL DEFAULT ''"],
      ['city', "TEXT NOT NULL DEFAULT ''"],
      ['state', "TEXT NOT NULL DEFAULT ''"],
      ['postal_code', "TEXT NOT NULL DEFAULT ''"],
      ['country', "TEXT NOT NULL DEFAULT 'USA'"],
      ['tags', "TEXT NOT NULL DEFAULT ''"],
    ];
    let addedAnonProfileCols = false;
    for (const [colName, colDef] of missingAnonCols) {
      if (!anonCols.some((c) => c.name === colName)) {
        this.db.exec(`ALTER TABLE anonymous_donor_codes ADD COLUMN ${colName} ${colDef};`);
        addedAnonProfileCols = true;
      }
    }
    if (addedAnonProfileCols) {
      const legacyRows = this.db
        .prepare(
          `SELECT id, donor_name FROM anonymous_donor_codes
           WHERE TRIM(first_name) = '' AND TRIM(last_name) = '' AND TRIM(organization_name) = '' AND TRIM(donor_name) != ''`
        )
        .all() as Array<{ id: number; donor_name: string }>;
      const backfillStmt = this.db.prepare(
        `UPDATE anonymous_donor_codes
         SET title = ?, first_name = ?, last_name = ?, donor_type = ?
         WHERE id = ?`
      );
      for (const lr of legacyRows) {
        const parsed = parsePersonOrCoupleName(lr.donor_name);
        backfillStmt.run(
          parsed.title,
          parsed.firstName || lr.donor_name,
          parsed.lastName,
          parsed.isHousehold ? 'Household' : 'Individual',
          lr.id
        );
      }
    }

    // Auto-migrate existing funds table if created before can_receive_grants was added
    const fundCols = this.db
      .prepare('PRAGMA table_info(funds)')
      .all() as Array<{ name: string }>;
    const hasLegacyInKindCol = fundCols.some((c) => c.name === 'is_in_kind');
    if (!fundCols.some((c) => c.name === 'can_receive_grants')) {
      this.db.exec('ALTER TABLE funds ADD COLUMN can_receive_grants INTEGER NOT NULL DEFAULT 1;');
      if (hasLegacyInKindCol) {
        this.db.exec(
          'UPDATE funds SET can_receive_grants = CASE WHEN is_in_kind = 1 THEN 0 ELSE 1 END;'
        );
      }
    }
    if (hasLegacyInKindCol) {
      this.db.exec('ALTER TABLE funds DROP COLUMN is_in_kind;');
    }

    // Auto-migrate existing donations table if created before personal_delivery was added
    const donationCols = this.db
      .prepare('PRAGMA table_info(donations)')
      .all() as Array<{ name: string }>;
    if (!donationCols.some((c) => c.name === 'personal_delivery')) {
      this.db.exec(
        'ALTER TABLE donations ADD COLUMN personal_delivery INTEGER NOT NULL DEFAULT 0;'
      );
    }

    // Auto-migrate existing users table if created before newer columns were added
    const userCols = this.db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
    if (!userCols.some((c) => c.name === 'email')) {
      this.db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';");
    }
    if (!userCols.some((c) => c.name === 'must_change_password')) {
      this.db.exec(
        'ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;'
      );
    }
    if (!userCols.some((c) => c.name === 'color_mode')) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN color_mode TEXT NOT NULL DEFAULT 'light';"
      );
    }
    if (!userCols.some((c) => c.name === 'table_header_theme')) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN table_header_theme TEXT NOT NULL DEFAULT 'emerald';"
      );
      const existingOrgHeader = this.db
        .prepare("SELECT value FROM org_settings WHERE key = 'table_header_theme'")
        .get() as { value?: string } | undefined;
      if (existingOrgHeader?.value && DonorDatabase.isValidTableHeaderTheme(existingOrgHeader.value)) {
        this.db
          .prepare('UPDATE users SET table_header_theme = ?')
          .run(existingOrgHeader.value);
      }
    }
    if (!userCols.some((c) => c.name === 'sidebar_theme')) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN sidebar_theme TEXT NOT NULL DEFAULT 'slate-dark';"
      );
    }

    // Ensure only accounts whose current password is the default "password" have must_change_password = 1
    const flaggedUsers = this.db
      .prepare('SELECT id, username, password_hash FROM users WHERE must_change_password = 1')
      .all() as Array<{ id: number; username: string; password_hash: string }>;
    for (const u of flaggedUsers) {
      if (
        u.username === 'admin' ||
        !verifyPassphraseHash(DonorDatabase.DEFAULT_NEW_USER_PASSWORD, u.password_hash)
      ) {
        this.db
          .prepare('UPDATE users SET must_change_password = 0 WHERE id = ?')
          .run(u.id);
      }
    }

    // Ensure blank default org settings exist (empty database by default)
    const insertSetting = this.db.prepare(
      'INSERT OR IGNORE INTO org_settings (key, value) VALUES (?, ?)'
    );
    for (const [k, v] of Object.entries(BLANK_ORG_SETTINGS)) {
      if (
        k === 'org_initialized' ||
        k === 'thank_you_logo_enabled' ||
        k === 'thank_you_signature_enabled'
      ) {
        insertSetting.run(k, v ? '1' : '0');
      } else if (k === 'default_donation_fund_id') {
        insertSetting.run(k, v ? String(v) : '');
      } else {
        insertSetting.run(k, String(v));
      }
    }

    this.ensureDefaultAdminUser();
    this.syncAnonymousDonorCodesWithDonors();
  }

  // ==================== ORGANIZATION SETTINGS ====================

  public isDatabaseEmpty(): boolean {
    const c = this.getRecordCounts();
    return (
      c.donors === 0 &&
      c.donations === 0 &&
      c.grantors === 0 &&
      c.grants === 0 &&
      c.communityContacts === 0
    );
  }

  public getOrgSettings(): OrgSettings {
    const rows = this.db.prepare('SELECT key, value FROM org_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    const orgName = map.org_name ?? BLANK_ORG_SETTINGS.org_name;
    const initialized =
      map.org_initialized === '1' ||
      Boolean(orgName.trim()) ||
      !this.isDatabaseEmpty();

    return {
      org_name: orgName,
      tagline: map.tagline ?? BLANK_ORG_SETTINGS.tagline,
      ein: map.ein ?? BLANK_ORG_SETTINGS.ein,
      address_line1: map.address_line1 ?? BLANK_ORG_SETTINGS.address_line1,
      address_line2: map.address_line2 ?? BLANK_ORG_SETTINGS.address_line2,
      city: map.city ?? BLANK_ORG_SETTINGS.city,
      state: map.state ?? BLANK_ORG_SETTINGS.state,
      postal_code: map.postal_code ?? BLANK_ORG_SETTINGS.postal_code,
      country: map.country ?? BLANK_ORG_SETTINGS.country,
      phone: map.phone ?? BLANK_ORG_SETTINGS.phone,
      email: map.email ?? BLANK_ORG_SETTINGS.email,
      website: map.website ?? BLANK_ORG_SETTINGS.website,
      signatory_name: map.signatory_name ?? BLANK_ORG_SETTINGS.signatory_name,
      signatory_title: map.signatory_title ?? BLANK_ORG_SETTINGS.signatory_title,
      thank_you_template: map.thank_you_template ?? BLANK_ORG_SETTINGS.thank_you_template,
      personal_delivery_thank_you_template:
        map.personal_delivery_thank_you_template ??
        BLANK_ORG_SETTINGS.personal_delivery_thank_you_template,
      tax_statement_boilerplate:
        map.tax_statement_boilerplate ?? BLANK_ORG_SETTINGS.tax_statement_boilerplate,
      document_header_template:
        map.document_header_template ?? BLANK_ORG_SETTINGS.document_header_template,
      tax_statement_body_template:
        map.tax_statement_body_template ?? BLANK_ORG_SETTINGS.tax_statement_body_template,
      personal_delivery_tax_statement_body_template:
        map.personal_delivery_tax_statement_body_template ??
        BLANK_ORG_SETTINGS.personal_delivery_tax_statement_body_template,
      tax_statement_footer_template:
        map.tax_statement_footer_template ?? BLANK_ORG_SETTINGS.tax_statement_footer_template,
      tax_statement_table_font_size: Number.isFinite(Number(map.tax_statement_table_font_size))
        ? Number(map.tax_statement_table_font_size)
        : BLANK_ORG_SETTINGS.tax_statement_table_font_size,
      tax_statement_table_header_font_size: Number.isFinite(
        Number(map.tax_statement_table_header_font_size)
      )
        ? Number(map.tax_statement_table_header_font_size)
        : BLANK_ORG_SETTINGS.tax_statement_table_header_font_size,
      document_top_margin_in: Number.isFinite(Number(map.document_top_margin_in))
        ? Number(map.document_top_margin_in)
        : BLANK_ORG_SETTINGS.document_top_margin_in,
      document_bottom_margin_in: Number.isFinite(Number(map.document_bottom_margin_in))
        ? Number(map.document_bottom_margin_in)
        : BLANK_ORG_SETTINGS.document_bottom_margin_in,
      document_header_font_size: Number.isFinite(Number(map.document_header_font_size))
        ? Number(map.document_header_font_size)
        : BLANK_ORG_SETTINGS.document_header_font_size,
      thank_you_body_font_size: Number.isFinite(Number(map.thank_you_body_font_size))
        ? Number(map.thank_you_body_font_size)
        : BLANK_ORG_SETTINGS.thank_you_body_font_size,
      tax_statement_body_font_size: Number.isFinite(Number(map.tax_statement_body_font_size))
        ? Number(map.tax_statement_body_font_size)
        : BLANK_ORG_SETTINGS.tax_statement_body_font_size,
      document_footer_font_size: Number.isFinite(Number(map.document_footer_font_size))
        ? Number(map.document_footer_font_size)
        : BLANK_ORG_SETTINGS.document_footer_font_size,
      thank_you_logo_enabled:
        map.thank_you_logo_enabled === undefined
          ? BLANK_ORG_SETTINGS.thank_you_logo_enabled
          : map.thank_you_logo_enabled !== '0',
      thank_you_logo_url:
        map.thank_you_logo_url === './HLHFH-logo.png'
          ? './images/HLHFH-logo.png'
          : map.thank_you_logo_url ?? BLANK_ORG_SETTINGS.thank_you_logo_url,
      thank_you_logo_position:
        map.thank_you_logo_position === 'top-center' ||
        map.thank_you_logo_position === 'top-right' ||
        map.thank_you_logo_position === 'top-left'
          ? map.thank_you_logo_position
          : BLANK_ORG_SETTINGS.thank_you_logo_position,
      thank_you_logo_height: Number.isFinite(Number(map.thank_you_logo_height))
        ? Number(map.thank_you_logo_height)
        : BLANK_ORG_SETTINGS.thank_you_logo_height,
      thank_you_logo_offset_x: Number.isFinite(Number(map.thank_you_logo_offset_x))
        ? Number(map.thank_you_logo_offset_x)
        : BLANK_ORG_SETTINGS.thank_you_logo_offset_x,
      thank_you_logo_offset_y: Number.isFinite(Number(map.thank_you_logo_offset_y))
        ? Number(map.thank_you_logo_offset_y)
        : BLANK_ORG_SETTINGS.thank_you_logo_offset_y,
      thank_you_signature_enabled:
        map.thank_you_signature_enabled === undefined
          ? BLANK_ORG_SETTINGS.thank_you_signature_enabled
          : map.thank_you_signature_enabled === '1',
      thank_you_signature_font:
        map.thank_you_signature_font === 'Alex Brush' ||
        map.thank_you_signature_font === 'Auto Signature' ||
        map.thank_you_signature_font === 'Dancing Script' ||
        map.thank_you_signature_font === 'Great Vibes' ||
        map.thank_you_signature_font === 'Marck Script' ||
        map.thank_you_signature_font === 'Satisfy'
          ? map.thank_you_signature_font
          : BLANK_ORG_SETTINGS.thank_you_signature_font,
      thank_you_signature_text:
        map.thank_you_signature_text ?? BLANK_ORG_SETTINGS.thank_you_signature_text,
      thank_you_signature_size: Number.isFinite(Number(map.thank_you_signature_size))
        ? Number(map.thank_you_signature_size)
        : BLANK_ORG_SETTINGS.thank_you_signature_size,
      thank_you_signature_color:
        map.thank_you_signature_color ?? BLANK_ORG_SETTINGS.thank_you_signature_color,
      default_donation_fund_id:
        map.default_donation_fund_id && Number(map.default_donation_fund_id) > 0
          ? Number(map.default_donation_fund_id)
          : null,
      fiscal_year_start_month: Number(
        map.fiscal_year_start_month ?? BLANK_ORG_SETTINGS.fiscal_year_start_month
      ),
      currency_symbol: map.currency_symbol ?? BLANK_ORG_SETTINGS.currency_symbol,
      gift_amount_increment:
        Number.isFinite(Number(map.gift_amount_increment)) && Number(map.gift_amount_increment) > 0
          ? Number(map.gift_amount_increment)
          : BLANK_ORG_SETTINGS.gift_amount_increment,
      community_directory_title:
        (map.community_directory_title || '').trim() ||
        BLANK_ORG_SETTINGS.community_directory_title,
      table_header_theme: DonorDatabase.isValidTableHeaderTheme(map.table_header_theme)
        ? map.table_header_theme
        : BLANK_ORG_SETTINGS.table_header_theme,
      org_initialized: initialized,
    };
  }

  public updateOrgSettings(settings: Partial<OrgSettings>): OrgSettings {
    const upsert = this.db.prepare(
      'INSERT INTO org_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const [k, v] of Object.entries(settings)) {
        if (v !== undefined) {
          if (
            k === 'org_initialized' ||
            k === 'thank_you_logo_enabled' ||
            k === 'thank_you_signature_enabled'
          ) {
            upsert.run(k, v ? '1' : '0');
          } else if (k === 'default_donation_fund_id') {
            upsert.run(k, v ? String(v) : '');
          } else {
            upsert.run(k, String(v));
          }
        }
      }
      if (settings.org_name && settings.org_name.trim()) {
        upsert.run('org_initialized', '1');
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getOrgSettings();
  }

  public initializeNewOrganization(
    settings: Partial<OrgSettings>,
    options?: { adminPassphrase?: string; createDefaultFund?: boolean }
  ): OrgSettings {
    if (options?.adminPassphrase && options.adminPassphrase.trim()) {
      this.setupAdminPassphrase(options.adminPassphrase);
    }
    const updated = this.updateOrgSettings({
      ...settings,
      org_initialized: true,
    });
    if (options?.createDefaultFund !== false && this.listFunds().length === 0) {
      this.createFund({
        name: 'General Operating Fund',
        code: 'GEN-OP',
        description: 'Unrestricted mission support and general operations',
        goal_amount: 0,
        is_restricted: false,
        is_active: true,
      });
    }
    return updated;
  }

  // ==================== FUNDS / CAMPAIGNS ====================

  public listFunds(): Fund[] {
    const rows = this.db
      .prepare(
        `SELECT
          f.*,
          COALESCE((SELECT SUM(d.amount) FROM donations d WHERE d.fund_id = f.id), 0) AS total_raised,
          COALESCE((SELECT COUNT(d.id) FROM donations d WHERE d.fund_id = f.id), 0) AS donation_count,
          COALESCE((SELECT SUM(g.amount_awarded) FROM grant_applications g WHERE g.fund_id = f.id AND g.status IN ('Awarded', 'Active', 'Reporting Due', 'Completed')), 0) AS grants_awarded
        FROM funds f
        ORDER BY f.is_active DESC, f.name ASC`
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      code: String(r.code || ''),
      description: String(r.description || ''),
      goal_amount: Number(r.goal_amount || 0),
      is_restricted: Boolean(r.is_restricted),
      can_receive_grants:
        r.can_receive_grants !== undefined && r.can_receive_grants !== null
          ? Boolean(r.can_receive_grants)
          : true,
      is_active: Boolean(r.is_active),
      created_at: String(r.created_at),
      total_raised: Number(r.total_raised || 0),
      donation_count: Number(r.donation_count || 0),
      grants_awarded: Number(r.grants_awarded || 0),
    }));
  }

  public createFund(input: FundInput): Fund {
    const res = this.db
      .prepare(
        `INSERT INTO funds (name, code, description, goal_amount, is_restricted, can_receive_grants, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.name.trim(),
        (input.code || '').trim(),
        (input.description || '').trim(),
        Number(input.goal_amount || 0),
        input.is_restricted ? 1 : 0,
        input.can_receive_grants !== false ? 1 : 0,
        input.is_active !== false ? 1 : 0
      );
    const id = Number(res.lastInsertRowid);
    return this.listFunds().find((f) => f.id === id)!;
  }

  public updateFund(id: number, input: Partial<FundInput>): Fund {
    const existing = this.listFunds().find((f) => f.id === id);
    if (!existing) throw new Error(`Fund ${id} not found`);
    const merged = { ...existing, ...input };
    this.db
      .prepare(
        `UPDATE funds
         SET name = ?, code = ?, description = ?, goal_amount = ?, is_restricted = ?, can_receive_grants = ?, is_active = ?
         WHERE id = ?`
      )
      .run(
        merged.name.trim(),
        (merged.code || '').trim(),
        (merged.description || '').trim(),
        Number(merged.goal_amount || 0),
        merged.is_restricted ? 1 : 0,
        merged.can_receive_grants !== false ? 1 : 0,
        merged.is_active ? 1 : 0,
        id
      );
    return this.listFunds().find((f) => f.id === id)!;
  }

  public deleteFund(id: number): void {
    this.db.prepare('DELETE FROM funds WHERE id = ?').run(id);
    this.db
      .prepare("DELETE FROM org_settings WHERE key = 'default_donation_fund_id' AND value = ?")
      .run(String(id));
  }

  // ==================== DONORS ====================

  private mapDonorRow(r: Record<string, unknown>): Donor {
    const donor: Donor = {
      id: Number(r.id),
      donor_type: (r.donor_type as Donor['donor_type']) || 'Individual',
      title: String(r.title || ''),
      first_name: String(r.first_name || ''),
      last_name: String(r.last_name || ''),
      organization_name: String(r.organization_name || ''),
      envelope_name: String(r.envelope_name || ''),
      salutation: String(r.salutation || ''),
      email: String(r.email || ''),
      phone: String(r.phone || ''),
      alt_phone: String(r.alt_phone || ''),
      preferred_contact: (r.preferred_contact as Donor['preferred_contact']) || 'Email',
      address_line1: String(r.address_line1 || ''),
      address_line2: String(r.address_line2 || ''),
      city: String(r.city || ''),
      state: String(r.state || ''),
      postal_code: String(r.postal_code || ''),
      country: String(r.country || 'USA'),
      opt_in_mail: Boolean(r.opt_in_mail),
      opt_in_email: Boolean(r.opt_in_email),
      is_anonymous_default: Boolean(r.is_anonymous_default),
      employer: String(r.employer || ''),
      matching_gift_eligible: Boolean(r.matching_gift_eligible),
      donor_tier: (r.donor_tier as Donor['donor_tier']) || 'Standard',
      tags: String(r.tags || ''),
      status: (r.status as Donor['status']) || 'Active',
      notes: String(r.notes || ''),
      created_at: String(r.created_at || ''),
      updated_at: String(r.updated_at || ''),
      total_donated: Number(r.total_donated || 0),
      ytd_donated: Number(r.ytd_donated || 0),
      donation_count: Number(r.donation_count || 0),
      first_donation_date: r.first_donation_date ? String(r.first_donation_date) : null,
      last_donation_date: r.last_donation_date ? String(r.last_donation_date) : null,
      pending_thank_you_count: Number(r.pending_thank_you_count || 0),
    };
    donor.display_name = computeDonorDisplayName(donor);
    if (!donor.envelope_name) {
      donor.envelope_name = computeEnvelopeName(donor);
    }
    if (!donor.salutation) {
      donor.salutation = computeSalutation(donor);
    }
    return donor;
  }

  public listDonors(filters?: {
    search?: string;
    donorType?: string;
    donorTier?: string;
    status?: string;
    year?: number;
  }): Donor[] {
    this.syncAnonymousDonorCodesWithDonors();
    const yearStr = String(filters?.year || new Date().getFullYear());
    const startOfYear = `${yearStr}-01-01`;
    const endOfYear = `${yearStr}-12-31`;

    let sql = `
      SELECT
        d.*,
        COALESCE(SUM(dn.amount), 0) AS total_donated,
        COALESCE(SUM(CASE WHEN dn.donation_date BETWEEN ? AND ? THEN dn.amount ELSE 0 END), 0) AS ytd_donated,
        COUNT(dn.id) AS donation_count,
        MIN(dn.donation_date) AS first_donation_date,
        MAX(dn.donation_date) AS last_donation_date,
        COALESCE(SUM(CASE WHEN dn.thank_you_status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_thank_you_count
      FROM donors d
      LEFT JOIN donations dn ON dn.donor_id = d.id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [startOfYear, endOfYear];

    if (filters?.donorType && filters.donorType !== 'All') {
      sql += ' AND d.donor_type = ?';
      params.push(filters.donorType);
    }
    if (filters?.donorTier && filters.donorTier !== 'All') {
      sql += ' AND d.donor_tier = ?';
      params.push(filters.donorTier);
    }
    if (filters?.status && filters.status !== 'All') {
      sql += ' AND d.status = ?';
      params.push(filters.status);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      sql += ` AND (
        d.first_name LIKE ? OR
        d.last_name LIKE ? OR
        d.organization_name LIKE ? OR
        d.email LIKE ? OR
        d.phone LIKE ? OR
        d.city LIKE ? OR
        d.tags LIKE ?
      )`;
      params.push(q, q, q, q, q, q, q);
    }

    sql += ' GROUP BY d.id ORDER BY total_donated DESC, d.last_name ASC, d.organization_name ASC';
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapDonorRow(r));
  }

  public getDonor(id: number): Donor | null {
    const yearStr = String(new Date().getFullYear());
    const row = this.db
      .prepare(
        `SELECT
          d.*,
          COALESCE(SUM(dn.amount), 0) AS total_donated,
          COALESCE(SUM(CASE WHEN dn.donation_date BETWEEN ? AND ? THEN dn.amount ELSE 0 END), 0) AS ytd_donated,
          COUNT(dn.id) AS donation_count,
          MIN(dn.donation_date) AS first_donation_date,
          MAX(dn.donation_date) AS last_donation_date,
          COALESCE(SUM(CASE WHEN dn.thank_you_status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_thank_you_count
        FROM donors d
        LEFT JOIN donations dn ON dn.donor_id = d.id
        WHERE d.id = ?
        GROUP BY d.id`
      )
      .get(`${yearStr}-01-01`, `${yearStr}-12-31`, id) as Record<string, unknown> | undefined;
    return row ? this.mapDonorRow(row) : null;
  }

  public createDonor(input: DonorInput): Donor {
    const res = this.db
      .prepare(
        `INSERT INTO donors (
          donor_type, title, first_name, last_name, organization_name,
          envelope_name, salutation, email, phone, alt_phone, preferred_contact,
          address_line1, address_line2, city, state, postal_code, country,
          opt_in_mail, opt_in_email, is_anonymous_default, employer, matching_gift_eligible,
          donor_tier, tags, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.donor_type || 'Individual',
        (input.title || '').trim(),
        (input.first_name || '').trim(),
        (input.last_name || '').trim(),
        (input.organization_name || '').trim(),
        (input.envelope_name || '').trim(),
        (input.salutation || '').trim(),
        (input.email || '').trim(),
        (input.phone || '').trim(),
        (input.alt_phone || '').trim(),
        input.preferred_contact || 'Email',
        (input.address_line1 || '').trim(),
        (input.address_line2 || '').trim(),
        (input.city || '').trim(),
        (input.state || '').trim(),
        (input.postal_code || '').trim(),
        (input.country || 'USA').trim(),
        input.opt_in_mail !== false ? 1 : 0,
        input.opt_in_email !== false ? 1 : 0,
        input.is_anonymous_default ? 1 : 0,
        (input.employer || '').trim(),
        input.matching_gift_eligible ? 1 : 0,
        input.donor_tier || 'Standard',
        (input.tags || '').trim(),
        input.status || 'Active',
        (input.notes || '').trim()
      );
    return this.getDonor(Number(res.lastInsertRowid))!;
  }

  public updateDonor(id: number, input: Partial<DonorInput>): Donor {
    const existing = this.db.prepare('SELECT * FROM donors WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) throw new Error(`Donor ${id} not found`);

    const m = { ...this.mapDonorRow(existing), ...input };

    // If this donor is a coded anonymous donor linked in anonymous_donor_codes,
    // sync donor_type, donor_tier, and status back to anonymous_donor_codes so
    // syncAnonymousDonorCodesWithDonors() does not revert Tier / Type edits made
    // from the Donor Directory while keeping public identity/contact fields scrubbed.
    const existingCodeCandidate = String(
      existing.envelope_name || existing.first_name || ''
    ).trim();
    const mappedAnon = this.db
      .prepare(
        `SELECT id, code FROM anonymous_donor_codes
         WHERE donor_id = ?
            OR (donor_id IS NULL AND ? != '' AND LOWER(code) = LOWER(?))
         LIMIT 1`
      )
      .get(id, existingCodeCandidate, existingCodeCandidate) as
      | { id: number; code: string }
      | undefined;

    if (mappedAnon?.code) {
      const cleanCode = mappedAnon.code.trim();
      const rawStatus = String(m.status || 'Active');
      const donorStatus: DonorStatus =
        rawStatus === 'Inactive' || rawStatus === 'Deceased' ? rawStatus : 'Active';

      this.db
        .prepare(
          `UPDATE anonymous_donor_codes
           SET donor_type = ?, donor_tier = ?, status = ?, donor_id = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
        .run(m.donor_type, m.donor_tier, donorStatus, id, mappedAnon.id);

      this.db
        .prepare(
          `UPDATE donors SET
            donor_type = ?, title = '', first_name = ?, last_name = '', organization_name = '',
            envelope_name = ?, salutation = '', email = '', phone = '', alt_phone = '',
            preferred_contact = 'Do Not Contact',
            address_line1 = '', address_line2 = '', city = '', state = '', postal_code = '', country = ?,
            opt_in_mail = 0, opt_in_email = 0, is_anonymous_default = 1,
            employer = ?, matching_gift_eligible = ?,
            donor_tier = ?, tags = ?, status = ?, notes = ?, updated_at = datetime('now')
          WHERE id = ?`
        )
        .run(
          m.donor_type,
          cleanCode,
          cleanCode,
          (m.country || 'USA').trim(),
          (m.employer || '').trim(),
          m.matching_gift_eligible ? 1 : 0,
          m.donor_tier,
          (m.tags || '').trim(),
          donorStatus,
          (m.notes || '').trim(),
          id
        );

      return this.getDonor(id)!;
    }

    this.db
      .prepare(
        `UPDATE donors SET
          donor_type = ?, title = ?, first_name = ?, last_name = ?, organization_name = ?,
          envelope_name = ?, salutation = ?, email = ?, phone = ?, alt_phone = ?, preferred_contact = ?,
          address_line1 = ?, address_line2 = ?, city = ?, state = ?, postal_code = ?, country = ?,
          opt_in_mail = ?, opt_in_email = ?, is_anonymous_default = ?, employer = ?, matching_gift_eligible = ?,
          donor_tier = ?, tags = ?, status = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?`
      )
      .run(
        m.donor_type,
        (m.title || '').trim(),
        (m.first_name || '').trim(),
        (m.last_name || '').trim(),
        (m.organization_name || '').trim(),
        (input.envelope_name !== undefined ? input.envelope_name : String(existing.envelope_name || '')).trim(),
        (input.salutation !== undefined ? input.salutation : String(existing.salutation || '')).trim(),
        (m.email || '').trim(),
        (m.phone || '').trim(),
        (m.alt_phone || '').trim(),
        m.preferred_contact,
        (m.address_line1 || '').trim(),
        (m.address_line2 || '').trim(),
        (m.city || '').trim(),
        (m.state || '').trim(),
        (m.postal_code || '').trim(),
        (m.country || 'USA').trim(),
        m.opt_in_mail ? 1 : 0,
        m.opt_in_email ? 1 : 0,
        m.is_anonymous_default ? 1 : 0,
        (m.employer || '').trim(),
        m.matching_gift_eligible ? 1 : 0,
        m.donor_tier,
        (m.tags || '').trim(),
        m.status,
        (m.notes || '').trim(),
        id
      );

    return this.getDonor(id)!;
  }

  public deleteDonor(id: number): void {
    const mapped = this.db
      .prepare('SELECT code FROM anonymous_donor_codes WHERE donor_id = ? LIMIT 1')
      .get(id) as { code?: string } | undefined;
    if (mapped?.code) {
      throw new Error(
        `Cannot delete coded anonymous donor "${mapped.code}" from the Donor Directory while it is active in the Confidential Anonymous Donor Code Directory. Remove it there first if no longer needed.`
      );
    }
    this.db.prepare('DELETE FROM donors WHERE id = ?').run(id);
  }

  public importDonorsCsv(
    csvContent: string,
    columnMapping?: Record<string, string>
  ): {
    imported: number;
    skipped: number;
    detectedHeaders: string[];
  } {
    const { rawHeaders, rows } = parseCsvWithHeaders(csvContent);
    let imported = 0;
    let skipped = 0;

    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const rawRow of rows) {
        const r = columnMapping ? applyColumnMappingToRow(rawRow, columnMapping) : rawRow;
        const parsed = parseSmartDonorCsvRow(r);
        if (!parsed) {
          skipped++;
          continue;
        }
        const statusRaw = (r.status || '').trim().toLowerCase();
        const donorStatus: Donor['status'] =
          statusRaw === 'inactive'
            ? 'Inactive'
            : statusRaw === 'deceased'
              ? 'Deceased'
              : 'Active';
        this.createDonor({
          donor_type: parsed.donor_type,
          title: parsed.title,
          first_name: parsed.first_name,
          last_name: parsed.last_name,
          organization_name: parsed.organization_name,
          envelope_name: parsed.envelope_name,
          salutation: parsed.salutation,
          email: parsed.email,
          phone: parsed.phone,
          alt_phone: parsed.alt_phone,
          preferred_contact: parsed.preferred_contact,
          address_line1: parsed.address_line1,
          address_line2: parsed.address_line2,
          city: parsed.city,
          state: parsed.state,
          postal_code: parsed.postal_code,
          country: parsed.country,
          opt_in_mail: parsed.opt_in_mail,
          opt_in_email: parsed.opt_in_email,
          is_anonymous_default: false,
          employer: parsed.employer,
          matching_gift_eligible: false,
          donor_tier: parsed.donor_tier,
          tags: parsed.tags,
          status: donorStatus,
          notes: parsed.notes,
        });
        imported++;
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { imported, skipped, detectedHeaders: rawHeaders };
  }

  // ==================== DONATIONS & THANK-YOU LETTERS ====================

  private mapDonationRow(r: Record<string, unknown>): Donation {
    const donorPartial = {
      donor_type: String(r.d_donor_type || 'Individual'),
      title: String(r.d_title || ''),
      first_name: String(r.d_first_name || ''),
      last_name: String(r.d_last_name || ''),
      organization_name: String(r.d_organization_name || ''),
      envelope_name: String(r.d_envelope_name || ''),
      salutation: String(r.d_salutation || ''),
    };

    return {
      id: Number(r.id),
      donor_id: Number(r.donor_id),
      fund_id: r.fund_id !== null && r.fund_id !== undefined ? Number(r.fund_id) : null,
      donation_date: String(r.donation_date),
      amount: Number(r.amount || 0),
      tax_deductible_amount: Number(r.tax_deductible_amount ?? r.amount ?? 0),
      payment_method: (r.payment_method as Donation['payment_method']) || 'Check',
      reference_number: String(r.reference_number || ''),
      donation_type: (r.donation_type as Donation['donation_type']) || 'One-Time',
      campaign_name: String(r.campaign_name || ''),
      is_anonymous: Boolean(r.is_anonymous),
      goods_services_provided: Boolean(r.goods_services_provided),
      goods_services_description: String(r.goods_services_description || ''),
      goods_services_value: Number(r.goods_services_value || 0),
      in_kind_description: String(r.in_kind_description || ''),
      tribute_type: (r.tribute_type as Donation['tribute_type']) || '',
      tribute_name: String(r.tribute_name || ''),
      personal_delivery: Boolean(r.personal_delivery),
      thank_you_status: (r.thank_you_status as Donation['thank_you_status']) || 'Pending',
      thank_you_sent_date: String(r.thank_you_sent_date || ''),
      thank_you_method: (r.thank_you_method as Donation['thank_you_method']) || '',
      thank_you_sent_by: String(r.thank_you_sent_by || ''),
      receipt_number: String(r.receipt_number || ''),
      notes: String(r.notes || ''),
      created_at: String(r.created_at || ''),
      updated_at: String(r.updated_at || ''),
      donor_display_name: computeDonorDisplayName(donorPartial),
      donor_salutation: computeSalutation(donorPartial),
      donor_envelope_name: computeEnvelopeName(donorPartial),
      donor_email: String(r.d_email || ''),
      donor_address_line1: String(r.d_address_line1 || ''),
      donor_address_line2: String(r.d_address_line2 || ''),
      donor_city: String(r.d_city || ''),
      donor_state: String(r.d_state || ''),
      donor_postal_code: String(r.d_postal_code || ''),
      donor_country: String(r.d_country || 'USA'),
      fund_name: r.fund_name ? String(r.fund_name) : 'General Operating Fund',
    };
  }

  public listDonations(filters?: {
    donorId?: number;
    fundId?: number;
    thankYouStatus?: string;
    paymentMethod?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Donation[] {
    let sql = `
      SELECT
        dn.*,
        d.donor_type AS d_donor_type,
        d.title AS d_title,
        d.first_name AS d_first_name,
        d.last_name AS d_last_name,
        d.organization_name AS d_organization_name,
        d.envelope_name AS d_envelope_name,
        d.salutation AS d_salutation,
        d.email AS d_email,
        d.address_line1 AS d_address_line1,
        d.address_line2 AS d_address_line2,
        d.city AS d_city,
        d.state AS d_state,
        d.postal_code AS d_postal_code,
        d.country AS d_country,
        f.name AS fund_name
      FROM donations dn
      JOIN donors d ON d.id = dn.donor_id
      LEFT JOIN funds f ON f.id = dn.fund_id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [];

    if (filters?.donorId) {
      sql += ' AND dn.donor_id = ?';
      params.push(filters.donorId);
    }
    if (filters?.fundId) {
      sql += ' AND dn.fund_id = ?';
      params.push(filters.fundId);
    }
    if (filters?.thankYouStatus && filters.thankYouStatus !== 'All') {
      sql += ' AND dn.thank_you_status = ?';
      params.push(filters.thankYouStatus);
    }
    if (filters?.paymentMethod && filters.paymentMethod !== 'All') {
      sql += ' AND dn.payment_method = ?';
      params.push(filters.paymentMethod);
    }
    if (filters?.startDate) {
      sql += ' AND dn.donation_date >= ?';
      params.push(filters.startDate);
    }
    if (filters?.endDate) {
      sql += ' AND dn.donation_date <= ?';
      params.push(filters.endDate);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      sql += ` AND (
        d.first_name LIKE ? OR
        d.last_name LIKE ? OR
        d.organization_name LIKE ? OR
        dn.reference_number LIKE ? OR
        dn.receipt_number LIKE ? OR
        dn.campaign_name LIKE ? OR
        dn.notes LIKE ?
      )`;
      params.push(q, q, q, q, q, q, q);
    }

    sql += ' ORDER BY dn.donation_date DESC, dn.id DESC';
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapDonationRow(r));
  }

  public getDonation(id: number): Donation | null {
    const rows = this.db
      .prepare(
        `SELECT
          dn.*,
          d.donor_type AS d_donor_type,
          d.title AS d_title,
          d.first_name AS d_first_name,
          d.last_name AS d_last_name,
          d.organization_name AS d_organization_name,
          d.envelope_name AS d_envelope_name,
          d.salutation AS d_salutation,
          d.email AS d_email,
          d.address_line1 AS d_address_line1,
          d.address_line2 AS d_address_line2,
          d.city AS d_city,
          d.state AS d_state,
          d.postal_code AS d_postal_code,
          d.country AS d_country,
          f.name AS fund_name
        FROM donations dn
        JOIN donors d ON d.id = dn.donor_id
        LEFT JOIN funds f ON f.id = dn.fund_id
        WHERE dn.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    return rows ? this.mapDonationRow(rows) : null;
  }

  private generateReceiptNumber(donationDate: string, idHint: number): string {
    const year = (donationDate || '').slice(0, 4) || String(new Date().getFullYear());
    return `RCP-${year}-${String(idHint).padStart(4, '0')}`;
  }

  public createDonation(input: DonationInput): Donation {
    const amount = Number(input.amount || 0);
    const goodsVal = input.goods_services_provided ? Number(input.goods_services_value || 0) : 0;
    const taxDeductible =
      input.tax_deductible_amount !== undefined
        ? Number(input.tax_deductible_amount)
        : Math.max(0, amount - goodsVal);

    const res = this.db
      .prepare(
        `INSERT INTO donations (
          donor_id, fund_id, donation_date, amount, tax_deductible_amount,
          payment_method, reference_number, donation_type, campaign_name,
          is_anonymous, goods_services_provided, goods_services_description, goods_services_value,
          in_kind_description, tribute_type, tribute_name, personal_delivery,
          thank_you_status, thank_you_sent_date, thank_you_method, thank_you_sent_by,
          receipt_number, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.donor_id,
        input.fund_id ?? null,
        input.donation_date,
        amount,
        taxDeductible,
        input.payment_method || 'Check',
        (input.reference_number || '').trim(),
        input.donation_type || 'One-Time',
        (input.campaign_name || '').trim(),
        input.is_anonymous ? 1 : 0,
        input.goods_services_provided ? 1 : 0,
        (input.goods_services_description || '').trim(),
        goodsVal,
        (input.in_kind_description || '').trim(),
        input.tribute_type || '',
        (input.tribute_name || '').trim(),
        input.personal_delivery ? 1 : 0,
        input.thank_you_status || 'Pending',
        input.thank_you_sent_date || '',
        input.thank_you_method || '',
        (input.thank_you_sent_by || '').trim(),
        (input.receipt_number || '').trim(),
        (input.notes || '').trim()
      );

    const newId = Number(res.lastInsertRowid);
    if (!input.receipt_number || !input.receipt_number.trim()) {
      const receiptNo = this.generateReceiptNumber(input.donation_date, newId);
      this.db
        .prepare('UPDATE donations SET receipt_number = ? WHERE id = ?')
        .run(receiptNo, newId);
    }

    return this.getDonation(newId)!;
  }

  public updateDonation(id: number, input: Partial<DonationInput>): Donation {
    const existing = this.getDonation(id);
    if (!existing) throw new Error(`Donation ${id} not found`);
    const m = { ...existing, ...input };
    const amount = Number(m.amount || 0);
    const goodsVal = m.goods_services_provided ? Number(m.goods_services_value || 0) : 0;
    const taxDeductible =
      input.tax_deductible_amount !== undefined
        ? Number(input.tax_deductible_amount)
        : Math.max(0, amount - goodsVal);

    this.db
      .prepare(
        `UPDATE donations SET
          donor_id = ?, fund_id = ?, donation_date = ?, amount = ?, tax_deductible_amount = ?,
          payment_method = ?, reference_number = ?, donation_type = ?, campaign_name = ?,
          is_anonymous = ?, goods_services_provided = ?, goods_services_description = ?, goods_services_value = ?,
          in_kind_description = ?, tribute_type = ?, tribute_name = ?, personal_delivery = ?,
          thank_you_status = ?, thank_you_sent_date = ?, thank_you_method = ?, thank_you_sent_by = ?,
          receipt_number = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?`
      )
      .run(
        m.donor_id,
        m.fund_id ?? null,
        m.donation_date,
        amount,
        taxDeductible,
        m.payment_method,
        (m.reference_number || '').trim(),
        m.donation_type,
        (m.campaign_name || '').trim(),
        m.is_anonymous ? 1 : 0,
        m.goods_services_provided ? 1 : 0,
        (m.goods_services_description || '').trim(),
        goodsVal,
        (m.in_kind_description || '').trim(),
        m.tribute_type || '',
        (m.tribute_name || '').trim(),
        m.personal_delivery ? 1 : 0,
        m.thank_you_status,
        m.thank_you_sent_date || '',
        m.thank_you_method || '',
        (m.thank_you_sent_by || '').trim(),
        (m.receipt_number || existing.receipt_number).trim(),
        (m.notes || '').trim(),
        id
      );

    return this.getDonation(id)!;
  }

  public deleteDonation(id: number): void {
    this.db.prepare('DELETE FROM donations WHERE id = ?').run(id);
  }

  public markThankYouSent(
    donationIds: number[],
    sentDate: string,
    method: ThankYouMethod,
    sentBy: string
  ): number {
    if (!donationIds.length) return 0;
    const stmt = this.db.prepare(
      `UPDATE donations
       SET thank_you_status = 'Sent',
           thank_you_sent_date = ?,
           thank_you_method = CASE
             WHEN ? != '' THEN ?
             WHEN personal_delivery = 1 THEN 'Hand-Delivered'
             ELSE 'Mail / Printed Letter'
           END,
           thank_you_sent_by = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    );
    let updated = 0;
    const explicitMethod = (method || '').trim();
    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const id of donationIds) {
        const res = stmt.run(sentDate, explicitMethod, explicitMethod, sentBy.trim(), id);
        updated += Number(res.changes || 0);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return updated;
  }

  public recordPersonalDeliveryPrint(donationIds: number[]): number {
    if (!donationIds.length) return 0;
    const stmt = this.db.prepare(
      `UPDATE donations
       SET thank_you_method = 'Hand-Delivered',
           updated_at = datetime('now')
       WHERE id = ? AND personal_delivery = 1`
    );
    let updated = 0;
    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const id of donationIds) {
        const res = stmt.run(id);
        updated += Number(res.changes || 0);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return updated;
  }

  // ==================== GRANTORS ====================

  private mapGrantorRow(r: Record<string, unknown>): Grantor {
    return {
      id: Number(r.id),
      organization_name: String(r.organization_name || ''),
      grantor_type: (r.grantor_type as Grantor['grantor_type']) || 'Private Foundation',
      contact_name: String(r.contact_name || ''),
      contact_title: String(r.contact_title || ''),
      email: String(r.email || ''),
      phone: String(r.phone || ''),
      website: String(r.website || ''),
      portal_url: String(r.portal_url || ''),
      ein: String(r.ein || ''),
      address_line1: String(r.address_line1 || ''),
      address_line2: String(r.address_line2 || ''),
      city: String(r.city || ''),
      state: String(r.state || ''),
      postal_code: String(r.postal_code || ''),
      country: String(r.country || 'USA'),
      typical_grant_min: Number(r.typical_grant_min || 0),
      typical_grant_max: Number(r.typical_grant_max || 0),
      focus_areas: String(r.focus_areas || ''),
      application_guidelines: String(r.application_guidelines || ''),
      relationship_status:
        (r.relationship_status as Grantor['relationship_status']) || 'Prospect',
      notes: String(r.notes || ''),
      created_at: String(r.created_at || ''),
      updated_at: String(r.updated_at || ''),
      applications_count: Number(r.applications_count || 0),
      awarded_count: Number(r.awarded_count || 0),
      total_requested: Number(r.total_requested || 0),
      total_awarded: Number(r.total_awarded || 0),
      total_received: Number(r.total_received || 0),
    };
  }

  public listGrantors(filters?: {
    search?: string;
    grantorType?: string;
    relationshipStatus?: string;
  }): Grantor[] {
    let sql = `
      SELECT
        gr.*,
        COUNT(ga.id) AS applications_count,
        COALESCE(SUM(CASE WHEN ga.status IN ('Awarded', 'Active', 'Reporting Due', 'Completed') THEN 1 ELSE 0 END), 0) AS awarded_count,
        COALESCE(SUM(ga.amount_requested), 0) AS total_requested,
        COALESCE(SUM(CASE WHEN ga.status IN ('Awarded', 'Active', 'Reporting Due', 'Completed') THEN ga.amount_awarded ELSE 0 END), 0) AS total_awarded,
        COALESCE((
          SELECT SUM(gp.amount)
          FROM grant_payments gp
          JOIN grant_applications ga2 ON ga2.id = gp.grant_id
          WHERE ga2.grantor_id = gr.id
        ), 0) AS total_received
      FROM grantors gr
      LEFT JOIN grant_applications ga ON ga.grantor_id = gr.id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [];

    if (filters?.grantorType && filters.grantorType !== 'All') {
      sql += ' AND gr.grantor_type = ?';
      params.push(filters.grantorType);
    }
    if (filters?.relationshipStatus && filters.relationshipStatus !== 'All') {
      sql += ' AND gr.relationship_status = ?';
      params.push(filters.relationshipStatus);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      sql += ` AND (
        gr.organization_name LIKE ? OR
        gr.contact_name LIKE ? OR
        gr.focus_areas LIKE ? OR
        gr.city LIKE ? OR
        gr.notes LIKE ?
      )`;
      params.push(q, q, q, q, q);
    }

    sql += ' GROUP BY gr.id ORDER BY total_awarded DESC, gr.organization_name ASC';
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapGrantorRow(r));
  }

  public getGrantor(id: number): Grantor | null {
    const list = this.listGrantors();
    return list.find((g) => g.id === id) || null;
  }

  public createGrantor(input: GrantorInput): Grantor {
    const res = this.db
      .prepare(
        `INSERT INTO grantors (
          organization_name, grantor_type, contact_name, contact_title,
          email, phone, website, portal_url, ein,
          address_line1, address_line2, city, state, postal_code, country,
          typical_grant_min, typical_grant_max, focus_areas, application_guidelines,
          relationship_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.organization_name.trim(),
        input.grantor_type || 'Private Foundation',
        (input.contact_name || '').trim(),
        (input.contact_title || '').trim(),
        (input.email || '').trim(),
        (input.phone || '').trim(),
        (input.website || '').trim(),
        (input.portal_url || '').trim(),
        (input.ein || '').trim(),
        (input.address_line1 || '').trim(),
        (input.address_line2 || '').trim(),
        (input.city || '').trim(),
        (input.state || '').trim(),
        (input.postal_code || '').trim(),
        (input.country || 'USA').trim(),
        Number(input.typical_grant_min || 0),
        Number(input.typical_grant_max || 0),
        (input.focus_areas || '').trim(),
        (input.application_guidelines || '').trim(),
        input.relationship_status || 'Prospect',
        (input.notes || '').trim()
      );
    return this.getGrantor(Number(res.lastInsertRowid))!;
  }

  public updateGrantor(id: number, input: Partial<GrantorInput>): Grantor {
    const existing = this.getGrantor(id);
    if (!existing) throw new Error(`Grantor ${id} not found`);
    const m = { ...existing, ...input };
    this.db
      .prepare(
        `UPDATE grantors SET
          organization_name = ?, grantor_type = ?, contact_name = ?, contact_title = ?,
          email = ?, phone = ?, website = ?, portal_url = ?, ein = ?,
          address_line1 = ?, address_line2 = ?, city = ?, state = ?, postal_code = ?, country = ?,
          typical_grant_min = ?, typical_grant_max = ?, focus_areas = ?, application_guidelines = ?,
          relationship_status = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?`
      )
      .run(
        m.organization_name.trim(),
        m.grantor_type,
        (m.contact_name || '').trim(),
        (m.contact_title || '').trim(),
        (m.email || '').trim(),
        (m.phone || '').trim(),
        (m.website || '').trim(),
        (m.portal_url || '').trim(),
        (m.ein || '').trim(),
        (m.address_line1 || '').trim(),
        (m.address_line2 || '').trim(),
        (m.city || '').trim(),
        (m.state || '').trim(),
        (m.postal_code || '').trim(),
        (m.country || 'USA').trim(),
        Number(m.typical_grant_min || 0),
        Number(m.typical_grant_max || 0),
        (m.focus_areas || '').trim(),
        (m.application_guidelines || '').trim(),
        m.relationship_status,
        (m.notes || '').trim(),
        id
      );
    return this.getGrantor(id)!;
  }

  public deleteGrantor(id: number): void {
    this.db.prepare('DELETE FROM grantors WHERE id = ?').run(id);
  }

  // ==================== GRANT APPLICATIONS & GRANTS RECEIVED ====================

  private mapGrantApplicationRow(r: Record<string, unknown>): GrantApplication {
    const awarded = Number(r.amount_awarded || 0);
    const received = Number(r.amount_received || 0);
    return {
      id: Number(r.id),
      grantor_id: Number(r.grantor_id),
      fund_id: r.fund_id !== null && r.fund_id !== undefined ? Number(r.fund_id) : null,
      grant_title: String(r.grant_title || ''),
      grant_number: String(r.grant_number || ''),
      program_area: String(r.program_area || ''),
      status: (r.status as GrantStatus) || 'Researching',
      loi_due_date: String(r.loi_due_date || ''),
      application_deadline: String(r.application_deadline || ''),
      submitted_date: String(r.submitted_date || ''),
      decision_date: String(r.decision_date || ''),
      project_start_date: String(r.project_start_date || ''),
      project_end_date: String(r.project_end_date || ''),
      next_report_due_date: String(r.next_report_due_date || ''),
      amount_requested: Number(r.amount_requested || 0),
      amount_awarded: awarded,
      match_required: Number(r.match_required || 0),
      lead_writer: String(r.lead_writer || ''),
      restrictions: String(r.restrictions || ''),
      reporting_requirements: String(r.reporting_requirements || ''),
      acknowledgment_sent: Boolean(r.acknowledgment_sent),
      acknowledgment_date: String(r.acknowledgment_date || ''),
      notes: String(r.notes || ''),
      created_at: String(r.created_at || ''),
      updated_at: String(r.updated_at || ''),
      grantor_name: String(r.grantor_name || ''),
      grantor_type: (r.grantor_type as Grantor['grantor_type']) || 'Private Foundation',
      grantor_contact_name: String(r.grantor_contact_name || ''),
      grantor_email: String(r.grantor_email || ''),
      fund_name: r.fund_name ? String(r.fund_name) : 'General Operating Fund',
      amount_received: received,
      balance_remaining: Math.max(0, awarded - received),
      payments_count: Number(r.payments_count || 0),
    };
  }

  public listGrantApplications(filters?: {
    grantorId?: number;
    status?: string;
    search?: string;
  }): GrantApplication[] {
    let sql = `
      SELECT
        ga.*,
        gr.organization_name AS grantor_name,
        gr.grantor_type AS grantor_type,
        gr.contact_name AS grantor_contact_name,
        gr.email AS grantor_email,
        f.name AS fund_name,
        COALESCE((SELECT SUM(gp.amount) FROM grant_payments gp WHERE gp.grant_id = ga.id), 0) AS amount_received,
        COALESCE((SELECT COUNT(gp.id) FROM grant_payments gp WHERE gp.grant_id = ga.id), 0) AS payments_count
      FROM grant_applications ga
      JOIN grantors gr ON gr.id = ga.grantor_id
      LEFT JOIN funds f ON f.id = ga.fund_id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [];

    if (filters?.grantorId) {
      sql += ' AND ga.grantor_id = ?';
      params.push(filters.grantorId);
    }
    if (filters?.status && filters.status !== 'All') {
      if (filters.status === 'Awarded/Active') {
        sql += " AND ga.status IN ('Awarded', 'Active', 'Reporting Due', 'Completed')";
      } else if (filters.status === 'Pipeline') {
        sql += " AND ga.status IN ('Researching', 'LOI Submitted', 'Drafting', 'Submitted', 'Under Review')";
      } else {
        sql += ' AND ga.status = ?';
        params.push(filters.status);
      }
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      sql += ` AND (
        ga.grant_title LIKE ? OR
        ga.grant_number LIKE ? OR
        ga.program_area LIKE ? OR
        gr.organization_name LIKE ? OR
        ga.lead_writer LIKE ?
      )`;
      params.push(q, q, q, q, q);
    }

    sql += " ORDER BY COALESCE(NULLIF(ga.application_deadline, ''), ga.created_at) DESC, ga.id DESC";
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapGrantApplicationRow(r));
  }

  public getGrantApplication(id: number): GrantApplication | null {
    const rows = this.db
      .prepare(
        `SELECT
          ga.*,
          gr.organization_name AS grantor_name,
          gr.grantor_type AS grantor_type,
          gr.contact_name AS grantor_contact_name,
          gr.email AS grantor_email,
          f.name AS fund_name,
          COALESCE((SELECT SUM(gp.amount) FROM grant_payments gp WHERE gp.grant_id = ga.id), 0) AS amount_received,
          COALESCE((SELECT COUNT(gp.id) FROM grant_payments gp WHERE gp.grant_id = ga.id), 0) AS payments_count
        FROM grant_applications ga
        JOIN grantors gr ON gr.id = ga.grantor_id
        LEFT JOIN funds f ON f.id = ga.fund_id
        WHERE ga.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    return rows ? this.mapGrantApplicationRow(rows) : null;
  }

  public createGrantApplication(input: GrantApplicationInput): GrantApplication {
    const res = this.db
      .prepare(
        `INSERT INTO grant_applications (
          grantor_id, fund_id, grant_title, grant_number, program_area, status,
          loi_due_date, application_deadline, submitted_date, decision_date,
          project_start_date, project_end_date, next_report_due_date,
          amount_requested, amount_awarded, match_required, lead_writer,
          restrictions, reporting_requirements, acknowledgment_sent, acknowledgment_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.grantor_id,
        input.fund_id ?? null,
        input.grant_title.trim(),
        (input.grant_number || '').trim(),
        (input.program_area || '').trim(),
        input.status || 'Researching',
        input.loi_due_date || '',
        input.application_deadline || '',
        input.submitted_date || '',
        input.decision_date || '',
        input.project_start_date || '',
        input.project_end_date || '',
        input.next_report_due_date || '',
        Number(input.amount_requested || 0),
        Number(input.amount_awarded || 0),
        Number(input.match_required || 0),
        (input.lead_writer || '').trim(),
        (input.restrictions || '').trim(),
        (input.reporting_requirements || '').trim(),
        input.acknowledgment_sent ? 1 : 0,
        input.acknowledgment_date || '',
        (input.notes || '').trim()
      );
    return this.getGrantApplication(Number(res.lastInsertRowid))!;
  }

  public updateGrantApplication(
    id: number,
    input: Partial<GrantApplicationInput>
  ): GrantApplication {
    const existing = this.getGrantApplication(id);
    if (!existing) throw new Error(`Grant application ${id} not found`);
    const m = { ...existing, ...input };
    this.db
      .prepare(
        `UPDATE grant_applications SET
          grantor_id = ?, fund_id = ?, grant_title = ?, grant_number = ?, program_area = ?, status = ?,
          loi_due_date = ?, application_deadline = ?, submitted_date = ?, decision_date = ?,
          project_start_date = ?, project_end_date = ?, next_report_due_date = ?,
          amount_requested = ?, amount_awarded = ?, match_required = ?, lead_writer = ?,
          restrictions = ?, reporting_requirements = ?, acknowledgment_sent = ?, acknowledgment_date = ?,
          notes = ?, updated_at = datetime('now')
        WHERE id = ?`
      )
      .run(
        m.grantor_id,
        m.fund_id ?? null,
        m.grant_title.trim(),
        (m.grant_number || '').trim(),
        (m.program_area || '').trim(),
        m.status,
        m.loi_due_date || '',
        m.application_deadline || '',
        m.submitted_date || '',
        m.decision_date || '',
        m.project_start_date || '',
        m.project_end_date || '',
        m.next_report_due_date || '',
        Number(m.amount_requested || 0),
        Number(m.amount_awarded || 0),
        Number(m.match_required || 0),
        (m.lead_writer || '').trim(),
        (m.restrictions || '').trim(),
        (m.reporting_requirements || '').trim(),
        m.acknowledgment_sent ? 1 : 0,
        m.acknowledgment_date || '',
        (m.notes || '').trim(),
        id
      );
    return this.getGrantApplication(id)!;
  }

  public deleteGrantApplication(id: number): void {
    this.db.prepare('DELETE FROM grant_applications WHERE id = ?').run(id);
  }

  // ==================== GRANT PAYMENTS (GRANTS RECEIVED DISBURSEMENTS) ====================

  public listGrantPayments(grantId?: number): GrantPayment[] {
    let sql = `
      SELECT
        gp.*,
        ga.grant_title,
        ga.grant_number,
        ga.grantor_id,
        gr.organization_name AS grantor_name
      FROM grant_payments gp
      JOIN grant_applications ga ON ga.id = gp.grant_id
      JOIN grantors gr ON gr.id = ga.grantor_id
      WHERE 1 = 1
    `;
    const params: number[] = [];
    if (grantId) {
      sql += ' AND gp.grant_id = ?';
      params.push(grantId);
    }
    sql += ' ORDER BY gp.payment_date DESC, gp.id DESC';
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      grant_id: Number(r.grant_id),
      payment_date: String(r.payment_date),
      amount: Number(r.amount || 0),
      payment_method: String(r.payment_method || 'Check'),
      reference_number: String(r.reference_number || ''),
      thank_you_sent: Boolean(r.thank_you_sent),
      thank_you_date: String(r.thank_you_date || ''),
      notes: String(r.notes || ''),
      created_at: String(r.created_at || ''),
      grant_title: String(r.grant_title || ''),
      grant_number: String(r.grant_number || ''),
      grantor_id: Number(r.grantor_id),
      grantor_name: String(r.grantor_name || ''),
    }));
  }

  public createGrantPayment(input: GrantPaymentInput): GrantPayment {
    const res = this.db
      .prepare(
        `INSERT INTO grant_payments (
          grant_id, payment_date, amount, payment_method, reference_number,
          thank_you_sent, thank_you_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.grant_id,
        input.payment_date,
        Number(input.amount || 0),
        (input.payment_method || 'Check').trim(),
        (input.reference_number || '').trim(),
        input.thank_you_sent ? 1 : 0,
        input.thank_you_date || '',
        (input.notes || '').trim()
      );
    const id = Number(res.lastInsertRowid);
    return this.listGrantPayments(input.grant_id).find((p) => p.id === id)!;
  }

  public deleteGrantPayment(id: number): void {
    this.db.prepare('DELETE FROM grant_payments WHERE id = ?').run(id);
  }

  // ==================== DASHBOARD & ANALYTICS ====================

  public getDashboardSummary(referenceIsoDate?: string): DashboardSummary {
    const now = referenceIsoDate ? new Date(`${referenceIsoDate}T12:00:00`) : new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const startOfYear = `${year}-01-01`;
    const endOfYear = `${year}-12-31`;
    const startOfMonth = `${year}-${month}-01`;
    const endOfMonth = `${year}-${month}-31`;

    const donationAgg = this.db
      .prepare(
        `SELECT
          COALESCE(SUM(amount), 0) AS total_all,
          COUNT(id) AS count_all,
          COALESCE(SUM(CASE WHEN donation_date BETWEEN ? AND ? THEN amount ELSE 0 END), 0) AS total_ytd,
          COALESCE(SUM(CASE WHEN donation_date BETWEEN ? AND ? THEN 1 ELSE 0 END), 0) AS count_ytd,
          COALESCE(SUM(CASE WHEN donation_date BETWEEN ? AND ? THEN amount ELSE 0 END), 0) AS total_month,
          COALESCE(SUM(CASE WHEN thank_you_status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_ty_count,
          COALESCE(SUM(CASE WHEN thank_you_status = 'Pending' THEN amount ELSE 0 END), 0) AS pending_ty_amount
        FROM donations`
      )
      .get(
        startOfYear,
        endOfYear,
        startOfYear,
        endOfYear,
        startOfMonth,
        endOfMonth
      ) as Record<string, number>;

    const activeDonorsRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM donors WHERE status = 'Active'")
      .get() as { cnt: number };

    const grantorsRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM grantors')
      .get() as { cnt: number };

    const grantsAgg = this.db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN status IN ('Researching', 'LOI Submitted', 'Drafting', 'Submitted', 'Under Review') THEN 1 ELSE 0 END), 0) AS active_apps,
          COALESCE(SUM(CASE WHEN status IN ('Researching', 'LOI Submitted', 'Drafting', 'Submitted', 'Under Review') THEN amount_requested ELSE 0 END), 0) AS pipeline_requested,
          COALESCE(SUM(CASE WHEN status IN ('Awarded', 'Active', 'Reporting Due', 'Completed') THEN amount_awarded ELSE 0 END), 0) AS awarded_all
        FROM grant_applications`
      )
      .get() as Record<string, number>;

    const grantPayAgg = this.db
      .prepare(
        `SELECT
          COALESCE(SUM(amount), 0) AS received_all,
          COALESCE(SUM(CASE WHEN payment_date BETWEEN ? AND ? THEN amount ELSE 0 END), 0) AS received_ytd
        FROM grant_payments`
      )
      .get(startOfYear, endOfYear) as Record<string, number>;

    // Last 12 months giving chart
    const monthlyGiving: DashboardSummary['monthlyGiving'] = [];
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const dSum = this.db
        .prepare(
          'SELECT COALESCE(SUM(amount), 0) AS s FROM donations WHERE substr(donation_date, 1, 7) = ?'
        )
        .get(ym) as { s: number };
      const gSum = this.db
        .prepare(
          'SELECT COALESCE(SUM(amount), 0) AS s FROM grant_payments WHERE substr(payment_date, 1, 7) = ?'
        )
        .get(ym) as { s: number };
      monthlyGiving.push({
        month: ym,
        label,
        donations: Number(dSum.s || 0),
        grants: Number(gSum.s || 0),
      });
    }

    const funds = this.listFunds();
    const fundBreakdown = funds.map((f) => ({
      fund_name: f.name,
      amount: Number(f.total_raised || 0),
      count: Number(f.donation_count || 0),
      goal: Number(f.goal_amount || 0),
    }));

    const recentDonations = this.listDonations().slice(0, 8);
    const upcomingGrantDeadlines = this.listGrantApplications()
      .filter((g) => g.status !== 'Completed' && g.status !== 'Declined' && g.status !== 'Withdrawn')
      .sort((a, b) => {
        const da = a.next_report_due_date || a.application_deadline || a.loi_due_date || '9999-12-31';
        const dbDate = b.next_report_due_date || b.application_deadline || b.loi_due_date || '9999-12-31';
        return da.localeCompare(dbDate);
      })
      .slice(0, 6);

    const countYtd = Number(donationAgg.count_ytd || 0);
    const totalYtd = Number(donationAgg.total_ytd || 0);

    return {
      totalDonationsAllTime: Number(donationAgg.total_all || 0),
      totalDonationsYTD: totalYtd,
      totalDonationsThisMonth: Number(donationAgg.total_month || 0),
      donationCountAllTime: Number(donationAgg.count_all || 0),
      donationCountYTD: countYtd,
      averageGiftYTD: countYtd > 0 ? totalYtd / countYtd : 0,
      activeDonorsCount: Number(activeDonorsRow.cnt || 0),
      pendingThankYouCount: Number(donationAgg.pending_ty_count || 0),
      pendingThankYouAmount: Number(donationAgg.pending_ty_amount || 0),
      grantorsCount: Number(grantorsRow.cnt || 0),
      activeGrantApplicationsCount: Number(grantsAgg.active_apps || 0),
      totalGrantsAwardedAllTime: Number(grantsAgg.awarded_all || 0),
      totalGrantsReceivedAllTime: Number(grantPayAgg.received_all || 0),
      totalGrantsReceivedYTD: Number(grantPayAgg.received_ytd || 0),
      pipelinePendingRequested: Number(grantsAgg.pipeline_requested || 0),
      monthlyGiving,
      fundBreakdown,
      recentDonations,
      upcomingGrantDeadlines,
    };
  }

  // ==================== REPORTS, LYBUNT/SYBUNT & ANNUAL TAX STATEMENTS ====================

  public getReportsBundle(
    startDate: string,
    endDate: string,
    referenceYear?: number
  ): ReportsBundle {
    const currentYear = referenceYear || Number(endDate.slice(0, 4)) || new Date().getFullYear();
    const priorYear = currentYear - 1;

    const isInKind = (dn: {
      payment_method?: string;
      donation_type?: string;
      fund_name?: string;
      in_kind_description?: string;
    }) => {
      const pm = (dn.payment_method || '').trim().toLowerCase();
      const dt = (dn.donation_type || '').trim().toLowerCase();
      const fn = (dn.fund_name || '').trim().toLowerCase();
      return (
        pm.includes('in-kind') ||
        pm.includes('in kind') ||
        dt.includes('in-kind') ||
        dt.includes('in kind') ||
        fn.includes('in-kind') ||
        fn.includes('in kind') ||
        Boolean((dn.in_kind_description || '').trim())
      );
    };

    const allDonationsInPeriod = this.listDonations({ startDate, endDate });
    const donationsInPeriod = allDonationsInPeriod.filter((dn) => !isInKind(dn));
    const inKindDonationsInPeriod = allDonationsInPeriod.filter((dn) => isInKind(dn));

    const allFunds = this.listFunds();
    const fundById = new Map(allFunds.map((f) => [f.id, f]));
    const methodMap = new Map<string, { method: string; total: number; count: number }>();
    const fundMap = new Map<
      number | null,
      { fund_name: string; is_restricted: boolean; goal_amount: number; total: number; count: number }
    >();

    for (const dn of donationsInPeriod) {
      const m = methodMap.get(dn.payment_method) || {
        method: dn.payment_method,
        total: 0,
        count: 0,
      };
      m.total += dn.amount;
      m.count += 1;
      methodMap.set(dn.payment_method, m);

      const fund = dn.fund_id ? fundById.get(dn.fund_id) : undefined;
      const fKey = dn.fund_id ?? null;
      const fEntry = fundMap.get(fKey) || {
        fund_name: fund?.name || 'Unassigned / General',
        is_restricted: Boolean(fund?.is_restricted),
        goal_amount: Number(fund?.goal_amount || 0),
        total: 0,
        count: 0,
      };
      fEntry.total += dn.amount;
      fEntry.count += 1;
      fundMap.set(fKey, fEntry);
    }

    const topDonorRows = this.db
      .prepare(
        `SELECT
          d.*,
          SUM(CASE WHEN dn.donation_date BETWEEN ? AND ? THEN dn.amount ELSE 0 END) AS period_total,
          SUM(CASE WHEN dn.donation_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS period_count,
          SUM(dn.amount) AS lifetime_total,
          MAX(dn.donation_date) AS last_gift_date
         FROM donors d
         JOIN donations dn ON dn.donor_id = d.id
         GROUP BY d.id
         HAVING period_total > 0
         ORDER BY period_total DESC`
      )
      .all(startDate, endDate, startDate, endDate) as Array<Record<string, unknown>>;

    // LYBUNT: Gave in priorYear, $0 in currentYear
    const lybuntRows = this.db
      .prepare(
        `SELECT
          d.*,
          SUM(CASE WHEN substr(dn.donation_date, 1, 4) = ? THEN dn.amount ELSE 0 END) AS prior_year_total,
          SUM(CASE WHEN substr(dn.donation_date, 1, 4) = ? THEN dn.amount ELSE 0 END) AS curr_year_total,
          SUM(dn.amount) AS lifetime_total,
          MAX(dn.donation_date) AS last_donation_date,
          COUNT(dn.id) AS donation_count
         FROM donors d
         JOIN donations dn ON dn.donor_id = d.id
         WHERE d.status = 'Active'
         GROUP BY d.id
         HAVING prior_year_total > 0 AND curr_year_total = 0
         ORDER BY prior_year_total DESC`
      )
      .all(String(priorYear), String(currentYear)) as Array<Record<string, unknown>>;

    // SYBUNT: Gave in some year prior to currentYear, $0 in currentYear
    const sybuntRows = this.db
      .prepare(
        `SELECT
          d.*,
          SUM(CASE WHEN substr(dn.donation_date, 1, 4) = ? THEN dn.amount ELSE 0 END) AS prior_year_total,
          SUM(CASE WHEN substr(dn.donation_date, 1, 4) < ? THEN dn.amount ELSE 0 END) AS pre_curr_total,
          SUM(CASE WHEN substr(dn.donation_date, 1, 4) = ? THEN dn.amount ELSE 0 END) AS curr_year_total,
          SUM(dn.amount) AS lifetime_total,
          MAX(dn.donation_date) AS last_donation_date,
          COUNT(dn.id) AS donation_count
         FROM donors d
         JOIN donations dn ON dn.donor_id = d.id
         WHERE d.status = 'Active'
         GROUP BY d.id
         HAVING pre_curr_total > 0 AND curr_year_total = 0
         ORDER BY lifetime_total DESC`
      )
      .all(String(priorYear), String(currentYear), String(currentYear)) as Array<
        Record<string, unknown>
      >;

    const mapRetention = (r: Record<string, unknown>): DonorRetentionRecord => ({
      id: Number(r.id),
      display_name: computeDonorDisplayName({
        donor_type: String(r.donor_type || ''),
        first_name: String(r.first_name || ''),
        last_name: String(r.last_name || ''),
        organization_name: String(r.organization_name || ''),
      }),
      donor_type: (r.donor_type as Donor['donor_type']) || 'Individual',
      donor_tier: (r.donor_tier as Donor['donor_tier']) || 'Standard',
      email: String(r.email || ''),
      phone: String(r.phone || ''),
      city: String(r.city || ''),
      state: String(r.state || ''),
      prior_year_total: Number(r.prior_year_total || 0),
      lifetime_total: Number(r.lifetime_total || 0),
      last_donation_date: String(r.last_donation_date || ''),
      donation_count: Number(r.donation_count || 0),
    });

    const grantsStatusRows = this.db
      .prepare(
        `SELECT
          ga.status,
          COUNT(ga.id) AS count,
          COALESCE(SUM(ga.amount_requested), 0) AS requested,
          COALESCE(SUM(ga.amount_awarded), 0) AS awarded,
          COALESCE((
            SELECT SUM(gp.amount)
            FROM grant_payments gp
            JOIN grant_applications ga2 ON ga2.id = gp.grant_id
            WHERE ga2.status = ga.status
          ), 0) AS received
         FROM grant_applications ga
         GROUP BY ga.status
         ORDER BY awarded DESC, requested DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const grantPaymentsInPeriod = this.listGrantPayments().filter(
      (gp) => gp.payment_date >= startDate && gp.payment_date <= endDate
    );

    return {
      generatedAt: new Date().toISOString(),
      startDate,
      endDate,
      donationsInPeriod,
      inKindDonationsInPeriod,
      donationsByPaymentMethod: Array.from(methodMap.values()).sort((a, b) => b.total - a.total),
      donationsByFund: Array.from(fundMap.values()).sort((a, b) => b.total - a.total),
      topDonorsInPeriod: topDonorRows.map((r) => ({
        donor_id: Number(r.id),
        display_name: computeDonorDisplayName({
          donor_type: String(r.donor_type || ''),
          first_name: String(r.first_name || ''),
          last_name: String(r.last_name || ''),
          organization_name: String(r.organization_name || ''),
        }),
        donor_type: String(r.donor_type || 'Individual'),
        donor_tier: String(r.donor_tier || 'Standard'),
        email: String(r.email || ''),
        phone: String(r.phone || ''),
        period_total: Number(r.period_total || 0),
        period_count: Number(r.period_count || 0),
        lifetime_total: Number(r.lifetime_total || 0),
        last_gift_date: String(r.last_gift_date || ''),
      })),
      lybuntDonors: lybuntRows.map(mapRetention),
      sybuntDonors: sybuntRows.map(mapRetention),
      grantsByStatus: grantsStatusRows.map((r) => ({
        status: r.status as GrantStatus,
        count: Number(r.count || 0),
        requested: Number(r.requested || 0),
        awarded: Number(r.awarded || 0),
        received: Number(r.received || 0),
      })),
      grantPaymentsInPeriod,
    };
  }

  public getAnnualTaxStatements(year: number, donorId?: number): AnnualTaxStatement[] {
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;
    const donations = this.listDonations({
      donorId,
      startDate,
      endDate,
    });

    const grouped = new Map<number, Donation[]>();
    for (const dn of donations) {
      const list = grouped.get(dn.donor_id) || [];
      list.push(dn);
      grouped.set(dn.donor_id, list);
    }

    const codeRows = this.db
      .prepare('SELECT code, donor_id FROM anonymous_donor_codes')
      .all() as Array<{ code: string; donor_id: number | null }>;
    const codedDonorIds = new Set<number>(
      codeRows.map((r) => Number(r.donor_id || 0)).filter((n) => n > 0)
    );
    const codedNames = new Set<string>(
      codeRows.map((r) => String(r.code || '').trim().toLowerCase()).filter(Boolean)
    );

    const statements: AnnualTaxStatement[] = [];
    for (const [dId, donorDonations] of grouped.entries()) {
      const donor = this.getDonor(dId);
      if (!donor) continue;
      const sorted = [...donorDonations].sort((a, b) =>
        a.donation_date.localeCompare(b.donation_date)
      );
      const isCodedDonor =
        codedDonorIds.has(donor.id) ||
        codedNames.has((donor.display_name || '').trim().toLowerCase()) ||
        codedNames.has((donor.envelope_name || '').trim().toLowerCase());
      const personalDelivery =
        sorted.some((dn) => Boolean(dn.personal_delivery)) || isCodedDonor;
      statements.push({
        year,
        donor,
        donations: sorted,
        totalAmount: sorted.reduce((acc, x) => acc + x.amount, 0),
        totalTaxDeductible: sorted.reduce((acc, x) => acc + x.tax_deductible_amount, 0),
        totalGoodsServicesValue: sorted.reduce((acc, x) => acc + x.goods_services_value, 0),
        personal_delivery: personalDelivery,
      });
    }

    return statements.sort((a, b) => b.totalAmount - a.totalAmount);
  }

  // ==================== MAILING LABELS & ENVELOPES ====================

  public getMailingRecipients(options: MailingFilterOptions): MailingRecipient[] {
    const recipients: MailingRecipient[] = [];
    const nameFormat = options.nameFormat || 'envelope';

    if (options.audience === 'donors' || options.audience === 'both' || options.audience === 'all') {
      const donors = this.listDonors({ status: 'Active' });
      const matchingDonorIds = new Set<number>();

      if (options.fundId || options.donatedStartDate || options.donatedEndDate || options.onlyPendingThankYou) {
        const filteredDonations = this.listDonations({
          fundId: options.fundId || undefined,
          startDate: options.donatedStartDate || undefined,
          endDate: options.donatedEndDate || undefined,
          thankYouStatus: options.onlyPendingThankYou ? 'Pending' : undefined,
        });
        for (const dn of filteredDonations) {
          matchingDonorIds.add(dn.donor_id);
        }
      }

      for (const d of donors) {
        if (options.respectMailOptIn !== false) {
          if (!d.opt_in_mail || d.preferred_contact === 'Do Not Contact') continue;
        }
        if (options.donorTier && options.donorTier !== 'All' && d.donor_tier !== options.donorTier) {
          continue;
        }
        if (
          options.minLifetimeDonated !== undefined &&
          options.minLifetimeDonated > 0 &&
          Number(d.total_donated || 0) < options.minLifetimeDonated
        ) {
          continue;
        }
        if (
          (options.fundId ||
            options.donatedStartDate ||
            options.donatedEndDate ||
            options.onlyPendingThankYou) &&
          !matchingDonorIds.has(d.id)
        ) {
          continue;
        }

        const hasCompleteAddress = Boolean(
          d.address_line1.trim() && d.city.trim() && (d.state.trim() || d.postal_code.trim())
        );
        if (options.onlyCompleteAddresses !== false && !hasCompleteAddress) {
          continue;
        }

        let line1 = computeEnvelopeName(d);
        let line2 = '';
        const personName = [d.title, d.first_name, d.last_name].filter(Boolean).join(' ').trim();

        if (nameFormat === 'full_name') {
          line1 = personName || d.organization_name || computeEnvelopeName(d);
          if (personName && d.organization_name) {
            line2 = d.organization_name;
          }
        } else if (nameFormat === 'organization_first') {
          if (d.organization_name) {
            line1 = d.organization_name;
            line2 = personName ? `Attn: ${personName}` : '';
          } else {
            line1 = computeEnvelopeName(d);
          }
        } else {
          // 'envelope'
          line1 = computeEnvelopeName(d);
          if (
            (d.donor_type === 'Business' ||
              d.donor_type === 'Foundation' ||
              d.donor_type === 'Organization' ||
              d.donor_type === 'Civic/Religious') &&
            d.organization_name &&
            personName
          ) {
            line2 = `Attn: ${personName}`;
          }
        }

        recipients.push({
          key: `donor-${d.id}`,
          source: 'donor',
          sourceId: d.id,
          recipientLine1: line1,
          recipientLine2: line2,
          addressLine1: d.address_line1,
          addressLine2: d.address_line2,
          city: d.city,
          state: d.state,
          postalCode: d.postal_code,
          country: d.country,
          category: d.donor_tier,
          hasCompleteAddress,
        });
      }
    }

    if (options.audience === 'grantors' || options.audience === 'both' || options.audience === 'all') {
      const grantors = this.listGrantors();
      for (const gr of grantors) {
        if (gr.relationship_status === 'Inactive') continue;
        const hasCompleteAddress = Boolean(
          gr.address_line1.trim() && gr.city.trim() && (gr.state.trim() || gr.postal_code.trim())
        );
        if (options.onlyCompleteAddresses !== false && !hasCompleteAddress) {
          continue;
        }
        recipients.push({
          key: `grantor-${gr.id}`,
          source: 'grantor',
          sourceId: gr.id,
          recipientLine1: gr.organization_name,
          recipientLine2: gr.contact_name
            ? `Attn: ${gr.contact_name}${gr.contact_title ? `, ${gr.contact_title}` : ''}`
            : '',
          addressLine1: gr.address_line1,
          addressLine2: gr.address_line2,
          city: gr.city,
          state: gr.state,
          postalCode: gr.postal_code,
          country: gr.country,
          category: gr.grantor_type,
          hasCompleteAddress,
        });
      }
    }

    if (options.audience === 'community' || options.audience === 'all') {
      const contacts = this.listCommunityContacts({ status: 'Active' });
      for (const c of contacts) {
        if (options.respectMailOptIn !== false && !c.opt_in_mail) {
          continue;
        }
        if (
          options.communityCategory &&
          options.communityCategory !== 'All' &&
          c.category !== options.communityCategory
        ) {
          continue;
        }
        const hasCompleteAddress = Boolean(
          c.address_line1.trim() && c.city.trim() && (c.state.trim() || c.postal_code.trim())
        );
        if (options.onlyCompleteAddresses !== false && !hasCompleteAddress) {
          continue;
        }
        const personName = [c.first_name, c.last_name].filter(Boolean).join(' ').trim();
        let line1 = c.organization_name || personName || 'Community Contact';
        let line2 = '';
        if (nameFormat === 'full_name') {
          line1 = personName || c.organization_name || 'Community Contact';
          if (personName && c.organization_name) line2 = c.organization_name;
        } else if (c.organization_name && personName) {
          line1 = c.organization_name;
          line2 = `Attn: ${personName}${c.title ? `, ${c.title}` : ''}`;
        }
        recipients.push({
          key: `community-${c.id}`,
          source: 'community',
          sourceId: c.id,
          recipientLine1: line1,
          recipientLine2: line2,
          addressLine1: c.address_line1,
          addressLine2: c.address_line2,
          city: c.city,
          state: c.state,
          postalCode: c.postal_code,
          country: c.country,
          category: c.category,
          hasCompleteAddress,
        });
      }
    }

    return recipients;
  }

  // ==================== COMMUNITY DIRECTORY ====================

  private formatCommunityRow(row: Record<string, unknown>): CommunityContact {
    const orgName = String(row.organization_name || '').trim();
    const personName = [row.first_name, row.last_name]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(' ');
    const displayName =
      orgName && personName
        ? `${orgName} (${personName})`
        : orgName || personName || `Contact #${row.id}`;
    return {
      id: Number(row.id),
      organization_name: orgName,
      first_name: String(row.first_name || ''),
      last_name: String(row.last_name || ''),
      title: String(row.title || ''),
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      address_line1: String(row.address_line1 || ''),
      address_line2: String(row.address_line2 || ''),
      city: String(row.city || ''),
      state: String(row.state || ''),
      postal_code: String(row.postal_code || ''),
      country: String(row.country || 'USA'),
      category: (String(row.category || 'Chamber Member') as CommunityCategory),
      opt_in_email: Boolean(row.opt_in_email),
      opt_in_mail: Boolean(row.opt_in_mail),
      status: (String(row.status || 'Active') as CommunityStatus),
      tags: String(row.tags || ''),
      notes: String(row.notes || ''),
      created_at: String(row.created_at || ''),
      updated_at: String(row.updated_at || ''),
      display_name: displayName,
    };
  }

  public listCommunityContacts(filters?: {
    search?: string;
    category?: string;
    status?: string;
  }): CommunityContact[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filters?.category && filters.category !== 'All') {
      clauses.push('category = ?');
      params.push(filters.category);
    }
    if (filters?.status && filters.status !== 'All') {
      clauses.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      clauses.push(
        '(LOWER(organization_name) LIKE ? OR LOWER(first_name) LIKE ? OR LOWER(last_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(city) LIKE ? OR LOWER(tags) LIKE ?)'
      );
      params.push(q, q, q, q, q, q);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT * FROM community_contacts ${where} ORDER BY LOWER(COALESCE(NULLIF(organization_name,''), last_name, first_name)), id`
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.formatCommunityRow(r));
  }

  public getCommunityContact(id: number): CommunityContact {
    const row = this.db
      .prepare('SELECT * FROM community_contacts WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error(`Community contact #${id} not found.`);
    }
    return this.formatCommunityRow(row);
  }

  public createCommunityContact(input: CommunityContactInput): CommunityContact {
    const res = this.db
      .prepare(
        `INSERT INTO community_contacts (
          organization_name, first_name, last_name, title, email, phone,
          address_line1, address_line2, city, state, postal_code, country,
          category, opt_in_email, opt_in_mail, status, tags, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.organization_name || '',
        input.first_name || '',
        input.last_name || '',
        input.title || '',
        input.email || '',
        input.phone || '',
        input.address_line1 || '',
        input.address_line2 || '',
        input.city || '',
        input.state || '',
        input.postal_code || '',
        input.country || 'USA',
        input.category || 'Chamber Member',
        input.opt_in_email ? 1 : 0,
        input.opt_in_mail ? 1 : 0,
        input.status || 'Active',
        input.tags || '',
        input.notes || ''
      );
    return this.getCommunityContact(Number(res.lastInsertRowid));
  }

  public updateCommunityContact(
    id: number,
    input: Partial<CommunityContactInput>
  ): CommunityContact {
    const existing = this.getCommunityContact(id);
    const merged: CommunityContactInput = { ...existing, ...input };
    this.db
      .prepare(
        `UPDATE community_contacts SET
          organization_name = ?, first_name = ?, last_name = ?, title = ?, email = ?, phone = ?,
          address_line1 = ?, address_line2 = ?, city = ?, state = ?, postal_code = ?, country = ?,
          category = ?, opt_in_email = ?, opt_in_mail = ?, status = ?, tags = ?, notes = ?,
          updated_at = datetime('now')
        WHERE id = ?`
      )
      .run(
        merged.organization_name || '',
        merged.first_name || '',
        merged.last_name || '',
        merged.title || '',
        merged.email || '',
        merged.phone || '',
        merged.address_line1 || '',
        merged.address_line2 || '',
        merged.city || '',
        merged.state || '',
        merged.postal_code || '',
        merged.country || 'USA',
        merged.category || 'Chamber Member',
        merged.opt_in_email ? 1 : 0,
        merged.opt_in_mail ? 1 : 0,
        merged.status || 'Active',
        merged.tags || '',
        merged.notes || '',
        id
      );
    return this.getCommunityContact(id);
  }

  public deleteCommunityContact(id: number): void {
    this.db.prepare('DELETE FROM community_contacts WHERE id = ?').run(id);
  }

  public promoteCommunityContactToDonor(id: number): Donor {
    const c = this.getCommunityContact(id);
    const isOrg = Boolean(c.organization_name.trim());
    return this.createDonor({
      donor_type: isOrg ? 'Business' : 'Individual',
      title: '',
      first_name: c.first_name,
      last_name: c.last_name,
      organization_name: c.organization_name,
      envelope_name: '',
      salutation: '',
      email: c.email,
      phone: c.phone,
      alt_phone: '',
      preferred_contact: c.email ? 'Email' : 'Mail',
      address_line1: c.address_line1,
      address_line2: c.address_line2,
      city: c.city,
      state: c.state,
      postal_code: c.postal_code,
      country: c.country || 'USA',
      opt_in_mail: c.opt_in_mail,
      opt_in_email: c.opt_in_email,
      is_anonymous_default: false,
      employer: c.organization_name,
      matching_gift_eligible: false,
      donor_tier: 'Standard',
      tags: [c.category, c.tags].filter(Boolean).join(', '),
      status: 'Active',
      notes: c.notes ? `Promoted from Community Directory (${c.category}). ${c.notes}` : `Promoted from Community Directory (${c.category}).`,
    });
  }

  public importCommunityContactsCsv(
    csvContent: string,
    columnMapping?: Record<string, string>
  ): ImportSummary {
    const records = parseCsvString(csvContent);
    let communityContactsImported = 0;
    let skipped = 0;

    const getVal = (row: Record<string, string>, keys: string[]): string => {
      for (const k of keys) {
        if (row[k] !== undefined && row[k].trim() !== '') return row[k].trim();
      }
      return '';
    };

    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const rawRow of records) {
        const row = columnMapping ? applyColumnMappingToRow(rawRow, columnMapping) : rawRow;
        const orgName = getVal(row, ['organization_name', 'company_name', 'company', 'business', 'entity', 'organization']);
        const firstName = getVal(row, ['first_name', 'firstname', 'first']);
        const lastName = getVal(row, ['last_name', 'lastname', 'last']);
        const contactFull = getVal(row, ['contact', 'contact_name', 'name', 'full_name']);
        const email = getVal(row, ['email', 'email_address', 'e-mail']);

        let fName = firstName;
        let lName = lastName;
        if (!fName && !lName && contactFull) {
          const parts = contactFull.split(/\s+/);
          fName = parts[0] || '';
          lName = parts.slice(1).join(' ');
        }

        if (!orgName && !fName && !lName && !email) {
          skipped++;
          continue;
        }

        const catRaw = getVal(row, ['category', 'type', 'group', 'list']);
        const validCategories: CommunityCategory[] = [
          'Chamber Member',
          'Business Partner',
          'Civic / Government',
          'Media / Press',
          'Newsletter Subscriber',
          'Volunteer / Supporter',
          'Other',
        ];
        const category =
          validCategories.find((vc) => vc.toLowerCase() === catRaw.toLowerCase()) ||
          'Chamber Member';

        const optEmailRaw = getVal(row, ['opt_in_email', 'email_opt_in', 'newsletter']).toLowerCase();
        const optMailRaw = getVal(row, ['opt_in_mail', 'mail_opt_in']).toLowerCase();
        const statusRaw = getVal(row, ['status']).toLowerCase();
        const status: CommunityStatus =
          statusRaw === 'unsubscribed'
            ? 'Unsubscribed'
            : statusRaw === 'inactive'
              ? 'Inactive'
              : 'Active';

        this.createCommunityContact({
          organization_name: orgName,
          first_name: fName,
          last_name: lName,
          title: getVal(row, ['title', 'role', 'position']),
          email,
          phone: getVal(row, ['phone', 'telephone', 'mobile']),
          address_line1: getVal(row, ['address_line1', 'address', 'street', 'address1']),
          address_line2: getVal(row, ['address_line2', 'address2', 'suite']),
          city: getVal(row, ['city', 'town']),
          state: getVal(row, ['state', 'province', 'st']),
          postal_code: getVal(row, ['postal_code', 'zip', 'zipcode', 'postal']),
          country: getVal(row, ['country']) || 'USA',
          category,
          opt_in_email: optEmailRaw !== 'false' && optEmailRaw !== '0' && optEmailRaw !== 'no',
          opt_in_mail: optMailRaw !== 'false' && optMailRaw !== '0' && optMailRaw !== 'no',
          status,
          tags: getVal(row, ['tags', 'tag']),
          notes: getVal(row, ['notes', 'note', 'comments']),
        });
        communityContactsImported++;
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      donorsImported: 0,
      donationsImported: 0,
      grantorsImported: 0,
      grantsImported: 0,
      fundsImported: 0,
      communityContactsImported,
      skipped,
    };
  }

  // ==================== BACKUP, RESTORE & UTILITIES ====================

  public backupTo(destinationPath: string): void {
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    if (fs.existsSync(destinationPath)) {
      fs.unlinkSync(destinationPath);
    }
    const escaped = destinationPath.replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${escaped}'`);
  }

  public restoreFrom(sourcePath: string): void {
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Backup file not found: ${sourcePath}`);
    }
    // Validate that sourcePath is a valid SQLite DonorBuilder database
    const checkDb = new DatabaseSync(sourcePath, { open: true });
    try {
      const tbl = checkDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='donors'")
        .get() as { name?: string } | undefined;
      if (!tbl?.name) {
        throw new Error('Selected file is not a valid DonorBuilder database.');
      }
    } finally {
      checkDb.close();
    }

    if (this.dbPath === ':memory:') {
      throw new Error('Cannot overwrite in-memory database via file copy.');
    }

    this.close();
    // Remove WAL/SHM files before copying restored database
    for (const suffix of ['', '-wal', '-shm']) {
      const target = `${this.dbPath}${suffix}`;
      if (suffix && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    fs.copyFileSync(sourcePath, this.dbPath);
    this.openConnection();
  }

  // ==================== ADMINISTRATOR SECURITY & ZERO-OUT ====================

  public static readonly DEFAULT_ADMIN_PASSPHRASE = 'admin';

  private getAdminSecurityValue(key: string): string | undefined {
    const row = this.db
      .prepare('SELECT value FROM admin_security WHERE key = ?')
      .get(key) as { value?: string } | undefined;
    return row?.value;
  }

  private upsertAdminSecurityValue(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO admin_security (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value);
  }

  private getStoredAdminPassphraseCombined(): string | null {
    const rawHash = this.getAdminSecurityValue('admin_passphrase_hash')?.trim();
    const rawSalt = this.getAdminSecurityValue('admin_passphrase_salt')?.trim();
    if (!rawHash) return null;
    if (rawHash.includes(':')) {
      const parts = rawHash.split(':');
      if (parts.length === 2 && parts[0] && parts[1]) {
        return `${rawSalt || parts[0].trim()}:${parts[1].trim()}`;
      }
    }
    if (rawSalt) {
      return `${rawSalt}:${rawHash}`;
    }
    return null;
  }

  public isCustomAdminPassphraseSet(): boolean {
    const usingDefault = this.getAdminSecurityValue('admin_using_default');
    if (usingDefault === '1') return false;
    if (usingDefault === '0') return true;
    return Boolean(this.getStoredAdminPassphraseCombined());
  }

  public isAdminPassphraseSet(): boolean {
    return true;
  }

  public getAdminStatus(): AdminStatus {
    const org = this.getOrgSettings();
    const hasCustom = this.isCustomAdminPassphraseSet();
    return {
      passphraseConfigured: true,
      usingDefaultPassphrase: !hasCustom,
      isDatabaseEmpty: this.isDatabaseEmpty(),
      orgInitialized: Boolean(org.org_initialized),
      passwordResetEnabled: this.isPasswordResetConfigured(),
    };
  }

  public isPasswordResetConfigured(): boolean {
    const host = (this.getAdminSecurityValue('smtp_host') || '').trim();
    const fromEmail = (this.getAdminSecurityValue('smtp_from_email') || '').trim();
    return Boolean(host && fromEmail);
  }

  public getSmtpSettings(): SmtpSettings {
    const smtp_host = (this.getAdminSecurityValue('smtp_host') || '').trim();
    const storedProvider = (this.getAdminSecurityValue('smtp_provider') || '').trim();
    const smtp_provider = inferSmtpProviderFromHost(smtp_host, storedProvider || undefined);
    const rawPort = Number(this.getAdminSecurityValue('smtp_port') || '587');
    const smtp_port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 587;
    const smtp_secure = this.getAdminSecurityValue('smtp_secure') === '1';
    const smtp_user = (this.getAdminSecurityValue('smtp_user') || '').trim();
    const storedPass = this.getAdminSecurityValue('smtp_pass') || '';
    const smtp_from_email = (this.getAdminSecurityValue('smtp_from_email') || '').trim().toLowerCase();
    const smtp_from_name = (this.getAdminSecurityValue('smtp_from_name') || '').trim();
    const app_base_url = (this.getAdminSecurityValue('app_base_url') || '').trim().replace(/\/+$/, '');
    return {
      smtp_provider,
      smtp_host,
      smtp_port,
      smtp_secure,
      smtp_user,
      has_password: Boolean(storedPass),
      smtp_from_email,
      smtp_from_name,
      app_base_url,
      enabled: Boolean(smtp_host && smtp_from_email),
    };
  }

  public getSmtpTransportConfig(): SmtpSettings & { smtp_pass: string } {
    return {
      ...this.getSmtpSettings(),
      smtp_pass: this.getAdminSecurityValue('smtp_pass') || '',
    };
  }

  public updateSmtpSettings(input: SmtpSettingsInput): SmtpSettings {
    const smtp_host = (input.smtp_host || '').trim();
    const smtp_provider = isValidSmtpProviderId(input.smtp_provider)
      ? input.smtp_provider
      : inferSmtpProviderFromHost(
          smtp_host,
          (this.getAdminSecurityValue('smtp_provider') || '').trim() || undefined
        );
    const smtp_port =
      input.smtp_port !== undefined && String(input.smtp_port).trim() !== ''
        ? Number(input.smtp_port)
        : 587;
    if (!Number.isInteger(smtp_port) || smtp_port < 1 || smtp_port > 65535) {
      throw new Error('SMTP port must be a valid port number between 1 and 65535.');
    }
    const smtp_secure = Boolean(input.smtp_secure);
    const smtp_user = (input.smtp_user || '').trim();
    const smtp_from_email = (input.smtp_from_email || '').trim().toLowerCase();
    if (smtp_from_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(smtp_from_email)) {
      throw new Error('From Email Address must be a valid email address.');
    }
    const smtp_from_name = (input.smtp_from_name || '').trim();
    const app_base_url = (input.app_base_url || '').trim().replace(/\/+$/, '');
    if (app_base_url && !/^https?:\/\/.+/i.test(app_base_url)) {
      throw new Error('Public Application URL must start with http:// or https://.');
    }

    let nextPass = this.getAdminSecurityValue('smtp_pass') || '';
    if (input.clear_password) {
      nextPass = '';
    } else if (input.smtp_pass !== undefined && input.smtp_pass.trim().length > 0) {
      const trimmedPass = input.smtp_pass.trim();
      // Google Workspace App Passwords are displayed in 4-character groups with spaces; strip spaces automatically for Gmail SMTP
      nextPass =
        smtp_host.toLowerCase() === 'smtp.gmail.com'
          ? trimmedPass.replace(/\s+/g, '')
          : trimmedPass;
    }

    this.upsertAdminSecurityValue('smtp_provider', smtp_provider);
    this.upsertAdminSecurityValue('smtp_host', smtp_host);
    this.upsertAdminSecurityValue('smtp_port', String(smtp_port));
    this.upsertAdminSecurityValue('smtp_secure', smtp_secure ? '1' : '0');
    this.upsertAdminSecurityValue('smtp_user', smtp_user);
    this.upsertAdminSecurityValue('smtp_pass', nextPass);
    this.upsertAdminSecurityValue('smtp_from_email', smtp_from_email);
    this.upsertAdminSecurityValue('smtp_from_name', smtp_from_name);
    this.upsertAdminSecurityValue('app_base_url', app_base_url);

    return this.getSmtpSettings();
  }

  public setupAdminPassphrase(passphrase: string): void {
    const clean = (passphrase || '').trim();
    if (clean.length < 4) {
      throw new Error('Administrator passphrase must be at least 4 characters long.');
    }
    const hashed = hashPassphrase(clean);
    const [salt, hash] = hashed.split(':');
    this.upsertAdminSecurityValue('admin_passphrase_salt', salt);
    this.upsertAdminSecurityValue('admin_passphrase_hash', hash);
    this.upsertAdminSecurityValue('admin_using_default', '0');
    this.syncAdminUserCredential(hashed);
  }

  public verifyAdminPassphrase(passphrase: string, actorUsername?: string): boolean {
    const candidate = (passphrase || '').trim();
    if (!candidate) return false;
    if (actorUsername) {
      const actor = this.authenticateUser(actorUsername, candidate);
      if (actor && actor.role === 'admin') return true;
    }
    const combined = this.getStoredAdminPassphraseCombined();
    if (!combined) {
      return candidate === DonorDatabase.DEFAULT_ADMIN_PASSPHRASE;
    }
    return verifyPassphraseHash(candidate, combined);
  }

  public changeAdminPassphrase(currentPassphrase: string, newPassphrase: string): void {
    if (!this.verifyAdminPassphrase(currentPassphrase)) {
      throw new Error('Current Administrator password is incorrect.');
    }
    const cleanNew = (newPassphrase || '').trim();
    if (cleanNew.length < 4) {
      throw new Error('New Administrator password must be at least 4 characters long.');
    }
    const hashed = hashPassphrase(cleanNew);
    const [salt, hash] = hashed.split(':');
    this.upsertAdminSecurityValue('admin_passphrase_salt', salt);
    this.upsertAdminSecurityValue('admin_passphrase_hash', hash);
    this.upsertAdminSecurityValue(
      'admin_using_default',
      cleanNew === DonorDatabase.DEFAULT_ADMIN_PASSPHRASE ? '1' : '0'
    );
    this.syncAdminUserCredential(hashed);
  }

  /**
   * Strictly Admin-only factory reset: completely zeros out all records, funds,
   * auto-increment sequences, and organization identity so the app re-opens
   * as a 100% empty database ready for a new organization or data import.
   */
  public zeroOutForNewOrganization(
    adminPassphrase: string,
    resetAdminPassphrase = false,
    actorUsername?: string
  ): AdminStatus {
    if (!this.verifyAdminPassphrase(adminPassphrase, actorUsername)) {
      throw new Error('Invalid Administrator passphrase. Zero-out aborted.');
    }

    this.db.exec('BEGIN TRANSACTION');
    try {
      this.db.exec(`
        DELETE FROM grant_payments;
        DELETE FROM grant_applications;
        DELETE FROM grantors;
        DELETE FROM anonymous_donor_codes;
        DELETE FROM donations;
        DELETE FROM donors;
        DELETE FROM funds;
        DELETE FROM community_contacts;
        DELETE FROM org_settings;
        DELETE FROM sqlite_sequence WHERE name IN (
          'grant_payments', 'grant_applications', 'grantors', 'anonymous_donor_codes', 'donations', 'donors', 'funds', 'community_contacts'
        );
      `);
      if (resetAdminPassphrase) {
        this.db.exec(
          "DELETE FROM admin_security WHERE key IN ('admin_passphrase_hash', 'admin_passphrase_salt', 'admin_using_default');"
        );
        const defaultHashed = hashPassphrase(DonorDatabase.DEFAULT_ADMIN_PASSPHRASE);
        this.syncAdminUserCredential(defaultHashed);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.initializeSchema();
    // Physically reclaim free pages from disk
    this.db.exec('VACUUM;');
    return this.getAdminStatus();
  }

  /**
   * Strictly Admin-only partial zero-out: clears all donor and donation records
   * while leaving Community Directory, Grantors, Grants, Funds, and Org Settings intact.
   */
  public zeroOutDonorData(
    adminPassphrase: string,
    actorUsername?: string,
    skipPassphraseCheck = false
  ): {
    deletedDonors: number;
    deletedDonations: number;
    counts: ReturnType<DonorDatabase['getRecordCounts']>;
  } {
    if (!skipPassphraseCheck && !this.verifyAdminPassphrase(adminPassphrase, actorUsername)) {
      throw new Error('Invalid Administrator passphrase. Zero-out aborted.');
    }

    const before = this.getRecordCounts();
    this.db.exec('BEGIN TRANSACTION');
    try {
      this.db.exec(`
        DELETE FROM anonymous_donor_codes;
        DELETE FROM donations;
        DELETE FROM donors;
        DELETE FROM sqlite_sequence WHERE name IN ('anonymous_donor_codes', 'donations', 'donors');
        INSERT INTO org_settings (key, value) VALUES ('org_initialized', '1')
          ON CONFLICT(key) DO UPDATE SET value = '1';
      `);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.db.exec('VACUUM;');
    return {
      deletedDonors: before.donors,
      deletedDonations: before.donations,
      counts: this.getRecordCounts(),
    };
  }

  /**
   * Strictly Admin-only partial zero-out: clears all Community Directory contacts
   * while leaving Donors, Donations, Grantors, Grants, Funds, and Org Settings intact.
   */
  public zeroOutCommunityData(
    adminPassphrase: string,
    actorUsername?: string,
    skipPassphraseCheck = false
  ): {
    deletedCommunityContacts: number;
    counts: ReturnType<DonorDatabase['getRecordCounts']>;
  } {
    if (!skipPassphraseCheck && !this.verifyAdminPassphrase(adminPassphrase, actorUsername)) {
      throw new Error('Invalid Administrator passphrase. Zero-out aborted.');
    }

    const before = this.getRecordCounts();
    this.db.exec('BEGIN TRANSACTION');
    try {
      this.db.exec(`
        DELETE FROM community_contacts;
        DELETE FROM sqlite_sequence WHERE name = 'community_contacts';
        INSERT INTO org_settings (key, value) VALUES ('org_initialized', '1')
          ON CONFLICT(key) DO UPDATE SET value = '1';
      `);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.db.exec('VACUUM;');
    return {
      deletedCommunityContacts: before.communityContacts,
      counts: this.getRecordCounts(),
    };
  }

  public clearAllRecords(): void {
    this.db.exec(`
      BEGIN TRANSACTION;
      DELETE FROM grant_payments;
      DELETE FROM grant_applications;
      DELETE FROM grantors;
      DELETE FROM anonymous_donor_codes;
      DELETE FROM donations;
      DELETE FROM donors;
      DELETE FROM funds;
      DELETE FROM community_contacts;
      DELETE FROM org_settings;
      DELETE FROM sqlite_sequence WHERE name IN (
        'grant_payments', 'grant_applications', 'grantors', 'anonymous_donor_codes', 'donations', 'donors', 'funds', 'community_contacts'
      );
      COMMIT;
    `);
    this.initializeSchema();
  }

  // ==================== MULTI-TABLE CSV & JSON ARCHIVE IMPORTS ====================

  public importDonationsCsv(
    csvContent: string,
    columnMapping?: Record<string, string>
  ): ImportSummary {
    const records = parseCsvString(csvContent);
    let donorsImported = 0;
    let donationsImported = 0;
    let fundsImported = 0;
    let skipped = 0;

    const findOrMakeFund = (fundNameRaw: string): number | null => {
      const name = (fundNameRaw || '').trim();
      if (!name) return null;
      const existing = this.listFunds().find(
        (f) => f.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) return existing.id;
      const created = this.createFund({
        name,
        code: '',
        description: 'Imported from CSV',
        goal_amount: 0,
        is_restricted: false,
        is_active: true,
      });
      fundsImported++;
      return created.id;
    };

    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const rawRow of records) {
        const r = columnMapping ? applyColumnMappingToRow(rawRow, columnMapping) : rawRow;
        const rawAmount = (r.amount || r.gift_amount || r.donation_amount || '')
          .replace(/[$,\s]/g, '')
          .trim();
        const amount = Number(rawAmount);
        if (!rawAmount || isNaN(amount) || amount < 0) {
          skipped++;
          continue;
        }

        const parsedDonor = parseSmartDonorCsvRow(r);
        if (!parsedDonor) {
          skipped++;
          continue;
        }

        const allDonors = this.listDonors({ status: 'All' });
        let matchedDonor = parsedDonor.email
          ? allDonors.find(
            (d) => d.email.toLowerCase() === parsedDonor.email.toLowerCase()
          )
          : undefined;
        if (!matchedDonor) {
          const targetDisplay = computeDonorDisplayName(parsedDonor);
          matchedDonor = allDonors.find(
            (d) => (d.display_name || '').toLowerCase() === targetDisplay.toLowerCase()
          );
        }

        if (!matchedDonor) {
          matchedDonor = this.createDonor({
            donor_type: parsedDonor.donor_type,
            title: parsedDonor.title,
            first_name: parsedDonor.first_name,
            last_name: parsedDonor.last_name,
            organization_name: parsedDonor.organization_name,
            envelope_name: parsedDonor.envelope_name,
            salutation: parsedDonor.salutation,
            email: parsedDonor.email,
            phone: parsedDonor.phone,
            alt_phone: parsedDonor.alt_phone,
            preferred_contact: parsedDonor.preferred_contact,
            address_line1: parsedDonor.address_line1,
            address_line2: parsedDonor.address_line2,
            city: parsedDonor.city,
            state: parsedDonor.state,
            postal_code: parsedDonor.postal_code,
            country: parsedDonor.country,
            opt_in_mail: parsedDonor.opt_in_mail,
            opt_in_email: parsedDonor.opt_in_email,
            is_anonymous_default: false,
            employer: parsedDonor.employer,
            matching_gift_eligible: false,
            donor_tier: parsedDonor.donor_tier,
            tags: parsedDonor.tags,
            status: 'Active',
            notes: parsedDonor.notes,
          });
          donorsImported++;
        }

        const fundId = findOrMakeFund(r.fund || r.fund_name || '');
        const dateStr =
          (r.donation_date || r.date || '').trim() || new Date().toISOString().slice(0, 10);
        const tyRaw = (r.thank_you_status || r.thank_you || '').trim().toLowerCase();
        const tyStatus =
          tyRaw === 'sent' || tyRaw === 'yes' || tyRaw === 'true'
            ? 'Sent'
            : tyRaw === 'not required'
              ? 'Not Required'
              : 'Pending';

        this.createDonation({
          donor_id: matchedDonor.id,
          fund_id: fundId,
          donation_date: dateStr,
          amount,
          tax_deductible_amount: Number(
            (r.tax_deductible || r.tax_deductible_amount || String(amount)).replace(/[$,\s]/g, '')
          ),
          payment_method:
            (r.payment_method as Donation['payment_method']) || 'Check',
          reference_number: r.reference_number || r.reference__ || r.check_number || '',
          donation_type: (r.donation_type || r.type || 'One-Time') as Donation['donation_type'],
          campaign_name: r.campaign || r.campaign_name || '',
          is_anonymous: false,
          goods_services_provided: false,
          goods_services_description: '',
          goods_services_value: 0,
          in_kind_description: '',
          tribute_type: '',
          tribute_name: '',
          thank_you_status: tyStatus,
          thank_you_sent_date: r.thank_you_sent_date || (tyStatus === 'Sent' ? dateStr : ''),
          thank_you_method: (r.thank_you_method as Donation['thank_you_method']) || '',
          thank_you_sent_by: r.thank_you_sent_by || '',
          receipt_number: r.receipt_number || r.receipt__ || '',
          notes: r.notes || '',
        });
        donationsImported++;
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      donorsImported,
      donationsImported,
      grantorsImported: 0,
      grantsImported: 0,
      fundsImported,
      skipped,
    };
  }

  public importGrantsCsv(
    csvContent: string,
    columnMapping?: Record<string, string>
  ): ImportSummary {
    const records = parseCsvString(csvContent);
    let grantorsImported = 0;
    let grantsImported = 0;
    let communityContactsImported = 0;
    let fundsImported = 0;
    let skipped = 0;

    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const rawRow of records) {
        const r = columnMapping ? applyColumnMappingToRow(rawRow, columnMapping) : rawRow;
        const grantorOrg = (
          r.grantor ||
          r.grantor_name ||
          r.organization_name ||
          r.funder ||
          ''
        ).trim();
        if (!grantorOrg) {
          skipped++;
          continue;
        }

        let grantor = this.listGrantors().find(
          (g) => g.organization_name.toLowerCase() === grantorOrg.toLowerCase()
        );
        if (!grantor) {
          grantor = this.createGrantor({
            organization_name: grantorOrg,
            grantor_type:
              (r.grantor_type as Grantor['grantor_type']) || 'Private Foundation',
            contact_name: r.contact_name || '',
            contact_title: r.contact_title || '',
            email: r.email || '',
            phone: r.phone || '',
            website: r.website || '',
            portal_url: r.portal_url || '',
            ein: r.ein || '',
            address_line1: r.address_line1 || '',
            address_line2: r.address_line2 || '',
            city: r.city || '',
            state: r.state || '',
            postal_code: r.postal_code || '',
            country: r.country || 'USA',
            typical_grant_min: Number(r.typical_grant_min || 0),
            typical_grant_max: Number(r.typical_grant_max || 0),
            focus_areas: r.focus_areas || '',
            application_guidelines: r.application_guidelines || '',
            relationship_status: 'Active Partner',
            notes: r.notes || '',
          });
          grantorsImported++;
        }

        const grantTitle = (r.grant_title || r.title || r.proposal_title || '').trim();
        if (grantTitle) {
          let fundId: number | null = null;
          const fundName = (r.fund || r.fund_name || '').trim();
          if (fundName) {
            const existingFund = this.listFunds().find(
              (f) => f.name.toLowerCase() === fundName.toLowerCase()
            );
            if (existingFund) {
              fundId = existingFund.id;
            } else {
              const newFund = this.createFund({
                name: fundName,
                code: '',
                description: 'Imported from Grants CSV',
                goal_amount: 0,
                is_restricted: true,
                is_active: true,
              });
              fundId = newFund.id;
              fundsImported++;
            }
          }

          const cleanMoney = (val?: string) =>
            Number((val || '0').replace(/[$,\s]/g, '')) || 0;

          const app = this.createGrantApplication({
            grantor_id: grantor.id,
            fund_id: fundId,
            grant_title: grantTitle,
            grant_number: r.grant_number || r.grant__ || '',
            program_area: r.program_area || '',
            status: (r.status as GrantStatus) || 'Submitted',
            loi_due_date: r.loi_due_date || '',
            application_deadline: r.application_deadline || r.deadline || '',
            submitted_date: r.submitted_date || '',
            decision_date: r.decision_date || '',
            project_start_date: r.project_start_date || '',
            project_end_date: r.project_end_date || '',
            next_report_due_date: r.next_report_due_date || '',
            amount_requested: cleanMoney(r.amount_requested || r.requested),
            amount_awarded: cleanMoney(r.amount_awarded || r.awarded),
            match_required: cleanMoney(r.match_required),
            lead_writer: r.lead_writer || '',
            restrictions: r.restrictions || '',
            reporting_requirements: r.reporting_requirements || '',
            acknowledgment_sent: false,
            acknowledgment_date: '',
            notes: r.notes || '',
          });
          grantsImported++;

          const receivedAmt = cleanMoney(r.amount_received || r.received);
          if (receivedAmt > 0) {
            this.createGrantPayment({
              grant_id: app.id,
              payment_date:
                r.payment_date ||
                r.decision_date ||
                new Date().toISOString().slice(0, 10),
              amount: receivedAmt,
              payment_method: 'Check / Transfer',
              reference_number: r.grant_number || '',
              thank_you_sent: true,
              thank_you_date: '',
              notes: 'Imported grant disbursement',
            });
          }
        }
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      donorsImported: 0,
      donationsImported: 0,
      grantorsImported,
      grantsImported,
      fundsImported,
      skipped,
    };
  }

  public importMappedCsv(
    target: CsvImportTarget,
    csvContent: string,
    columnMapping?: Record<string, string>
  ): ImportSummary {
    if (target === 'donors') {
      const res = this.importDonorsCsv(csvContent, columnMapping);
      return {
        donorsImported: res.imported,
        donationsImported: 0,
        grantorsImported: 0,
        grantsImported: 0,
        fundsImported: 0,
        communityContactsImported: 0,
        skipped: res.skipped,
        detectedHeaders: res.detectedHeaders,
      };
    }
    if (target === 'community') {
      return this.importCommunityContactsCsv(csvContent, columnMapping);
    }
    if (target === 'donations') {
      return this.importDonationsCsv(csvContent, columnMapping);
    }
    return this.importGrantsCsv(csvContent, columnMapping);
  }

  public exportJsonArchive(): string {
    const payload = {
      format: 'DonorBuilder-Archive-v1',
      exportedAt: new Date().toISOString(),
      orgSettings: this.getOrgSettings(),
      funds: this.listFunds(),
      donors: this.listDonors({ status: 'All' }),
      donations: this.listDonations(),
      grantors: this.listGrantors(),
      grants: this.listGrantApplications(),
      grantPayments: this.listGrantPayments(),
      communityContacts: this.listCommunityContacts({ status: 'All' }),
      anonymousDonorCodes: this.listAnonymousDonorCodes(),
    };
    return JSON.stringify(payload, null, 2);
  }

  public overwriteFromJsonArchive(
    jsonString: string,
    adminPassphrase: string,
    actorUsername?: string,
    skipPassphraseCheck = false
  ): ImportSummary {
    if (!skipPassphraseCheck && !this.verifyAdminPassphrase(adminPassphrase, actorUsername)) {
      throw new Error('Invalid Administrator passphrase. JSON overwrite aborted.');
    }
    const parsed = JSON.parse(jsonString) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (!parsed.orgSettings &&
        !Array.isArray(parsed.funds) &&
        !Array.isArray(parsed.donors) &&
        !Array.isArray(parsed.donations) &&
        !Array.isArray(parsed.grantors) &&
        !Array.isArray(parsed.grants) &&
        !Array.isArray(parsed.grantApplications) &&
        !Array.isArray(parsed.communityContacts))
    ) {
      throw new Error('Invalid DonorBuilder JSON archive format.');
    }
    this.clearAllRecords();
    return this.importJsonArchive(jsonString);
  }

  public importJsonArchive(jsonString: string): ImportSummary {
    const parsed = JSON.parse(jsonString) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON archive file.');
    }

    let fundsImported = 0;
    let donorsImported = 0;
    let donationsImported = 0;
    let grantorsImported = 0;
    let grantsImported = 0;
    let communityContactsImported = 0;

    const fundIdMap = new Map<number, number>();
    const donorIdMap = new Map<number, number>();
    const grantorIdMap = new Map<number, number>();
    const grantIdMap = new Map<number, number>();

    if (parsed.orgSettings && typeof parsed.orgSettings === 'object') {
      this.updateOrgSettings({
        ...(parsed.orgSettings as Partial<OrgSettings>),
        org_initialized: true,
      });
    }

    this.db.exec('BEGIN TRANSACTION');
    try {

      if (Array.isArray(parsed.funds)) {
        for (const f of parsed.funds as Fund[]) {
          const existing = this.listFunds().find(
            (ef) => ef.name.toLowerCase() === String(f.name || '').toLowerCase()
          );
          if (existing) {
            fundIdMap.set(Number(f.id), existing.id);
          } else if (f.name) {
            const created = this.createFund({
              name: f.name,
              code: f.code || '',
              description: f.description || '',
              goal_amount: Number(f.goal_amount || 0),
              is_restricted: Boolean(f.is_restricted),
              can_receive_grants: f.can_receive_grants !== false,
              is_active: f.is_active !== false,
            });
            fundIdMap.set(Number(f.id), created.id);
            fundsImported++;
          }
        }
      }

      if (parsed.orgSettings && typeof parsed.orgSettings === 'object') {
        const rawDefaultFundId = (parsed.orgSettings as Partial<OrgSettings>)
          .default_donation_fund_id;
        if (rawDefaultFundId && fundIdMap.has(Number(rawDefaultFundId))) {
          const mappedDefaultFundId = fundIdMap.get(Number(rawDefaultFundId));
          this.db
            .prepare(
              "INSERT INTO org_settings (key, value) VALUES ('default_donation_fund_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
            )
            .run(mappedDefaultFundId ? String(mappedDefaultFundId) : '');
        }
      }

      if (Array.isArray(parsed.donors)) {
        for (const d of parsed.donors as Donor[]) {
          const created = this.createDonor({
            donor_type: d.donor_type || 'Individual',
            title: d.title || '',
            first_name: d.first_name || '',
            last_name: d.last_name || '',
            organization_name: d.organization_name || '',
            envelope_name: d.envelope_name || '',
            salutation: d.salutation || '',
            email: d.email || '',
            phone: d.phone || '',
            alt_phone: d.alt_phone || '',
            preferred_contact: d.preferred_contact || 'Email',
            address_line1: d.address_line1 || '',
            address_line2: d.address_line2 || '',
            city: d.city || '',
            state: d.state || '',
            postal_code: d.postal_code || '',
            country: d.country || 'USA',
            opt_in_mail: d.opt_in_mail !== false,
            opt_in_email: d.opt_in_email !== false,
            is_anonymous_default: Boolean(d.is_anonymous_default),
            employer: d.employer || '',
            matching_gift_eligible: Boolean(d.matching_gift_eligible),
            donor_tier: d.donor_tier || 'Standard',
            tags: d.tags || '',
            status: d.status || 'Active',
            notes: d.notes || '',
          });
          donorIdMap.set(Number(d.id), created.id);
          donorsImported++;
        }
      }

      if (Array.isArray(parsed.donations)) {
        for (const dn of parsed.donations as Donation[]) {
          const mappedDonorId = donorIdMap.get(Number(dn.donor_id));
          if (!mappedDonorId) continue;
          const mappedFundId = dn.fund_id ? fundIdMap.get(Number(dn.fund_id)) ?? null : null;
          this.createDonation({
            donor_id: mappedDonorId,
            fund_id: mappedFundId,
            donation_date: dn.donation_date,
            amount: Number(dn.amount || 0),
            tax_deductible_amount: Number(dn.tax_deductible_amount ?? dn.amount ?? 0),
            payment_method: dn.payment_method || 'Check',
            reference_number: dn.reference_number || '',
            donation_type: dn.donation_type || 'One-Time',
            campaign_name: dn.campaign_name || '',
            is_anonymous: Boolean(dn.is_anonymous),
            goods_services_provided: Boolean(dn.goods_services_provided),
            goods_services_description: dn.goods_services_description || '',
            goods_services_value: Number(dn.goods_services_value || 0),
            in_kind_description: dn.in_kind_description || '',
            tribute_type: dn.tribute_type || '',
            tribute_name: dn.tribute_name || '',
            personal_delivery: Boolean(dn.personal_delivery),
            thank_you_status: dn.thank_you_status || 'Pending',
            thank_you_sent_date: dn.thank_you_sent_date || '',
            thank_you_method: dn.thank_you_method || '',
            thank_you_sent_by: dn.thank_you_sent_by || '',
            receipt_number: dn.receipt_number || '',
            notes: dn.notes || '',
          });
          donationsImported++;
        }
      }

      if (Array.isArray(parsed.grantors)) {
        for (const gr of parsed.grantors as Grantor[]) {
          const created = this.createGrantor({
            organization_name: gr.organization_name,
            grantor_type: gr.grantor_type || 'Private Foundation',
            contact_name: gr.contact_name || '',
            contact_title: gr.contact_title || '',
            email: gr.email || '',
            phone: gr.phone || '',
            website: gr.website || '',
            portal_url: gr.portal_url || '',
            ein: gr.ein || '',
            address_line1: gr.address_line1 || '',
            address_line2: gr.address_line2 || '',
            city: gr.city || '',
            state: gr.state || '',
            postal_code: gr.postal_code || '',
            country: gr.country || 'USA',
            typical_grant_min: Number(gr.typical_grant_min || 0),
            typical_grant_max: Number(gr.typical_grant_max || 0),
            focus_areas: gr.focus_areas || '',
            application_guidelines: gr.application_guidelines || '',
            relationship_status: gr.relationship_status || 'Prospect',
            notes: gr.notes || '',
          });
          grantorIdMap.set(Number(gr.id), created.id);
          grantorsImported++;
        }
      }

      const archiveGrants = Array.isArray(parsed.grants)
        ? (parsed.grants as GrantApplication[])
        : Array.isArray(parsed.grantApplications)
          ? (parsed.grantApplications as GrantApplication[])
          : [];

      for (const ga of archiveGrants) {
        let mappedGrantorId = grantorIdMap.get(Number(ga.grantor_id));
        if (!mappedGrantorId && ga.grantor_name) {
          const matchByName = this.listGrantors().find(
            (g) => g.organization_name.trim().toLowerCase() === ga.grantor_name!.trim().toLowerCase()
          );
          if (matchByName) mappedGrantorId = matchByName.id;
        }
        if (!mappedGrantorId) continue;
        const mappedFundId = ga.fund_id ? fundIdMap.get(Number(ga.fund_id)) ?? null : null;
        const created = this.createGrantApplication({
          grantor_id: mappedGrantorId,
          fund_id: mappedFundId,
          grant_title: ga.grant_title,
          grant_number: ga.grant_number || '',
          program_area: ga.program_area || '',
          status: ga.status || 'Researching',
          loi_due_date: ga.loi_due_date || '',
          application_deadline: ga.application_deadline || '',
          submitted_date: ga.submitted_date || '',
          decision_date: ga.decision_date || '',
          project_start_date: ga.project_start_date || '',
          project_end_date: ga.project_end_date || '',
          next_report_due_date: ga.next_report_due_date || '',
          amount_requested: Number(ga.amount_requested || 0),
          amount_awarded: Number(ga.amount_awarded || 0),
          match_required: Number(ga.match_required || 0),
          lead_writer: ga.lead_writer || '',
          restrictions: ga.restrictions || '',
          reporting_requirements: ga.reporting_requirements || '',
          acknowledgment_sent: Boolean(ga.acknowledgment_sent),
          acknowledgment_date: ga.acknowledgment_date || '',
          notes: ga.notes || '',
        });
        grantIdMap.set(Number(ga.id), created.id);
        grantsImported++;
      }

      if (Array.isArray(parsed.grantPayments)) {
        for (const gp of parsed.grantPayments as GrantPayment[]) {
          const mappedGrantId = grantIdMap.get(Number(gp.grant_id));
          if (!mappedGrantId) continue;
          this.createGrantPayment({
            grant_id: mappedGrantId,
            payment_date: gp.payment_date,
            amount: Number(gp.amount || 0),
            payment_method: gp.payment_method || 'Check',
            reference_number: gp.reference_number || '',
            thank_you_sent: Boolean(gp.thank_you_sent),
            thank_you_date: gp.thank_you_date || '',
            notes: gp.notes || '',
          });
        }
      }

      if (Array.isArray(parsed.communityContacts)) {
        for (const c of parsed.communityContacts as CommunityContact[]) {
          this.createCommunityContact({
            organization_name: c.organization_name || '',
            first_name: c.first_name || '',
            last_name: c.last_name || '',
            title: c.title || '',
            email: c.email || '',
            phone: c.phone || '',
            address_line1: c.address_line1 || '',
            address_line2: c.address_line2 || '',
            city: c.city || '',
            state: c.state || '',
            postal_code: c.postal_code || '',
            country: c.country || 'USA',
            category: c.category || 'Chamber Member',
            opt_in_email: c.opt_in_email !== false,
            opt_in_mail: c.opt_in_mail !== false,
            status: c.status || 'Active',
            tags: c.tags || '',
            notes: c.notes || '',
          });
          communityContactsImported++;
        }
      }

      if (Array.isArray(parsed.anonymousDonorCodes)) {
        for (const ac of parsed.anonymousDonorCodes as AnonymousDonorCode[]) {
          const cleanCode = String(ac.code || '').trim();
          const hasIdentity = Boolean(
            String(ac.donor_name || '').trim() ||
              String(ac.first_name || '').trim() ||
              String(ac.last_name || '').trim() ||
              String(ac.organization_name || '').trim()
          );
          if (!cleanCode || !hasIdentity) continue;
          const exists = this.db
            .prepare('SELECT id FROM anonymous_donor_codes WHERE LOWER(code) = LOWER(?)')
            .get(cleanCode) as { id?: number } | undefined;
          if (!exists?.id) {
            this.createAnonymousDonorCode({
              code: cleanCode,
              donor_name: ac.donor_name,
              donor_type: ac.donor_type,
              donor_tier: ac.donor_tier,
              status: ac.status,
              title: ac.title,
              first_name: ac.first_name,
              last_name: ac.last_name,
              organization_name: ac.organization_name,
              email: ac.email,
              phone: ac.phone,
              address_line1: ac.address_line1,
              address_line2: ac.address_line2,
              city: ac.city,
              state: ac.state,
              postal_code: ac.postal_code,
              country: ac.country,
              tags: ac.tags,
              notes: ac.notes || '',
            });
          }
        }
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      donorsImported,
      donationsImported,
      grantorsImported,
      grantsImported,
      fundsImported,
      communityContactsImported,
      skipped: 0,
    };
  }

  public getRecordCounts(): {
    donors: number;
    donations: number;
    grantors: number;
    grants: number;
    funds: number;
    communityContacts: number;
  } {
    const q = (tbl: string) =>
      Number((this.db.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).get() as { c: number }).c || 0);
    return {
      donors: q('donors'),
      donations: q('donations'),
      grantors: q('grantors'),
      grants: q('grant_applications'),
      funds: q('funds'),
      communityContacts: q('community_contacts'),
    };
  }

  // ==================== ANONYMOUS DONOR CODE MAPPINGS (ADMIN ONLY) ====================

  public syncAnonymousDonorCodesWithDonors(): void {
    const rows = this.db
      .prepare(
        `SELECT
           adc.id,
           adc.code,
           adc.donor_type,
           adc.donor_tier,
           adc.status,
           adc.donor_id,
           adc.email AS adc_email,
           adc.phone AS adc_phone,
           adc.address_line1 AS adc_addr1,
           d.id AS linked_id,
           d.first_name AS d_first,
           d.last_name AS d_last,
           d.organization_name AS d_org,
           d.envelope_name AS d_env,
           d.donor_type AS d_type,
           d.donor_tier AS d_tier,
           d.status AS d_status
         FROM anonymous_donor_codes adc
         LEFT JOIN donors d ON d.id = adc.donor_id`
      )
      .all() as Array<Record<string, unknown>>;

    for (const r of rows) {
      const adcId = Number(r.id);
      const cleanCode = String(r.code || '').trim();
      if (!cleanCode) continue;

      const rawStatus = String(r.status || 'Active');
      const donorStatus: DonorStatus =
        rawStatus === 'Inactive' || rawStatus === 'Deceased' ? rawStatus : 'Active';
      const donorType = (String(r.donor_type || 'Individual') as DonorType) || 'Individual';
      const donorTier = (String(r.donor_tier || 'Standard') as DonorTier) || 'Standard';

      const linkedId = r.linked_id ? Number(r.linked_id) : null;
      const alreadySynced =
        linkedId !== null &&
        String(r.d_first || '') === cleanCode &&
        String(r.d_last || '') === '' &&
        String(r.d_org || '') === '' &&
        String(r.d_env || '') === cleanCode &&
        String(r.d_type || 'Individual') === donorType &&
        String(r.d_tier || 'Standard') === donorTier &&
        String(r.d_status || 'Active') === donorStatus;

      if (alreadySynced) continue;

      // If unlinked, check whether an existing donor row by code has contact/address details to rescue confidentially before scrubbing
      if (!linkedId) {
        const candidate = this.db
          .prepare(
            `SELECT id, email, phone, address_line1, address_line2, city, state, postal_code, country
             FROM donors
             WHERE LOWER(TRIM(envelope_name)) = LOWER(?)
                OR (LOWER(TRIM(first_name)) = LOWER(?) AND TRIM(last_name) = '' AND TRIM(organization_name) = '')
                OR LOWER(TRIM(organization_name)) = LOWER(?)
             LIMIT 1`
          )
          .get(cleanCode, cleanCode, cleanCode) as Record<string, unknown> | undefined;
        if (candidate?.id) {
          if (
            !String(r.adc_addr1 || '').trim() &&
            String(candidate.address_line1 || '').trim()
          ) {
            this.db
              .prepare(
                `UPDATE anonymous_donor_codes
                 SET address_line1 = ?, address_line2 = ?, city = ?, state = ?, postal_code = ?, country = ?
                 WHERE id = ?`
              )
              .run(
                String(candidate.address_line1 || ''),
                String(candidate.address_line2 || ''),
                String(candidate.city || ''),
                String(candidate.state || ''),
                String(candidate.postal_code || ''),
                String(candidate.country || 'USA') || 'USA',
                adcId
              );
          }
          if (!String(r.adc_email || '').trim() && String(candidate.email || '').trim()) {
            this.db
              .prepare('UPDATE anonymous_donor_codes SET email = ? WHERE id = ?')
              .run(String(candidate.email || ''), adcId);
          }
          if (!String(r.adc_phone || '').trim() && String(candidate.phone || '').trim()) {
            this.db
              .prepare('UPDATE anonymous_donor_codes SET phone = ? WHERE id = ?')
              .run(String(candidate.phone || ''), adcId);
          }
        }
      }

      const syncedDonorId = this.ensureCodedAnonymousDonorRecord(cleanCode, linkedId, {
        donor_type: donorType,
        donor_tier: donorTier,
        status: donorStatus,
      });
      if (syncedDonorId !== Number(r.donor_id || 0)) {
        this.db
          .prepare('UPDATE anonymous_donor_codes SET donor_id = ? WHERE id = ?')
          .run(syncedDonorId, adcId);
      }
    }
  }

  private ensureCodedAnonymousDonorRecord(
    code: string,
    existingDonorId?: number | null,
    meta?: { donor_type?: DonorType; donor_tier?: DonorTier; status?: DonorStatus }
  ): number {
    const cleanCode = code.trim();
    const donorType: DonorType = meta?.donor_type || 'Individual';
    const donorTier: DonorTier = meta?.donor_tier || 'Standard';
    const rawStatus = meta?.status || 'Active';
    const donorStatus: DonorStatus =
      rawStatus === 'Inactive' || rawStatus === 'Deceased' ? rawStatus : 'Active';

    if (existingDonorId) {
      const curr = this.getDonor(existingDonorId);
      if (curr) {
        this.db
          .prepare(
            `UPDATE donors
             SET donor_type = ?, donor_tier = ?, status = ?,
                 title = '', first_name = ?, last_name = '', organization_name = '',
                 envelope_name = ?, salutation = '',
                 email = '', phone = '', alt_phone = '',
                 address_line1 = '', address_line2 = '', city = '', state = '', postal_code = '',
                 opt_in_mail = 0, opt_in_email = 0, preferred_contact = 'Do Not Contact',
                 is_anonymous_default = 1, updated_at = datetime('now')
             WHERE id = ?`
          )
          .run(donorType, donorTier, donorStatus, cleanCode, cleanCode, existingDonorId);
        return existingDonorId;
      }
    }

    const match = this.db
      .prepare(
        `SELECT id FROM donors
         WHERE LOWER(TRIM(envelope_name)) = LOWER(?)
            OR (LOWER(TRIM(first_name)) = LOWER(?) AND TRIM(last_name) = '' AND TRIM(organization_name) = '')
            OR LOWER(TRIM(organization_name)) = LOWER(?)
         LIMIT 1`
      )
      .get(cleanCode, cleanCode, cleanCode) as { id?: number } | undefined;

    if (match?.id) {
      const matchedId = Number(match.id);
      this.db
        .prepare(
          `UPDATE donors
           SET donor_type = ?, donor_tier = ?, status = ?,
               title = '', first_name = ?, last_name = '', organization_name = '',
               envelope_name = ?, salutation = '',
               email = '', phone = '', alt_phone = '',
               address_line1 = '', address_line2 = '', city = '', state = '', postal_code = '',
               opt_in_mail = 0, opt_in_email = 0, preferred_contact = 'Do Not Contact',
               is_anonymous_default = 1, updated_at = datetime('now')
           WHERE id = ?`
        )
        .run(donorType, donorTier, donorStatus, cleanCode, cleanCode, matchedId);
      return matchedId;
    }

    const created = this.createDonor({
      donor_type: donorType,
      title: '',
      first_name: cleanCode,
      last_name: '',
      organization_name: '',
      envelope_name: cleanCode,
      salutation: '',
      email: '',
      phone: '',
      alt_phone: '',
      preferred_contact: 'Do Not Contact',
      address_line1: '',
      address_line2: '',
      city: '',
      state: '',
      postal_code: '',
      country: 'USA',
      opt_in_mail: false,
      opt_in_email: false,
      is_anonymous_default: true,
      employer: '',
      matching_gift_eligible: false,
      donor_tier: donorTier,
      tags: 'Coded Anonymous',
      status: donorStatus,
      notes: '',
    });
    return created.id;
  }

  private computeAnonymousConfidentialName(fields: {
    donor_name?: string;
    donor_type?: DonorType;
    title?: string;
    first_name?: string;
    last_name?: string;
    organization_name?: string;
  }): string {
    const first = (fields.first_name || '').trim();
    const last = (fields.last_name || '').trim();
    const org = (fields.organization_name || '').trim();
    const title = (fields.title || '').trim();
    if (first || last || org) {
      const base = computeDonorDisplayName({
        donor_type: fields.donor_type,
        title,
        first_name: first,
        last_name: last,
        organization_name: org,
      });
      if (
        title &&
        (fields.donor_type === 'Individual' ||
          fields.donor_type === 'Household' ||
          !fields.donor_type) &&
        !org &&
        !base.toLowerCase().startsWith(title.toLowerCase())
      ) {
        return `${title} ${base}`.trim();
      }
      return base;
    }
    return (fields.donor_name || '').trim();
  }

  private mapAnonymousDonorCodeRow(row: Record<string, unknown>): AnonymousDonorCode {
    const donorType = (String(row.donor_type || 'Individual') as DonorType) || 'Individual';
    const donorTier = (String(row.donor_tier || 'Standard') as DonorTier) || 'Standard';
    const status = (String(row.status || 'Active') as DonorStatus) || 'Active';
    const title = String(row.title || '');
    const firstName = String(row.first_name || '');
    const lastName = String(row.last_name || '');
    const orgName = String(row.organization_name || '');
    const storedDonorName = String(row.donor_name || '');
    const displayName =
      this.computeAnonymousConfidentialName({
        donor_name: storedDonorName,
        donor_type: donorType,
        title,
        first_name: firstName,
        last_name: lastName,
        organization_name: orgName,
      }) || storedDonorName;

    return {
      id: Number(row.id),
      code: String(row.code || ''),
      donor_name: displayName,
      donor_type: donorType,
      donor_tier: donorTier,
      status,
      title,
      first_name: firstName,
      last_name: lastName,
      organization_name: orgName,
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      address_line1: String(row.address_line1 || ''),
      address_line2: String(row.address_line2 || ''),
      city: String(row.city || ''),
      state: String(row.state || ''),
      postal_code: String(row.postal_code || ''),
      country: String(row.country || 'USA') || 'USA',
      tags: String(row.tags || ''),
      notes: String(row.notes || ''),
      donor_id:
        row.donor_id !== null && row.donor_id !== undefined && Number(row.donor_id) > 0
          ? Number(row.donor_id)
          : null,
      created_at: String(row.created_at || ''),
      updated_at: String(row.updated_at || ''),
      display_name: displayName,
      donation_count: Number(row.donation_count || 0),
      total_donated: Number(row.total_donated || 0),
      last_donation_date: row.last_donation_date ? String(row.last_donation_date) : null,
    };
  }

  public listAnonymousDonorCodes(): AnonymousDonorCode[] {
    this.syncAnonymousDonorCodesWithDonors();
    const rows = this.db
      .prepare(
        `SELECT
           adc.*,
           COUNT(dn.id) AS donation_count,
           COALESCE(SUM(dn.amount), 0) AS total_donated,
           MAX(dn.donation_date) AS last_donation_date
         FROM anonymous_donor_codes adc
         LEFT JOIN donations dn ON dn.donor_id = adc.donor_id
         GROUP BY adc.id
         ORDER BY adc.code COLLATE NOCASE ASC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapAnonymousDonorCodeRow(r));
  }

  public getAnonymousDonorCode(id: number): AnonymousDonorCode | null {
    const row = this.db
      .prepare(
        `SELECT
           adc.*,
           COUNT(dn.id) AS donation_count,
           COALESCE(SUM(dn.amount), 0) AS total_donated,
           MAX(dn.donation_date) AS last_donation_date
         FROM anonymous_donor_codes adc
         LEFT JOIN donations dn ON dn.donor_id = adc.donor_id
         WHERE adc.id = ?
         GROUP BY adc.id`
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapAnonymousDonorCodeRow(row) : null;
  }

  public createAnonymousDonorCode(input: AnonymousDonorCodeInput): AnonymousDonorCode {
    const code = (input.code || '').trim();
    if (!code) {
      throw new Error('Anonymous Code is required.');
    }
    const donorType: DonorType = input.donor_type || 'Individual';
    const donorTier: DonorTier = input.donor_tier || 'Standard';
    const status: DonorStatus = input.status || 'Active';
    let title = (input.title || '').trim();
    let firstName = (input.first_name || '').trim();
    let lastName = (input.last_name || '').trim();
    const orgName = (input.organization_name || '').trim();
    const rawFallbackName = (input.donor_name || '').trim();

    if (!firstName && !lastName && !orgName && rawFallbackName) {
      const parsed = parsePersonOrCoupleName(rawFallbackName);
      title = title || parsed.title;
      firstName = parsed.firstName || rawFallbackName;
      lastName = parsed.lastName;
    }

    const donorName = this.computeAnonymousConfidentialName({
      donor_name: rawFallbackName,
      donor_type: donorType,
      title,
      first_name: firstName,
      last_name: lastName,
      organization_name: orgName,
    });

    if (!donorName) {
      throw new Error(
        'Please enter a First Name, Last Name, or Organization Name for this anonymous donor.'
      );
    }

    const dup = this.db
      .prepare('SELECT id FROM anonymous_donor_codes WHERE LOWER(code) = LOWER(?)')
      .get(code) as { id?: number } | undefined;
    if (dup?.id) {
      throw new Error(`Code "${code}" is already mapped to an anonymous donor.`);
    }

    const donorId = this.ensureCodedAnonymousDonorRecord(code, null, {
      donor_type: donorType,
      donor_tier: donorTier,
      status,
    });
    const res = this.db
      .prepare(
        `INSERT INTO anonymous_donor_codes (
           code, donor_name, donor_type, donor_tier, status,
           title, first_name, last_name, organization_name,
           email, phone, address_line1, address_line2, city, state, postal_code, country,
           tags, notes, donor_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        donorName,
        donorType,
        donorTier,
        status,
        title,
        firstName,
        lastName,
        orgName,
        (input.email || '').trim(),
        (input.phone || '').trim(),
        (input.address_line1 || '').trim(),
        (input.address_line2 || '').trim(),
        (input.city || '').trim(),
        (input.state || '').trim(),
        (input.postal_code || '').trim(),
        (input.country || 'USA').trim() || 'USA',
        (input.tags || '').trim(),
        (input.notes || '').trim(),
        donorId
      );
    return this.getAnonymousDonorCode(Number(res.lastInsertRowid))!;
  }

  public updateAnonymousDonorCode(
    id: number,
    input: Partial<AnonymousDonorCodeInput>
  ): AnonymousDonorCode {
    const existing = this.getAnonymousDonorCode(id);
    if (!existing) {
      throw new Error(`Anonymous donor code #${id} not found.`);
    }
    const nextCode = input.code !== undefined ? input.code.trim() : existing.code;
    if (!nextCode) {
      throw new Error('Anonymous Code is required.');
    }
    const donorType: DonorType = input.donor_type ?? existing.donor_type;
    const donorTier: DonorTier = input.donor_tier ?? existing.donor_tier;
    const status: DonorStatus = input.status ?? existing.status;
    const title = input.title !== undefined ? input.title.trim() : existing.title;
    const firstName =
      input.first_name !== undefined ? input.first_name.trim() : existing.first_name;
    const lastName =
      input.last_name !== undefined ? input.last_name.trim() : existing.last_name;
    const orgName =
      input.organization_name !== undefined
        ? input.organization_name.trim()
        : existing.organization_name;
    const rawFallbackName =
      input.donor_name !== undefined ? input.donor_name.trim() : existing.donor_name;

    const nextDonorName = this.computeAnonymousConfidentialName({
      donor_name: rawFallbackName,
      donor_type: donorType,
      title,
      first_name: firstName,
      last_name: lastName,
      organization_name: orgName,
    });

    if (!nextDonorName) {
      throw new Error(
        'Please enter a First Name, Last Name, or Organization Name for this anonymous donor.'
      );
    }

    const dup = this.db
      .prepare('SELECT id FROM anonymous_donor_codes WHERE LOWER(code) = LOWER(?) AND id != ?')
      .get(nextCode, id) as { id?: number } | undefined;
    if (dup?.id) {
      throw new Error(`Code "${nextCode}" is already mapped to another anonymous donor.`);
    }

    const donorId = this.ensureCodedAnonymousDonorRecord(nextCode, existing.donor_id, {
      donor_type: donorType,
      donor_tier: donorTier,
      status,
    });
    this.db
      .prepare(
        `UPDATE anonymous_donor_codes
         SET code = ?, donor_name = ?, donor_type = ?, donor_tier = ?, status = ?,
             title = ?, first_name = ?, last_name = ?, organization_name = ?,
             email = ?, phone = ?, address_line1 = ?, address_line2 = ?,
             city = ?, state = ?, postal_code = ?, country = ?,
             tags = ?, notes = ?, donor_id = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(
        nextCode,
        nextDonorName,
        donorType,
        donorTier,
        status,
        title,
        firstName,
        lastName,
        orgName,
        input.email !== undefined ? input.email.trim() : existing.email,
        input.phone !== undefined ? input.phone.trim() : existing.phone,
        input.address_line1 !== undefined ? input.address_line1.trim() : existing.address_line1,
        input.address_line2 !== undefined ? input.address_line2.trim() : existing.address_line2,
        input.city !== undefined ? input.city.trim() : existing.city,
        input.state !== undefined ? input.state.trim() : existing.state,
        input.postal_code !== undefined ? input.postal_code.trim() : existing.postal_code,
        input.country !== undefined ? input.country.trim() || 'USA' : existing.country || 'USA',
        input.tags !== undefined ? input.tags.trim() : existing.tags,
        input.notes !== undefined ? input.notes.trim() : existing.notes,
        donorId,
        id
      );
    return this.getAnonymousDonorCode(id)!;
  }

  public deleteAnonymousDonorCode(id: number): void {
    this.db.prepare('DELETE FROM anonymous_donor_codes WHERE id = ?').run(id);
  }

  // ==================== USER ACCOUNTS, ROLE-BASED ACCESS & SESSIONS (SQLite) ====================

  public static readonly DEFAULT_NEW_USER_PASSWORD = 'password';

  private static isValidTableHeaderTheme(val: unknown): val is TableHeaderTheme {
    return (
      val === 'emerald' ||
      val === 'slate-light' ||
      val === 'slate-dark' ||
      val === 'navy' ||
      val === 'teal' ||
      val === 'indigo' ||
      val === 'burgundy' ||
      val === 'rose'
    );
  }

  private static isValidSidebarTheme(val: unknown): val is SidebarTheme {
    return (
      val === 'slate-dark' ||
      val === 'navy' ||
      val === 'emerald-dark' ||
      val === 'teal-dark' ||
      val === 'indigo-dark' ||
      val === 'burgundy' ||
      val === 'slate-light' ||
      val === 'sand-light'
    );
  }

  private normalizeUsername(username: string): string {
    return (username || '').trim().toLowerCase();
  }

  private normalizeAndValidateUserEmail(rawEmail: string | undefined, excludeUserId?: number): string {
    const clean = (rawEmail || '').trim().toLowerCase();
    if (!clean) return '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      throw new Error('Please enter a valid email address.');
    }
    const clash = (
      excludeUserId !== undefined
        ? this.db
            .prepare('SELECT username FROM users WHERE LOWER(TRIM(email)) = ? AND id != ?')
            .get(clean, excludeUserId)
        : this.db
            .prepare('SELECT username FROM users WHERE LOWER(TRIM(email)) = ?')
            .get(clean)
    ) as { username?: string } | undefined;
    if (clash?.username) {
      throw new Error(`Email "${clean}" is already assigned to @${clash.username}.`);
    }
    return clean;
  }

  private mapUserRow(row: Record<string, unknown>): AppUser {
    return {
      username: String(row.username),
      display_name: String(row.display_name || row.username),
      email: String(row.email || '').trim().toLowerCase(),
      role: row.role === 'admin' ? 'admin' : 'user',
      active: Boolean(row.is_active),
      must_change_password: Boolean(row.must_change_password),
      color_mode: row.color_mode === 'dark' ? 'dark' : 'light',
      table_header_theme: DonorDatabase.isValidTableHeaderTheme(row.table_header_theme)
        ? row.table_header_theme
        : 'emerald',
      sidebar_theme: DonorDatabase.isValidSidebarTheme(row.sidebar_theme)
        ? row.sidebar_theme
        : 'slate-dark',
      created_at: String(row.created_at || ''),
      updated_at: String(row.updated_at || ''),
    };
  }

  private hashSessionToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private ensureDefaultAdminUser(): void {
    const countRow = this.db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number };
    if (Number(countRow?.c || 0) > 0) return;

    const inherited = this.getStoredAdminPassphraseCombined();
    const passwordHash = inherited || hashPassphrase(DonorDatabase.DEFAULT_ADMIN_PASSPHRASE);
    this.db
      .prepare(
        `INSERT INTO users (username, display_name, email, role, password_hash, is_active, must_change_password)
         VALUES ('admin', 'Administrator', '', 'admin', ?, 1, 0)`
      )
      .run(passwordHash);
  }

  private syncAdminUserCredential(passwordHash: string): void {
    const existing = this.db
      .prepare("SELECT id FROM users WHERE username = 'admin'")
      .get() as { id?: number } | undefined;
    if (existing?.id) {
      this.db
        .prepare(
          "UPDATE users SET password_hash = ?, role = 'admin', is_active = 1, must_change_password = 0, updated_at = datetime('now') WHERE id = ?"
        )
        .run(passwordHash, existing.id);
    } else {
      this.db
        .prepare(
          `INSERT INTO users (username, display_name, email, role, password_hash, is_active, must_change_password)
           VALUES ('admin', 'Administrator', '', 'admin', ?, 1, 0)`
        )
        .run(passwordHash);
    }
  }

  public listUsers(): AppUser[] {
    const rows = this.db
      .prepare(
        `SELECT id, username, display_name, email, role, is_active, must_change_password, color_mode, table_header_theme, sidebar_theme, created_at, updated_at
         FROM users
         ORDER BY CASE WHEN username = 'admin' THEN 0 WHEN role = 'admin' THEN 1 ELSE 2 END, username ASC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapUserRow(r));
  }

  public getUserByUsername(username: string): AppUser | null {
    const norm = this.normalizeUsername(username);
    if (!norm) return null;
    const row = this.db
      .prepare(
        `SELECT id, username, display_name, email, role, is_active, must_change_password, color_mode, table_header_theme, sidebar_theme, created_at, updated_at
         FROM users WHERE username = ?`
      )
      .get(norm) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public createUser(input: CreateUserInput): AppUser {
    const username = this.normalizeUsername(input.username);
    if (!/^[a-z0-9._-]{2,32}$/.test(username)) {
      throw new Error('Username must be 2-32 characters (letters, numbers, ., _, -).');
    }
    const existing = this.db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(username) as { id?: number } | undefined;
    if (existing?.id) {
      throw new Error(`User "${username}" already exists.`);
    }
    const email = this.normalizeAndValidateUserEmail(input.email);
    const displayName = (input.display_name || '').trim() || username;
    const cleanPass =
      input.password !== undefined && input.password.trim().length > 0
        ? input.password.trim()
        : DonorDatabase.DEFAULT_NEW_USER_PASSWORD;
    if (cleanPass.length < 4) {
      throw new Error('Password must be at least 4 characters long.');
    }
    const role: UserRole = input.role === 'admin' ? 'admin' : 'user';
    // Only require a password change on sign-in when the user's password is the default "password"
    const mustChange =
      username !== 'admin' && cleanPass === DonorDatabase.DEFAULT_NEW_USER_PASSWORD;
    const passwordHash = hashPassphrase(cleanPass);

    this.db
      .prepare(
        `INSERT INTO users (username, display_name, email, role, password_hash, is_active, must_change_password)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(username, displayName, email, role, passwordHash, mustChange ? 1 : 0);

    const created = this.getUserByUsername(username);
    if (!created) {
      throw new Error('Failed to create user.');
    }
    return created;
  }

  public updateUser(username: string, updates: UpdateUserInput): AppUser {
    const norm = this.normalizeUsername(username);
    const row = this.db
      .prepare(
        `SELECT id, username, display_name, email, role, password_hash, is_active, must_change_password
         FROM users WHERE username = ?`
      )
      .get(norm) as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error(`User "${username}" not found.`);
    }

    const userId = Number(row.id);
    const currRole: UserRole = row.role === 'admin' ? 'admin' : 'user';
    const currActive = Boolean(row.is_active);
    const currMustChange = Boolean(row.must_change_password);
    const nextRole: UserRole =
      updates.role !== undefined ? (updates.role === 'admin' ? 'admin' : 'user') : currRole;
    const nextActive = updates.active !== undefined ? Boolean(updates.active) : currActive;
    let nextMustChange =
      updates.must_change_password !== undefined
        ? Boolean(updates.must_change_password)
        : currMustChange;

    if (currRole === 'admin' && currActive && (nextRole !== 'admin' || !nextActive)) {
      const countRow = this.db
        .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?")
        .get(userId) as { c: number };
      if (Number(countRow?.c || 0) === 0) {
        throw new Error('Cannot remove or deactivate the last active administrator.');
      }
    }

    let nextPasswordHash = String(row.password_hash);
    if (updates.password !== undefined && updates.password.trim().length > 0) {
      const cleanPass = updates.password.trim();
      if (cleanPass.length < 4) {
        throw new Error('Password must be at least 4 characters long.');
      }
      nextPasswordHash = hashPassphrase(cleanPass);
      // Flag must_change_password ONLY if the newly set password is the default "password"
      nextMustChange =
        norm !== 'admin' && cleanPass === DonorDatabase.DEFAULT_NEW_USER_PASSWORD;
      if (norm === 'admin') {
        const [salt, hash] = nextPasswordHash.split(':');
        this.upsertAdminSecurityValue('admin_passphrase_salt', salt);
        this.upsertAdminSecurityValue('admin_passphrase_hash', hash);
        this.upsertAdminSecurityValue(
          'admin_using_default',
          cleanPass === DonorDatabase.DEFAULT_ADMIN_PASSPHRASE ? '1' : '0'
        );
      }
    }

    const displayName =
      updates.display_name !== undefined
        ? updates.display_name.trim() || norm
        : String(row.display_name || norm);
    const nextEmail =
      updates.email !== undefined
        ? this.normalizeAndValidateUserEmail(updates.email, userId)
        : String(row.email || '').trim().toLowerCase();

    this.db
      .prepare(
        `UPDATE users
         SET display_name = ?, email = ?, role = ?, password_hash = ?, is_active = ?, must_change_password = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(
        displayName,
        nextEmail,
        nextRole,
        nextPasswordHash,
        nextActive ? 1 : 0,
        nextMustChange ? 1 : 0,
        userId
      );

    if (!nextActive) {
      this.db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userId);
    }

    return this.getUserByUsername(norm)!;
  }

  public changeOwnPassword(
    username: string,
    currentPassword: string,
    newPassword: string
  ): void {
    const norm = this.normalizeUsername(username);
    const row = this.db
      .prepare('SELECT id, password_hash, is_active, must_change_password FROM users WHERE username = ?')
      .get(norm) as
      | { id: number; password_hash: string; is_active: number; must_change_password: number }
      | undefined;
    if (!row || !row.is_active) {
      throw new Error('User not found or inactive.');
    }
    const cleanCurr = (currentPassword || '').trim();
    const cleanNew = (newPassword || '').trim();
    if (!verifyPassphraseHash(cleanCurr, row.password_hash)) {
      throw new Error('Current password is incorrect.');
    }
    if (cleanNew.length < 4) {
      throw new Error('New password must be at least 4 characters long.');
    }
    if (cleanNew === cleanCurr) {
      throw new Error('New password must be different from your current password.');
    }
    if (Boolean(row.must_change_password) && cleanNew === DonorDatabase.DEFAULT_NEW_USER_PASSWORD) {
      throw new Error('Please choose a new password other than the default "password".');
    }
    this.updateUser(norm, { password: cleanNew, must_change_password: false });
  }

  public updateUserPreferences(username: string, prefs: UserThemePreferences): AppUser {
    const norm = this.normalizeUsername(username);
    const row = this.db
      .prepare(
        `SELECT id, color_mode, table_header_theme, sidebar_theme
         FROM users WHERE username = ?`
      )
      .get(norm) as
      | {
          id: number;
          color_mode: string;
          table_header_theme: string;
          sidebar_theme: string;
        }
      | undefined;
    if (!row) {
      throw new Error(`User "${username}" not found.`);
    }

    const nextColorMode =
      prefs.color_mode !== undefined
        ? prefs.color_mode === 'dark'
          ? 'dark'
          : 'light'
        : row.color_mode === 'dark'
          ? 'dark'
          : 'light';

    const nextTableHeaderTheme: TableHeaderTheme =
      prefs.table_header_theme !== undefined &&
      DonorDatabase.isValidTableHeaderTheme(prefs.table_header_theme)
        ? prefs.table_header_theme
        : DonorDatabase.isValidTableHeaderTheme(row.table_header_theme)
          ? row.table_header_theme
          : 'emerald';

    const nextSidebarTheme: SidebarTheme =
      prefs.sidebar_theme !== undefined &&
      DonorDatabase.isValidSidebarTheme(prefs.sidebar_theme)
        ? prefs.sidebar_theme
        : DonorDatabase.isValidSidebarTheme(row.sidebar_theme)
          ? row.sidebar_theme
          : 'slate-dark';

    this.db
      .prepare(
        `UPDATE users
         SET color_mode = ?, table_header_theme = ?, sidebar_theme = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(nextColorMode, nextTableHeaderTheme, nextSidebarTheme, row.id);

    return this.getUserByUsername(norm)!;
  }

  public deleteUser(username: string): void {
    const norm = this.normalizeUsername(username);
    const row = this.db
      .prepare('SELECT id, role, is_active FROM users WHERE username = ?')
      .get(norm) as { id: number; role: string; is_active: number } | undefined;
    if (!row) return;
    if (row.role === 'admin' && Boolean(row.is_active)) {
      const countRow = this.db
        .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?")
        .get(row.id) as { c: number };
      if (Number(countRow?.c || 0) === 0) {
        throw new Error('Cannot delete the last active administrator.');
      }
    }
    this.db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
  }

  public authenticateUser(username: string, password: string): AppUser | null {
    const norm = this.normalizeUsername(username);
    const cleanPass = (password || '').trim();
    if (!norm || !cleanPass) return null;
    const row = this.db
      .prepare(
        `SELECT id, username, display_name, email, role, password_hash, is_active, must_change_password, color_mode, table_header_theme, sidebar_theme, created_at, updated_at
         FROM users WHERE username = ?`
      )
      .get(norm) as Record<string, unknown> | undefined;
    if (!row || !Boolean(row.is_active)) return null;
    if (!verifyPassphraseHash(cleanPass, String(row.password_hash))) {
      return null;
    }
    const shouldMustChange =
      norm !== 'admin' && cleanPass === DonorDatabase.DEFAULT_NEW_USER_PASSWORD;
    this.db
      .prepare(
        "UPDATE users SET last_login_at = datetime('now'), must_change_password = ? WHERE id = ?"
      )
      .run(shouldMustChange ? 1 : 0, Number(row.id));
    row.must_change_password = shouldMustChange ? 1 : 0;
    return this.mapUserRow(row);
  }

  public createSession(username: string, ttlDays = 7): { token: string; expiresAt: string } {
    const norm = this.normalizeUsername(username);
    const row = this.db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(norm) as { id: number } | undefined;
    if (!row) {
      throw new Error('User not found.');
    }
    this.db.prepare("DELETE FROM user_sessions WHERE expires_at <= datetime('now')").run();
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashSessionToken(token);
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19);
    this.db
      .prepare('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(tokenHash, row.id, expiresAt);
    return { token, expiresAt };
  }

  public getSessionUser(token: string): AppUser | null {
    if (!token) return null;
    const tokenHash = this.hashSessionToken(token);
    const row = this.db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.email, u.role, u.is_active, u.must_change_password, u.color_mode, u.table_header_theme, u.sidebar_theme, u.created_at, u.updated_at, s.expires_at
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return null;
    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
    if (String(row.expires_at) <= nowUtc || !Boolean(row.is_active)) {
      this.db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    return this.mapUserRow(row);
  }

  public deleteSession(token: string): void {
    if (!token) return;
    const tokenHash = this.hashSessionToken(token);
    this.db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash);
  }

  public deleteUserSessions(username: string): void {
    const norm = this.normalizeUsername(username);
    const row = this.db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(norm) as { id: number } | undefined;
    if (row) {
      this.db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(row.id);
    }
  }

  public createPasswordResetToken(
    email: string,
    ttlMinutes = 30
  ): { token: string; expiresAt: string; user: AppUser } | null {
    const normEmail = (email || '').trim().toLowerCase();
    if (!normEmail) return null;

    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
    this.db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ?').run(nowUtc);

    const row = this.db
      .prepare(
        `SELECT id, username, display_name, email, role, is_active, must_change_password, color_mode, table_header_theme, sidebar_theme, created_at, updated_at
         FROM users
         WHERE LOWER(TRIM(email)) = ? AND is_active = 1`
      )
      .get(normEmail) as Record<string, unknown> | undefined;
    if (!row) return null;

    const userId = Number(row.id);
    // Replace any previous pending reset tokens for this user so only the latest link is active
    this.db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userId);

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashSessionToken(token);
    const expiresDate = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const expiresAt = expiresDate.toISOString().replace('T', ' ').slice(0, 19);

    this.db
      .prepare(
        'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used_at) VALUES (?, ?, ?, ?)'
      )
      .run(tokenHash, userId, expiresAt, '');

    return {
      token,
      expiresAt,
      user: this.mapUserRow(row),
    };
  }

  public verifyPasswordResetToken(token: string): PasswordResetTokenVerification {
    const clean = (token || '').trim();
    if (!clean) return { valid: false };
    const tokenHash = this.hashSessionToken(clean);
    const row = this.db
      .prepare(
        `SELECT r.expires_at, r.used_at, u.username, u.display_name, u.is_active
         FROM password_reset_tokens r
         JOIN users u ON u.id = r.user_id
         WHERE r.token_hash = ?`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return { valid: false };
    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
    if (
      !Boolean(row.is_active) ||
      Boolean(String(row.used_at || '').trim()) ||
      String(row.expires_at) <= nowUtc
    ) {
      return { valid: false };
    }
    return {
      valid: true,
      username: String(row.username),
      display_name: String(row.display_name || row.username),
    };
  }

  public consumePasswordResetToken(token: string, newPassword: string): AppUser {
    const cleanToken = (token || '').trim();
    const cleanPass = (newPassword || '').trim();
    if (!cleanToken) {
      throw new Error('This password reset link is invalid or has expired. Please request a new link.');
    }
    if (cleanPass.length < 4) {
      throw new Error('Password must be at least 4 characters long.');
    }

    const tokenHash = this.hashSessionToken(cleanToken);
    const row = this.db
      .prepare(
        `SELECT r.user_id, r.expires_at, r.used_at, u.username, u.is_active
         FROM password_reset_tokens r
         JOIN users u ON u.id = r.user_id
         WHERE r.token_hash = ?`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;

    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
    if (
      !row ||
      !Boolean(row.is_active) ||
      Boolean(String(row.used_at || '').trim()) ||
      String(row.expires_at) <= nowUtc
    ) {
      throw new Error('This password reset link is invalid or has expired. Please request a new link.');
    }

    const username = String(row.username);
    if (username !== 'admin' && cleanPass === DonorDatabase.DEFAULT_NEW_USER_PASSWORD) {
      throw new Error('Please choose a new password other than the default "password".');
    }

    const userId = Number(row.user_id);
    const updated = this.updateUser(username, {
      password: cleanPass,
      must_change_password: false,
    });

    this.db
      .prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE token_hash = ?")
      .run(tokenHash);
    this.db
      .prepare('DELETE FROM password_reset_tokens WHERE user_id = ? AND token_hash != ?')
      .run(userId, tokenHash);
    this.db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId);

    return updated;
  }
}
