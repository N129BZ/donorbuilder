# DonorBuilder Web — Non-Profit Donor, Donation & Grant Management System

**DonorBuilder Web** is a web application for non-profit organizations to manage **donors**, **donations**, **community contacts**, **thank-you letters & IRS 501(c)(3) tax receipts**, **grantors**, **grant applications & disbursements received**, **financial & retention reports**, and **Avery mailing labels & #10 envelopes**.

Built on **Express 5 + Node.js + SQLite (`node:sqlite`) + React 19 + TypeScript + Tailwind CSS**, DonorBuilder Web can either run locally or as a client/server web application amd can synchronize changes across open browser tabs in real time via Server-Sent Events (SSE).

---

## Key Capabilities

1. **User Authentication & Role-Based Access Control (RBAC)**
   - Secure username/password authentication backed by `scrypt` password hashing and `HttpOnly` SQLite-persisted session cookies.
   - **Administrator (`admin`)** and **Standard (`user`)** roles: administrators manage users, organization settings, data exports, backups, and resets, while standard users can manage day-to-day donor, donation, grant, and mailing workflows.
   - **Master `@admin` Account Safeguards**: The primary `@admin` account is protected against deletion or unauthorized modification, and full factory zero-out is restricted exclusively to `@admin`.

2. **Donor Stewardship Profiles & Community Directory**
   - Track Individual, Household/Couple, Business, Foundation, Organization, and Civic/Religious supporters.
   - Store formal envelope names, letter salutations, addresses, email/phone numbers, mail/email opt-in preferences, employer matching-gift eligibility, donor tiers, tags, and stewardship notes.
   - Maintain a separate **Community Directory** for non-donor outreach contacts (Chamber members, civic partners, volunteers, media) with one-click promotion to a Donor profile.
   - Built-in **Interactive CSV Field Mapper** with header auto-matching, sample row preview, and custom column mapping.

3. **Donations, Thank-You Letters & Configurable Document Layouts**
   - Record monetary and **In-Kind** gifts by payment method (Check, Card, ACH, Cash, Online Portal, Donor-Advised Fund, Stock/Securities, In-Kind), designated fund, campaign, and tribute/memorial honoree, with duplicate-gift detection.
   - Automatic receipt numbering (`RCP-YYYY-NNNN`) and IRS *quid pro quo* fair-market-value deductibility calculation (`tax_deductible_amount`).
   - Dedicated **Thank-You Letters Queue** (`Pending`, `Sent`, `Not Required`) with single or batch printable letters.
   - **Customizable Letter & Tax Statement Layouts**: Upload custom organization logos, configure logo placement and offsets, enable cursive digital signatures, and fine-tune top/bottom page margins and font sizes for headers, letter bodies, tax tables, and footers.

4. **Grantors, Grant Applications & Disbursements Received**
   - Directory of Private/Community Foundations, Corporate Giving programs, Charitable Trusts, and Government Agencies with contacts, typical grant ranges, focus areas, and guidelines.
   - Track proposals across the full grant lifecycle (`Researching`, `LOI Submitted`, `Drafting`, `Submitted`, `Under Review`, `Awarded`, `Active`, `Reporting Due`, `Completed`, `Declined`, `Withdrawn`).
   - Record **Grant Payments / Disbursements Received** against awarded grants with automatic tracking of received totals, remaining balances, and compliance report deadlines.

5. **Reports, Retention Analytics & Mailing Labels Studio**
   - **Financial & Fund Summary**: Monetary inflow breakdown by Restricted/Unrestricted Fund and Payment Method, plus a dedicated **In-Kind Giving** ledger.
   - **Top Donors** & **LYBUNT / SYBUNT Retention Reports** (*Last Year / Some Year But Unfortunately Not This Year*).
   - **Annual Year-End Donor Tax Statements**: Itemized per-donor calendar-year contribution statements with customizable header, body, and footer templates.
   - **Mailing Labels & Envelopes Studio**: Inch-accurate layouts for **Avery 5160 / 5161 / 5162 / 5163** label sheets and **#10 Business Envelopes**, with per-template X/Y offset calibration, font size (`6 pt – 18 pt`), vertical alignment, bold first-line toggle, partial-sheet label skipping, and CSV export.

6. **Personalization, Accessibility & Data Portability**
   - **Light & Dark Mode** toggle, customizable **Table Header Color Themes**, and **Interface Zoom (`75% – 250%`)**.
   - One-click **SQLite Database Backup & Restore** (`.sqlite`) and full **JSON Organization Archive Export & Import** (`.json`).

---

## Prerequisites

- **Node.js `22.5.0` or newer** (required for the built-in `node:sqlite` module)
- **npm** (included with Node.js)

---

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Run in Development Mode

Starts both the Express API server (`http://localhost:3000` with `tsx watch`) and the Vite React dev server (`http://localhost:5173` with `/api` proxy and hot module replacement):

```bash
npm run dev
```

Then open **http://localhost:5173** in your browser.

### 3. Build & Run in Production

Compiles the TypeScript server (`dist-server/`) and bundles the React frontend (`dist/`), then serves both from Express on a single port:

```bash
# Build server + client and start on http://0.0.0.0:3000
npm start
```

Or run the steps separately:

```bash
npm run build
npm run serve
```

---

## Default Sign-In & Security

On a fresh database, DonorBuilder Web creates a default master administrator account:

- **Username:** `admin`
- **Password:** `admin`

> **Important:** After signing in for the first time, change the default password immediately via **Admin Console → Administrator Password** (or the **Change Password** key icon in the bottom-left sidebar). Additional `admin` and `user` accounts can be created and managed under **Admin Console → User Accounts & Permissions**.

---

## Configuration & Data Storage

By default, DonorBuilder Web stores all persistent files in `./data/`:

- **SQLite Database:** `./data/donorbuilder.sqlite` (runs in `WAL` journal mode with foreign keys enforced)
- **Uploaded Organization Logos:** `./data/images/`

You can customize server binding and storage paths with environment variables:

| Environment Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP port for the Express server |
| `HOST` | `0.0.0.0` | Network interface address to bind |
| `DONORBUILDER_DATA_DIR` | `./data` | Directory for persistent data and uploaded images |
| `DONORBUILDER_DB_PATH` | `./data/donorbuilder.sqlite` | Path to the SQLite database file |

Example:

```bash
PORT=8080 DONORBUILDER_DATA_DIR=/var/lib/donorbuilder npm run serve
```

---

## Project Structure

```text
donorbuilder-web/
├── public/                 # Static branding icons, default logos, and signature fonts
├── src/
│   ├── server/
│   │   ├── index.ts        # Express 5 HTTP API, session cookie auth, SSE, and static hosting
│   │   ├── database.ts     # DonorDatabase SQLite schema, queries, imports, reports & RBAC
│   │   └── seed.ts         # Optional sample organization seed data for evaluation
│   ├── shared/
│   │   ├── types.ts        # Shared TypeScript interfaces and domain types
│   │   ├── formatters.ts   # Currency/date formatters, CSV parser, and letter template renderer
│   │   └── csvMapping.ts   # Header auto-matching and custom CSV field mapping
│   └── renderer/
│       ├── App.tsx         # Main application shell, navigation, auth gate & shortcuts
│       ├── api.ts          # Browser HTTP/SSE client implementing DonorApi
│       ├── styles.css      # Tailwind CSS v4, dark mode overrides & print media styles
│       ├── components/     # Reusable UI modals, LetterDocumentLayout, ThankYouLetterSheet
│       └── views/          # Feature views (Dashboard, Donors, Donations, Grants, Reports, etc.)
└── tests/
    └── unit/               # Vitest unit & HTTP API integration tests
```

---

## Running Tests & Typechecking

```bash
# Run the Vitest SQLite & Express API test suite
npm test

# Type-check client and server TypeScript
npx tsc --noEmit
npm run build:server
```

---

## License

Released under the [MIT License](LICENSE).
