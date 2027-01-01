# DonorBuilder — Non-Profit Donors, Donations, and Grants Management System

**DonorBuilder** is a full-stack web application for non-profit organizations to manage **donors**, **confidential anonymous donor codes**, **donations**, **community contacts**, **thank-you letters & IRS 501(c)(3) tax receipts**, **grantors**, **grant applications & disbursements received**, **financial & retention reports**, and **Avery mailing labels & #10 envelopes**.

Built on **Express 5 + Node.js + SQLite (`node:sqlite`) + React 19 + TypeScript + Tailwind CSS**, DonorBuilder runs locally, on a LAN/cloud server, or in a Docker container, and synchronizes changes across open browser sessions in real time via Server-Sent Events (SSE).

---

## Key Capabilities

1. **User Authentication, Session Security & Role-Based Access Control (RBAC)**
   - Secure username/password authentication backed by `scrypt` password hashing and `HttpOnly; SameSite=Lax` SQLite-persisted session cookies.
   - **Non-Persistent Browser Sessions & Zero Password Storage**: Session cookies omit `Max-Age`/`Expires` so closing the browser requires signing in again; passwords are never stored in cookies or web storage, and browser password autofill is suppressed on login forms.
   - **Temporary Password Lifecycle**: New user accounts default to the temporary password `"password"` and enforce a mandatory password change upon first sign-in (accounts created or reset with a custom password are not prompted).
   - **Administrator (`admin`) & Standard (`user`) Roles**: Administrators manage user accounts (with deletion confirmation), organization settings, confidential anonymous donor codes, backups, exports, and resets, while standard users manage day-to-day donor, donation, grant, and mailing workflows.
   - **Master `@admin` Account Safeguards**: The primary `@admin` account is protected against deletion or modification by secondary admins, and full factory zero-out is restricted exclusively to `@admin`.
   - **Strict No-Cache Delivery**: Express, Vite, HTML meta directives, and client `fetch` calls enforce `no-store, no-cache, must-revalidate` with ETags disabled so browsers never cache stale views or data.

2. **Donor Stewardship, Confidential Anonymous Codes & Custom Community Directory**
   - Track Individual, Household/Couple, Business, Foundation, Organization, and Civic/Religious supporters with envelope names, salutations, contact preferences, matching-gift eligibility, stewardship tiers, tags, and notes.
   - **Confidential Anonymous Donor Code Directory (Admin-Only)**: Dedicated administrator-only view linking confidential real names, mailing addresses, and stewardship notes to anonymous ledger codes while exposing **only** the anonymous code in the public **Donors Directory** (with automatic two-way `Tier / Type` and `Status` syncing).
   - **Automatic `ANON-FL01` Code Generation**: Entering an anonymous donor's First and Last Name automatically defaults their code to `ANON-<FirstInitial><LastInitial><01>` with a sequential leading-zero count for matching initials (e.g., `ANON-JD01` for *John Doe*, `ANON-JD02` for *James Doe*).
   - **Customizable Community Directory**: Maintain a separate outreach directory (Chamber members, civic partners, volunteers, media) with one-click promotion to Donor and an administrator-configurable directory title in **Admin Console**.
   - **Interactive CSV Field Mapper**: Import Donors, Donations, Grants, and Community Contacts with automatic header matching, sample row previews, and custom column mapping.

3. **Donations Ledger, Personal Delivery Letters & Configurable Document Layouts**
   - Record monetary and **In-Kind** gifts by payment method (Check, Card, ACH, Cash, Online Portal, Donor-Advised Fund, Stock/Securities, In-Kind), designated fund, campaign, and tribute/memorial honoree.
   - **Exact Duplicate Detection**: One-click **Find Exact Duplicates** toggle in the Donations Ledger summary bar identifies donations matching Donor, Date, Exact Amount, Fund, and Payment Method and pins/highlights duplicate groups at the top of the table.
   - **Flexible Decimal Entry & Configurable Stepper**: Supports exact decimal cent amounts alongside quick Up/Down increment buttons whose dollar step value (`gift_amount_increment`) is user-definable in **Organization Settings**.
   - **Automatic Receipting & Quid Pro Quo Calculation**: Generates `RCP-YYYY-NNNN` receipt numbers and calculates IRS fair-market-value `tax_deductible_amount`.
   - **`Personal Delivery?` Workflow & Templates**: Flagging a gift for **Personal Delivery** queues a `Pending Letter`, omits the recipient name/address block, salutation, and script signature when printing Thank-You Letters and Year-End Tax Statements (using dedicated **Personal Delivery** templates in Organization Settings for handwritten completion), and automatically sets Delivery Method to `Hand-Delivered` when printed.
   - **Thank-You Letters Queue Filtering**: Filter acknowledgments by status, **Sent Date**, **Delivery Method** (including `Any Method`), and **Sent / Signed By**, with single or batch printing.
   - **Customizable Letterheads**: Upload organization logos, adjust logo alignment/offsets, choose cursive digital signatures, configure margins and font sizes, and keep multi-line mission taglines cleanly balanced beside right-aligned address/phone/EIN headers.

4. **Grantors, Grant Applications & Disbursements Received**
   - Directory of Private/Community Foundations, Corporate Giving programs, Charitable Trusts, and Government Agencies with contacts, typical grant ranges, focus areas, and guidelines.
   - Track proposals across the full grant lifecycle (`Researching`, `LOI Submitted`, `Drafting`, `Submitted`, `Under Review`, `Awarded`, `Active`, `Reporting Due`, `Completed`, `Declined`, `Withdrawn`).
   - Record **Grant Payments / Disbursements Received** against awarded grants with automatic tracking of received totals, remaining balances, and compliance report deadlines.

5. **Reports, Retention Analytics & Mailing Labels Studio**
   - **Financial & Fund Summary**: Monetary inflow breakdown by Restricted/Unrestricted Fund and Payment Method, plus a separate **In-Kind Giving** ledger.
   - **Top Donors** & **LYBUNT / SYBUNT Retention Reports** (*Last Year / Some Year But Unfortunately Not This Year*).
   - **Annual Year-End Donor Tax Statements**: Itemized per-donor calendar-year contribution statements with standard and Personal Delivery templates.
   - **Report-Specific PDF Filenames**: Saving any report or letter to PDF automatically defaults the filename to the active report or receipt title.
   - **Mailing Labels & Envelopes Studio**: Inch-accurate layouts for **Avery 5160 / 5161 / 5162 / 5163** label sheets and **#10 Business Envelopes**, with X/Y offset calibration, font size (`6 pt – 18 pt`), vertical alignment, bold first-line toggle, partial-sheet label skipping, and CSV export.

6. **Per-User Themes, Responsive Mobile/Tablet UI & Data Portability**
   - **Per-User Theme Preferences**: Each user independently customizes and saves their own **Light / Dark Mode**, **Left-Hand Menu Panel Theme** (8 color themes), and **Table Column Header Theme** (8 color themes) in SQLite via **Theme & Color Preferences**, plus interface zoom (`75% – 250%`).
   - **Mobile & Tablet Ready (PWA)**: Responsive `100dvh` layout with a slide-out navigation drawer on phones/tablets, quick return-to-Dashboard click on the upper-left DonorBuilder icon, and a Web App Manifest (`manifest.webmanifest`) supporting *Add to Home Screen*.
   - **SQLite Backups & JSON Archives**: Dedicated Admin Console backup panel for one-click **SQLite Database Backup & Restore** (`.sqlite`) and **JSON Organization Archive Export & Import** (`.json`, including full grantor, grant application, and grant payment history).

---

## Prerequisites

- **Node.js `22.5.0` or newer** (required for the built-in `node:sqlite` module)
- **npm** (included with Node.js)
- *(Optional)* **Docker & Docker Compose** for containerized server deployments

---

## Quick Start (Local / Bare-Metal)

### 1. Install Dependencies

```bash
npm install
```

### 2. Run in Development Mode

Starts both the Express API server (`http://localhost:3000` via `tsx watch`) and the Vite React dev server (`http://localhost:5173` with `/api` proxy and hot module replacement):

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

## Docker Deployment (Tested on Ubuntu Docker container / Oracle Cloud)

DonorBuilder includes a multi-stage [Dockerfile](Dockerfile) (`linux/amd64` and `linux/arm64`) and [docker-compose.yml](docker-compose.yml) configured to run as a non-root `node` process with a built-in container healthcheck and persistent external SQLite/image storage.

```bash
# Build and start the container in the background
docker compose up -d --build

# View container logs
docker compose logs -f
```

By default, [docker-compose.yml](docker-compose.yml) maps:
- Host `/home/ubuntu/app-data` → container `/app/data` (persisting `donorbuilder.sqlite` and uploaded `images/` across container rebuilds)
- Ports `80:3000` and `3000:3000` bound on `0.0.0.0`

---

## Default Sign-In & Security

On a fresh database, DonorBuilder creates a default master administrator account:

- **Username:** `admin`
- **Password:** `admin`

> **Important:** After signing in for the first time, change the default password immediately via **Admin Console → Administrator Password** (or the **Change Password** key icon in the bottom-left sidebar). Additional `admin` and `user` accounts can be created under **Admin Console → User Accounts & Permissions** (new accounts without a custom password default to `"password"` and must choose a new password at first login).

---

## Configuration & Data Storage

By default, DonorBuilder stores all persistent files in `./data/`:

- **SQLite Database:** `./data/donorbuilder.sqlite` (runs in `WAL` journal mode with foreign keys enforced)
- **Uploaded Organization Logos:** `./data/images/`
- **Reference SQLite DDL Schema:** `./data/createdb/schema.sql`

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
├── Dockerfile              # Multi-stage Node 22 production container image
├── docker-compose.yml      # Docker Compose service & persistent app-data volume config
├── data/
│   └── createdb/
│       └── schema.sql      # Reference SQLite DDL for all tables, indexes & constraints
├── public/                 # Branding icons, PWA manifest, default logos & signature fonts
├── src/
│   ├── server/
│   │   ├── index.ts        # Express 5 HTTP API, session cookie auth, no-cache headers, SSE & static hosting
│   │   ├── database.ts     # DonorDatabase SQLite schema, migrations, queries, imports, reports & RBAC
│   │   └── seed.ts         # Optional sample organization seed data for evaluation
│   ├── shared/
│   │   ├── types.ts        # Shared TypeScript interfaces and domain types
│   │   ├── formatters.ts   # Currency/date formatters, CSV parser, ANON-FL01 generator & letter renderer
│   │   └── csvMapping.ts   # Header auto-matching and custom CSV field mapping
│   └── renderer/
│       ├── App.tsx         # Main application shell, responsive drawer, auth gate & shortcuts
│       ├── api.ts          # Browser HTTP/SSE client implementing DonorApi
│       ├── styles.css      # Tailwind CSS v4, per-user sidebar themes, dark mode & print media styles
│       ├── components/     # Reusable UI modals, LetterDocumentLayout, ThankYouLetterSheet
│       └── views/          # Views (Dashboard, Donors, AnonymousDonorCodes, Donations, Grants, Appearance, etc.)
└── tests/
    └── unit/               # Vitest SQLite & Express HTTP API integration tests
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
