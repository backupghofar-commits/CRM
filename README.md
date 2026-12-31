# TAMIMA - Business Operations

Comprehensive business operations, Umrah bookings, payments, invoices, and ticket management workspace built with React, TypeScript, Vite, Tailwind CSS, Express, PostgreSQL (Cloud SQL + Drizzle ORM), and Firebase.

## Key Modules

The workspace is organized into 8 role-aware ERP domain groups:

- **Management** — Dashboard, Analytics, Management Reports, Approvals & OCR Desk, Storage Vault
- **CRM & Sales** — Bookings, Clients / Agents & Vendors (`/crm`), Invoices & Documents
- **Travel Operations** — Hotels, Flights & Boarding Passes, Haramain Rail (HHR) management & QR scanner, Vehicles
- **Umrah** — Umrah Ops Hub, Visa Processing, LA B2B
- **Ziarat** — City Tour & Packages
- **Cash Desk** — Pay In, Pay Out, Remittance Legs, Refunds & Balances
- **Accounting** — Chart of Accounts, General Ledger, Statements, Bank Reconciliation, FX Revaluation & Periods
- **Settings** — Organization Profile, Clock & Calendar, Hotel Master, Visa Defaults, Data Master, Users & Access, Subscription & Audit

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite, PWA (`vite-plugin-pwa`)
- **Backend:** Express (`server.ts`, bundled to `server.js` via `scripts/build-server.mjs`)
- **Database:** PostgreSQL (Cloud SQL / `pg`) with Drizzle ORM (`src/db/`)
- **Authentication & Storage:** Firebase Authentication (Admin ID-token verification on API routes) & Firebase Cloud Storage/Firestore
- **Document & Scan Processing:** `tesseract.js` (runtime CDN traineddata with `/tmp` caching), `pdfjs-dist`, `@napi-rs/canvas`, `jsqr`, `pdf-lib`, `jspdf`, `exceljs`, `jszip`
- **AI Features:** Server-side `@google/genai` integration via `GEMINI_API_KEY`

## Prerequisites

- Node.js 22+
- Bun (lockfile uses `bun.lock`) or npm
- PostgreSQL database (Cloud SQL env vars or `DATABASE_URL`)
- Firebase project configuration (`firebase-applet-config.json`)

## Environment Variables

Copy `.env.example` to `.env` for local development (never commit secrets):

- `GEMINI_API_KEY` — Required for server-side Gemini API routes
- `APP_URL` — Public service URL for self-referential links and callbacks
- `DATABASE_URL` — Optional PostgreSQL connection string when Cloud SQL env vars (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) are not set
- `PASSPORT_RETENTION_DAYS` — Days before superseded/expired passport archive intakes become eligible for admin purge (default: `90`)

Optional Android TWA variables: `ANDROID_PACKAGE_NAME`, `ANDROID_SHA256_CERT_FINGERPRINTS`.

## Scripts

| Command | Description |
| --- | --- |
| `bun install` | Install all development and runtime dependencies from `bun.lock` |
| `npm run dev` | Start development server (`tsx server.ts` on port `3000` with Vite middleware) |
| `npm run build` | Build frontend (`dist/`) and minified bundled server (`server.js`) |
| `npm start` | Run the production server (`node server.js`) |
| `npm run lint` / `npm run typecheck` | Run TypeScript checks (`tsc --noEmit`) |
| `npm run clean` | Remove generated `dist/` and `server.js` |
| `npm run deploy:check-size` | Print read-only deployment storage audit |
| `npm run deploy:prune` | Prune `.map`, `.d.ts`, `.vite` cache, and unused native/WASM artifacts (ephemeral deploy stage only) |

## Deployment & Build Size Notes

- `scripts/build-server.mjs` bundles pure-JS server dependencies (including `firebase-admin/auth`, `express`, `drizzle-orm`, `exceljs`, `pdf-lib`, `@google/genai`, `compression`, `dotenv`, and `jsqr`) directly into `server.js` (~4.9 MB minified).
- Only 4 runtime packages remain in `dependencies`: `@napi-rs/canvas`, `pdfjs-dist`, `pg`, and `tesseract.js`.
- English Tesseract OCR traineddata (`4.0.0_best_int`) loads at runtime from jsDelivr CDN with local fallback and `/tmp/tamima-tesseract` caching.
- `.dockerignore` and `.gcloudignore` exclude `node_modules/`, `tests/`, `*.md`, and generated build artifacts so clean cloud builds reinstall cleanly.
- To produce the smallest production runtime (~74 MB total) inside an ephemeral deploy stage after building:
  ```bash
  bun install --production --frozen-lockfile
  node scripts/prune-prod-modules.mjs --apply --server-only
  ```
  > Do **not** run `--apply --server-only` in an active development workspace where Vite, TypeScript, and tests are needed.

## Running Tests

Targeted unit and integration suites live under `tests/`:

```bash
node --import tsx --test tests/erp-navigation.test.ts tests/phase2-nav-rbac-alignment.test.ts tests/design-system-shell.test.ts tests/management-reports.test.ts tests/approvals-ocr.test.ts
```

## Project Structure

```text
├── server.ts                  # Express entrypoint & Vite dev middleware
├── scripts/
│   ├── build-server.mjs       # esbuild production server bundler
│   └── prune-prod-modules.mjs # Deployment size auditor & optional stage pruner
├── src/
│   ├── App.tsx                # SPA shell & routing
│   ├── index.css              # Tailwind CSS v4 tokens & layout styles
│   ├── components/            # ERP workspace, hubs, forms, modals & scanners
│   ├── db/                    # Drizzle schema, config & PostgreSQL helpers
│   ├── lib/                   # Navigation, calc, OCR/QR, PDF/Excel & auth helpers
│   ├── middleware/            # Express auth & RBAC middleware
│   └── server/                # API routers & domain services
├── public/                    # Static icons, PWA assets & WebP sample asset
├── migrations/                # SQL migrations
└── tests/                     # Automated Node test suites
```
