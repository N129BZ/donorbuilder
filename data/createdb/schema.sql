-- ============================================================================
-- DonorBuilder Web — SQLite Database Schema (Tables, Constraints & Indexes)
-- Compatible with SQLite 3.x / Node.js built-in `node:sqlite`
-- Usage: sqlite3 data/donorbuilder.sqlite < data/createdb/schema.sql
-- ============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

BEGIN TRANSACTION;

-- ----------------------------------------------------------------------------
-- 1. Organization & Document Layout Settings (Key-Value Store)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS org_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ----------------------------------------------------------------------------
-- 2. Administrator Security Metadata (Passphrase Salt, Hash & Flags)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_security (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ----------------------------------------------------------------------------
-- 3. Application Users & Role-Based Access Control
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
  color_mode TEXT NOT NULL DEFAULT 'light' CHECK (color_mode IN ('light', 'dark')),
  table_header_theme TEXT NOT NULL DEFAULT 'emerald',
  sidebar_theme TEXT NOT NULL DEFAULT 'slate-dark',
  last_login_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 4. Authenticated User Sessions (SHA-256 Hashed Session Tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 4b. Single-Use Password Reset Tokens (SHA-256 Hashed Reset Tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 5. Designated Funds & Campaigns
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS funds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  goal_amount REAL NOT NULL DEFAULT 0 CHECK (goal_amount >= 0),
  is_restricted INTEGER NOT NULL DEFAULT 0 CHECK (is_restricted IN (0, 1)),
  can_receive_grants INTEGER NOT NULL DEFAULT 1 CHECK (can_receive_grants IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 6. Donors Directory
-- ----------------------------------------------------------------------------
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
  opt_in_mail INTEGER NOT NULL DEFAULT 1 CHECK (opt_in_mail IN (0, 1)),
  opt_in_email INTEGER NOT NULL DEFAULT 1 CHECK (opt_in_email IN (0, 1)),
  is_anonymous_default INTEGER NOT NULL DEFAULT 0 CHECK (is_anonymous_default IN (0, 1)),
  employer TEXT NOT NULL DEFAULT '',
  matching_gift_eligible INTEGER NOT NULL DEFAULT 0 CHECK (matching_gift_eligible IN (0, 1)),
  donor_tier TEXT NOT NULL DEFAULT 'Standard',
  tags TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 7. Donations & Thank-You / IRS 501(c)(3) Receipt Ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  donor_id INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
  fund_id INTEGER REFERENCES funds(id) ON DELETE SET NULL,
  donation_date TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount >= 0),
  tax_deductible_amount REAL NOT NULL DEFAULT 0 CHECK (tax_deductible_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'Check',
  reference_number TEXT NOT NULL DEFAULT '',
  donation_type TEXT NOT NULL DEFAULT 'One-Time',
  campaign_name TEXT NOT NULL DEFAULT '',
  is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK (is_anonymous IN (0, 1)),
  goods_services_provided INTEGER NOT NULL DEFAULT 0 CHECK (goods_services_provided IN (0, 1)),
  goods_services_description TEXT NOT NULL DEFAULT '',
  goods_services_value REAL NOT NULL DEFAULT 0 CHECK (goods_services_value >= 0),
  in_kind_description TEXT NOT NULL DEFAULT '',
  tribute_type TEXT NOT NULL DEFAULT '',
  tribute_name TEXT NOT NULL DEFAULT '',
  personal_delivery INTEGER NOT NULL DEFAULT 0 CHECK (personal_delivery IN (0, 1)),
  thank_you_status TEXT NOT NULL DEFAULT 'Pending',
  thank_you_sent_date TEXT NOT NULL DEFAULT '',
  thank_you_method TEXT NOT NULL DEFAULT '',
  thank_you_sent_by TEXT NOT NULL DEFAULT '',
  receipt_number TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 8. Institutional Grantors & Foundations
-- ----------------------------------------------------------------------------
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
  typical_grant_min REAL NOT NULL DEFAULT 0 CHECK (typical_grant_min >= 0),
  typical_grant_max REAL NOT NULL DEFAULT 0 CHECK (typical_grant_max >= 0),
  focus_areas TEXT NOT NULL DEFAULT '',
  application_guidelines TEXT NOT NULL DEFAULT '',
  relationship_status TEXT NOT NULL DEFAULT 'Prospect',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 9. Grant Applications & Award Agreements
-- ----------------------------------------------------------------------------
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
  amount_requested REAL NOT NULL DEFAULT 0 CHECK (amount_requested >= 0),
  amount_awarded REAL NOT NULL DEFAULT 0 CHECK (amount_awarded >= 0),
  match_required REAL NOT NULL DEFAULT 0 CHECK (match_required >= 0),
  lead_writer TEXT NOT NULL DEFAULT '',
  restrictions TEXT NOT NULL DEFAULT '',
  reporting_requirements TEXT NOT NULL DEFAULT '',
  acknowledgment_sent INTEGER NOT NULL DEFAULT 0 CHECK (acknowledgment_sent IN (0, 1)),
  acknowledgment_date TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 10. Grant Disbursements / Installments Received
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grant_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grant_id INTEGER NOT NULL REFERENCES grant_applications(id) ON DELETE CASCADE,
  payment_date TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'Check',
  reference_number TEXT NOT NULL DEFAULT '',
  thank_you_sent INTEGER NOT NULL DEFAULT 0 CHECK (thank_you_sent IN (0, 1)),
  thank_you_date TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 11. Community & Outreach Directory
-- ----------------------------------------------------------------------------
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
  opt_in_email INTEGER NOT NULL DEFAULT 1 CHECK (opt_in_email IN (0, 1)),
  opt_in_mail INTEGER NOT NULL DEFAULT 1 CHECK (opt_in_mail IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'Active',
  tags TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------------------
-- 12. Confidential Anonymous Donor Code Mappings (Admin Only)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_donations_donor_id ON donations(donor_id);
CREATE INDEX IF NOT EXISTS idx_donations_date ON donations(donation_date);
CREATE INDEX IF NOT EXISTS idx_donations_thank_you ON donations(thank_you_status);
CREATE INDEX IF NOT EXISTS idx_grants_grantor_id ON grant_applications(grantor_id);
CREATE INDEX IF NOT EXISTS idx_grants_status ON grant_applications(status);
CREATE INDEX IF NOT EXISTS idx_grant_payments_grant_id ON grant_payments(grant_id);
CREATE INDEX IF NOT EXISTS idx_community_category ON community_contacts(category);
CREATE INDEX IF NOT EXISTS idx_community_status ON community_contacts(status);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON password_reset_tokens(expires_at);

-- ----------------------------------------------------------------------------
-- Default Blank Organization Settings
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO org_settings (key, value) VALUES
  ('org_name', ''),
  ('tagline', ''),
  ('ein', ''),
  ('address_line1', ''),
  ('address_line2', ''),
  ('city', ''),
  ('state', ''),
  ('postal_code', ''),
  ('country', 'USA'),
  ('phone', ''),
  ('email', ''),
  ('website', ''),
  ('signatory_name', ''),
  ('signatory_title', ''),
  ('thank_you_template', 'Dear {{salutation}},' || char(10) || char(10) || 'On behalf of {{org_name}}, thank you sincerely for your generous gift of {{amount}} received on {{donation_date}} in support of our {{fund_name}}.{{tribute_note}}' || char(10) || char(10) || 'Your partnership directly sustains our mission and makes a lasting impact in our community.' || char(10) || char(10) || '{{tax_statement}}'),
  ('personal_delivery_thank_you_template', 'On behalf of {{org_name}}, thank you sincerely for your generous gift of {{amount}} received on {{donation_date}} in support of our {{fund_name}}.{{tribute_note}}' || char(10) || char(10) || 'Your partnership directly sustains our mission and makes a lasting impact in our community.' || char(10) || char(10) || '{{tax_statement}}'),
  ('tax_statement_boilerplate', 'No goods or services were provided in exchange for this contribution. {{org_name}} is a registered 501(c)(3) tax-exempt non-profit organization (EIN: {{ein}}). Please retain this letter for your tax records.'),
  ('document_header_template', '{{address_line1}}' || char(10) || '{{city_state_zip}}' || char(10) || '{{phone}}' || char(10) || 'EIN: {{ein}}'),
  ('tax_statement_body_template', 'Dear {{salutation}}, thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.' || char(10) || char(10) || '{{donations_table}}'),
  ('personal_delivery_tax_statement_body_template', 'Thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.' || char(10) || char(10) || '{{donations_table}}'),
  ('tax_statement_footer_template', 'With sincere thanks for your support in {{year}},' || char(10) || char(10) || '{{signature}}' || char(10) || '{{signatory_name}}' || char(10) || '{{signatory_title}}' || char(10) || '{{org_name}}'),
  ('tax_statement_table_font_size', '10'),
  ('tax_statement_table_header_font_size', '10'),
  ('document_top_margin_in', '0.75'),
  ('document_bottom_margin_in', '0.75'),
  ('document_header_font_size', '12'),
  ('thank_you_body_font_size', '14'),
  ('tax_statement_body_font_size', '14'),
  ('document_footer_font_size', '12'),
  ('thank_you_logo_enabled', '1'),
  ('thank_you_logo_url', './images/donorbuilder-icon.svg'),
  ('thank_you_logo_position', 'top-left'),
  ('thank_you_logo_height', '56'),
  ('thank_you_logo_offset_x', '0'),
  ('thank_you_logo_offset_y', '0'),
  ('thank_you_signature_enabled', '0'),
  ('thank_you_signature_font', 'Great Vibes'),
  ('thank_you_signature_text', ''),
  ('thank_you_signature_size', '32'),
  ('thank_you_signature_color', '#1e3a8a'),
  ('default_donation_fund_id', ''),
  ('fiscal_year_start_month', '1'),
  ('currency_symbol', '$'),
  ('gift_amount_increment', '1'),
  ('community_directory_title', 'Community Directory'),
  ('table_header_theme', 'emerald'),
  ('org_initialized', '0');

COMMIT;
