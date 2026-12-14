# Bote-Bayad Admin Dashboard — Technical Documentation Reference

> **Purpose.** A factual source map for writing the full technical documentation, plus a **designed** MariaDB/XAMPP data layer derived from the entities that actually exist in this codebase. Every "current" statement below is traceable to a file in the repository or to a command executed in it; every proposed element is labelled **Design (TBD)**. Nothing is presented as implemented unless the code says so.
>
> **Verification date:** 07 December 2026. **Repository:** `C:\Users\Charo\Desktop\Bote-Bayad` (git: `907dad5 first commit`, `bffece7 second update`).
>
> **Commands actually executed:** `npm test` → 9 test files / 45 tests passed (Vitest 5.1.2); `npm run typecheck` → clean; `npm run build` → succeeded, 2,547 modules, JS 997.03 kB (281.16 kB gzip), CSS 33.64 kB (7.74 kB gzip), 14.15 s, with Vite's >500 kB chunk warning.
>
> **How the Table of Contents was adapted.** The supplied outline was kept as the base but renumbered without gaps and trimmed to the actual software: Electron desktop, Apache Cordova/Android and the separate "React test app" sections were **removed** because no such code exists (evidence in the prior audit: no dependencies, configs, scripts or source matches). They are replaced by MariaDB/XAMPP Shell setup, SQL schema/data design, and the actual modules, handlers and tests. "4.x" is now Usage Guide, "5.x" API Documentation, "6.x" Database Schema and Data Design, and so on.
>
> **Two data worlds — read this before §6.** Today the dashboard reads an **in-browser mock store** (`localStorage` key `bb.mock.db.v1`) fed by `src/lib/sim/`; there is no live database connection. The repository also contains **Supabase PostgreSQL** migrations (`supabase/migrations/0001_…0009`) and an ingest Edge Function as the *designed* backend; neither has been deployed. **MariaDB via XAMPP Shell is not used anywhere in this repo** (zero matches for `mariadb`, `mysql`, `xampp`, or any ORM). Section 6 therefore contains a **proposed MariaDB schema and SQL scripts** translated from the existing mock types and PostgreSQL DDL — a design deliverable, not an existing implementation.

---

## 1. System Overview

Bote-Bayad is a thesis prototype (PUP Parañaque, BSCpE): an IoT reverse vending machine that exchanges one validated empty PET bottle for a fixed volume of refill water, with remote bin/jug monitoring and SMS alerts. This repository contains the **software dashboard only**: a React SPA, its mock data engine, a designed Supabase backend, an HTTPS device-ingest handler and a device simulator. Hardware, firmware, the detection model, depositor accounts/personal data and survey mechanics are out of scope (`AGENTS.md` §1; `DASHBOARD_SPEC.md` §1; `README.md` intro).

`package.json`: `"name": "bote-bayad-dashboard"`, `"version": "0.1.0"`, `"type": "module"`, `"private": true`. Browser title: **Bote-Bayad Admin** (`index.html`). Documented status: phases 0–8 done / done (mock) / done (not deployed); Devices and Lab Testing pages were removed but their tables, columns, mock data and backend objects remain (`README.md` §9; `docs/ASSUMPTIONS.md` §62).

### 1.1 Architecture

**Runtime modes** (`src/lib/env.ts`): `mock` (default without valid Supabase config; browser-local credentials + `localStorage` store, no network) and `supabase` (client configured, but `AuthProvider.signIn` returns a "later phase" error and no page calls Supabase). Explicit `VITE_DATA_MODE` wins; otherwise Supabase is chosen only if URL and anon key pass Zod validation.

**Entry and providers** (`src/main.tsx`, `src/app/providers.tsx`): `StrictMode` → `Providers` → `RouterProvider`. Provider order: `QueryClientProvider` (staleTime 30 s, gcTime 5 min, retry 1, no refetch-on-focus, refetch-on-reconnect; mutations retry 0) → `ToastProvider` → `AuthProvider` → `SimulatorProvider`.

**Routes** (`src/app/router.tsx`, exact):

| Path | Guard / placement | Component |
|---|---|---|
| `/login`, `/forgot-password`, `/reset-password` | `RedirectIfSignedIn` | `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage` |
| `/` (layout) | `RequireAuth` → `AppShell` | `AppShell` + `<Outlet/>` |
| `/` (index), `/transactions`, `/alerts`, `/analytics`, `/health`, `/maintenance`, `/export`, `/settings`, `/help`, `/account`, `/_simulator` | children of the guarded layout | corresponding feature pages |
| `*` | none | `NotFoundPage` |

No `/lab-testing` or `/devices` route. Sidebar groups (`src/app/nav.ts`): Main (Overview), Management (Transactions, Alerts, Maintenance), Insights (Analytics, System Health, Export), footer System (Settings, Help).

**Current data flow:** `src/lib/sim/machine.ts` events → `src/features/simulator/SimulatorProvider.tsx` → `mockIngest()` in `src/lib/mock/ingest.ts` → `src/lib/mock/store.ts` snapshot → `useSyncExternalStore` (`useMockDb.ts`) → pages via `src/lib/mock/*Queries.ts`; `useNow(5_000)` re-renders the Overview. No `fetch`, `useQuery`, Supabase `.from/.rpc/.channel` call exists in `src/`.

**Designed data flow (not deployed):** device gateway → `POST {SUPABASE_URL}/functions/v1/ingest` → `ingest_events()` RPC → 14 RLS tables → SPA. Supabase Realtime publication covers `devices`, `device_state`, `alerts`, `transactions`, but there is no client subscription and no 10 s polling fallback (`docs/ASSUMPTIONS.md` §2, §33).

### 1.2 Technologies Used and Dependencies

#### 1.2.1 Frontend Framework

`package.json` dependencies (exact ranges): `react` / `react-dom` `^18.3.1`; `react-router-dom` `^6.30.1`; `@tanstack/react-query` `^5.85.0` (configured, unused by pages); `@supabase/supabase-js` `^2.57.0` (client factory, unused by pages); `recharts` `^2.15.4`; `zod` `^3.25.76`; `date-fns` `^4.1.0` and `date-fns-tz` `^3.2.0`; `lucide-react` `^0.540.0`; `clsx` `^2.1.1`; `@fontsource-variable/inter` `^5.2.5`. No UI component library — primitives are hand-built in `src/components/ui/`. Light mode only.

#### 1.2.2 Build and Tooling

| Tool | Config / version |
|---|---|
| Vite `^7.1.3` + `@vitejs/plugin-react` `^5.0.0` | `vite.config.ts`: `@` → `./src` alias, dev port **5173** |
| TypeScript `~5.9.2` | `tsconfig.app.json`: ES2022, bundler resolution, `strict`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`, `noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`, `verbatimModuleSyntax`, `paths @/* → ./src/*`; `tsconfig.node.json` covers config files with `types: ["node"]` |
| Tailwind `^3.4.17`, PostCSS `^8.5.6`, Autoprefixer `^10.4.21` | `tailwind.config.ts` maps CSS variables to utilities; `postcss.config.js` registers both plugins |
| Vitest `^5.1.2` | `vitest.config.ts`: `environment: 'node'`, `include: ['src/**/*.test.ts']`, `@` alias |
| `tsx` `^4.20.5` | Runs `tools/simulator/index.ts` directly |
| Types | `@types/node ^26.6.6`, `@types/react ^18.3.23`, `@types/react-dom ^18.3.7` |

**npm scripts** (exact): `dev: vite`, `build: tsc -b && vite build`, `preview: vite preview`, `typecheck: tsc -b`, `test: vitest run`, `test:watch: vitest`, `sim: tsx tools/simulator/index.ts`. No ESLint, Prettier, CI, or generated database types. `README.md` §7 mentions `src/lib/hash.ts`, which does not exist (hashing lives in `authStore.ts`).

#### 1.2.3 Backend & Storage

| Layer | Current / designed state |
|---|---|
| In-browser store | `localStorage` `bb.mock.db.v1`; camelCase entities in `src/lib/mock/types.ts`; seeded by `emptyDb()` in `src/lib/mock/store.ts` |
| Supabase PostgreSQL (designed) | 14 tables, 11 reporting functions, admin/activity RPCs, `ingest_events()`, `mark_offline_devices()`, 2 triggers, RLS on all tables; migrations `0001`–`0009`; **never applied** |
| Supabase Edge Functions (designed) | `ingest` (device token auth, `verify_jwt = false`) and `rotate-device-token` (retained, no UI); **never deployed** |
| Supabase Auth / Realtime | Configured in client; sign-in not implemented; publication only, no subscriber |
| Scheduled job | `pg_cron` job `mark-offline-devices` every minute (designed) |
| MariaDB / XAMPP Shell (new design) | No implementation; proposed schema, DDL/DML and reports in §6 |
| Supabase Storage | Not used — no bucket, no upload; CSV is a browser Blob download |

#### 1.2.4 Data Processing & File Formats

- Ingest envelope: JSON `{device_code, sent_at?, events[]}`; each event `{event_uid, type, occurred_at, txn_id?, data{}}`; one of 12 types; stored as `jsonb`/JSON.
- Timestamps: stored UTC (`timestamptz` in the designed SQL), displayed `Asia/Manila`; week starts Monday (`src/lib/time.ts`, `docs/ASSUMPTIONS.md` §20).
- Aggregation: SQL functions in the design; TypeScript equivalents in `src/lib/mock/analyticsQueries.ts`, `healthQueries.ts`, `transactionQueries.ts`, `alertQueries.ts`, `maintenanceQueries.ts`.
- CSV (`src/lib/csv.ts`): `toCsv`, `toCsvFile`, `escapeCsvField`, `sanitizeCsvText`, `csvFilename`, `downloadCsv`; UTF-8 BOM, CRLF, quoting, injection guard regex `/^[=+\-@\t\r]/` on text (numbers stay numeric), ISO-UTC + Asia/Manila columns, filename `bote-bayad_<dataset>_<from>_<to>_<yyyyMMdd-HHmm>.csv`.
- Mock retention caps (`RETENTION`): 1,500 events, 6,000 heartbeats, 800 level readings, 3,000 transactions, 500 alerts, 200 ingest errors, 500 audit rows; 7 days seeded.
- Simulator constants (`src/lib/sim/machine.ts`): `MOCK_CONFIG` = 150 mL / 15 s / 10 s / 20 s / 20 % / 90 %; bin capacity 45 bottles; jug 3,000 mL; heartbeat 30 s; backfill heartbeat 60 s.

#### 1.2.5 Styles and UI

`DESIGN_SYSTEM.md` (v1, Desktop) governs look and layout: light mode only, 1280–1920 px target, 1024 px minimum with a "Wider screen needed" overlay below it; frosted cards, 20 px radius, cool-tinted shadows, Inter self-hosted, tabular numbers, status as icon + text, `role="meter"` gauges, keyboard focus and reduced-motion handling. Tokens live in `src/styles/tokens.css` and are mapped in `tailwind.config.ts` (e.g. `bg-surface`, `text-muted`, `rounded-card`, `shadow-card`, `--chart-*` via `src/lib/chart.ts`).

#### 1.2.6 Utility & Helpers

| File | Responsibility |
|---|---|
| `src/lib/env.ts` | Zod validation of `VITE_*`, `dataMode`, `mockAdmin`, `env`, `APP_NAME` |
| `src/lib/supabase.ts` | `getSupabase()` lazy singleton (PKCE, persisted session) — unused |
| `src/lib/time.ts` | `formatDateTime`, `formatClockLine`, `formatRelative`, `startOfLocalDay/Week` (Monday), `endOfLocalDay`, `toIsoUtc`, `formatLocalForExport`, `formatDuration` |
| `src/lib/format.ts` | `en-PH` number/percent/volume formatters and `LABELS` / `labelFor` |
| `src/lib/range.ts`, `math.ts`, `chart.ts` | Date presets (Today/7d/30d/24h/custom), percentiles/binning, chart colours |
| `src/lib/queryKeys.ts` | TanStack Query key factory — unused |
| `src/lib/useNow.ts` | `useNow(intervalMs)` refresh hook |
| `src/lib/mock/*` | `types`, `store`, `useMockDb`, `ingest`, `actions`, `offline`, `queries`, `transactionQueries`, `alertQueries`, `analyticsQueries`, `healthQueries`, `maintenanceQueries`, `exportQueries` |
| `src/lib/sim/*` | `machine.ts`, `random.ts` (seeded RNG) |
| `src/features/auth/authStore.ts` | Session/credential keys, FNV-1a mock hash, 30-minute inactivity |

---

## 2. Installation Guide

### 2.1 System Requirements

| Requirement | Value |
|---|---|
| Node.js | 20.19+ or 22.12+ (tested on 24.22.2 / 26.13.0) |
| npm | 10+ |
| Windows PowerShell | If scripts are blocked: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| Browser | Current Chrome / Edge / Firefox; viewport ≥1024 px (desktop-first v1) |
| Supabase CLI | Only for the designed Edge Function deployment; version not pinned |
| MariaDB / XAMPP | **Design only** — XAMPP/MariaDB version is TBD; scripts in §6 assume MariaDB 10.4+ (CTEs, window functions, generated columns, CHECK) |

### 2.2 Installation Steps

Mock mode (`README.md` §2):

```powershell
copy .env.example .env.local
npm install
npm run dev                     # http://localhost:5173
```

Sign in with the demo credentials from `.env.local` (`admin@gmail.com` / `1234` in the example). Open `/_simulator` to generate data. Supabase setup (when leaving mock mode): run migrations `0001`–`0009` in order, disable signups, create the first admin via SQL, generate a device token hash, then `supabase functions deploy ingest --no-verify-jwt` and `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...` (`README.md` §6). **Verified blocker:** `supabase/migrations/0002_rls.sql` lines 99–101 open a comment with `*` instead of `/*`, so that migration does not parse as written.

### 2.3 MariaDB / XAMPP Shell Setup (Design — TBD)

No MariaDB code exists in the repo. To trial the proposed schema: start Apache + MySQL from the XAMPP control panel, open the XAMPP Shell (or `mysql -u root -p`), then run the DDL in §6.4.1. Credentials, socket/port and the `secure_file_priv` path are environment-specific and marked **TBD**. This is a design exercise; the SPA has no MariaDB driver or backend handler.

---

## 3. Configuration Guide

### 3.1 Configuration Parameters

#### 3.1.1 Application Build

`vite.config.ts`: React plugin, `@` alias, port 5173. `tsconfig.json`: references app + node projects. `vitest.config.ts`: node environment, `src/**/*.test.ts`. `tailwind.config.ts`: content globs `./index.html`, `./src/**/*.{ts,tsx}`, token-driven theme, `plugins: []`. `index.html`: `lang="en"`, `noindex, nofollow`, `#root`, module script `/src/main.tsx`. SPA fallbacks: `vercel.json` (`/(.*)` → `/index.html`), `netlify.toml` (`/* /index.html 200`, publish `dist`), `public/_redirects`.

#### 3.1.2 Environment Variables

Browser (public, `src/lib/env.ts`, `.env.example`): `VITE_DATA_MODE` (`mock` default), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_TIMEZONE` (`Asia/Manila`), `VITE_INACTIVITY_TIMEOUT_MIN` (`30`; Zod 1–1440; **only used for the login notice** — the real timer is hard-coded at 30 min in `authStore.ts`), `VITE_MOCK_ADMIN_EMAIL` (`admin@gmail.com`), `VITE_MOCK_ADMIN_PASSWORD` (`1234`), `VITE_MOCK_ADMIN_NAME` (`AC Sabangan` in `.env.example`; README example shows `Administrator`). Edge secrets (never `VITE_*`): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. CLI simulator fallbacks: `SUPABASE_URL`, `DEVICE_TOKEN`, `DEVICE_CODE`, `SIM_SEED`. `.gitignore` excludes `.env*` except `.env.example`.

#### 3.1.3 Runtime Parameters

| Parameter | Value / source |
|---|---|
| `app_settings.offline_after_s` | `90` (JSON scalar), seeded in `0005_seed.sql` and `emptyDb()` |
| `app_settings.heartbeat_s` | `30`; settings RPC requires `offline_after_s ≥ 2 × heartbeat_s` |
| Machine-reported config | `credit_ml 150`, `idle_choose_s 15`, `idle_prompt_s 10`, `container_wait_s 20`, `jug_low_pct 20`, `bin_full_pct 90` — read-only in UI |
| Inactivity | 30 min; activity throttled/checked every 15 s |
| Simulator | seed `20261110`, auto-backfill 7 days, live tick 1 s, offline check 5 s, batches of 100 |
| CLI defaults | `--days 14`, `--minutes 10`, `--speed 1`, device `BB-001` |

### 3.2 Environment Setup

#### 3.2.1 Node.js & Dependencies

`npm install` from `package-lock.json` (lockfile v3). `docs/ASSUMPTIONS.md` §18 records a portable Node 24.22.2 LTS used on the development machine; `@types/node` was added for the `node:url` alias.

#### 3.2.2 Running the Application (Development)

`npm run dev`; `/_simulator` controls Start/Stop live feed, Generate 1/7/14 days, Outage (10 min), Chaos batch and Reset data. Modes (`README.md` §5): `live` (heartbeat 30 s, bottle 7–14 s, ~70 % accepted), `backfill` (peaks 10–11 h and 12–13 h Manila, batches of 100), `outage` (queue + flush), `chaos` (bad token, duplicates, shuffle, clamping, future date). CLI: `npm run sim -- <mode> --url <url> --token <token>`, 5 retries with exponential backoff + jitter, `Retry-After` support, `accepted/duplicates/rejected` totals. The spec's `lab` mode with `--auto-label` is not implemented in the CLI (only four modes are accepted).

#### 3.2.3 Production Build

`npm run build` → static `dist/` (hashed JS/CSS, Inter font files, `_redirects`); `npm run preview` serves it. Verified: 2,547 modules, JS 997.03 kB / 281.16 kB gzip, CSS 33.64 kB / 7.74 kB gzip, 14.15 s, one chunk-size warning.

#### 3.2.4 MariaDB / XAMPP Shell (Design — TBD)

After starting XAMPP MySQL, open the shell and run, in order: `CREATE DATABASE ...; USE ...;` then the `CREATE TABLE` statements from §6.4.1, then the sample `INSERT` statements from §6.4.2. Exact XAMPP version, root password and file paths are **TBD**. No application code currently connects to this database.

---

## 4. Usage Guide

### 4.1 User Interface Overview

| Route | What it shows |
|---|---|
| `/login`, `/forgot-password`, `/reset-password` | Zod-validated email/password; generic error; show/hide password; browser-issued recovery token (mock) |
| `/` | Machine status card, jug/bin gauges (bin "Estimated", offline "Last known"), 4 KPI cards, hourly activity chart, open alerts with inline acknowledge, recent 10 transactions, offline banner |
| `/transactions` | 13-column paginated table, URL-persisted filters, event timeline drawer, "Incomplete" (>10 min `in_progress`) and "Clock skew" (>5 min ahead) flags, filtered CSV |
| `/alerts` | Counters (Open, Acknowledged, SMS sent rate, SMS failed), Open/All tabs, filters, SMS N/A for offline alerts, acknowledge with note, CSV |
| `/analytics` | 4 stat cards + 8 chart cards (trend, rejection, temperature, peak hours, water, latency trend, latency histogram, confidence) with table toggles |
| `/health` | Machine uptime / connectivity, outages, heartbeat timeline, network latency & ingest delay, signal, sensor errors, ingest issues, SMS reliability |
| `/maintenance` | Event timeline + 5 summary cards; note is the only editable field |
| `/export` | 6 dataset cards (`transactions`, `alerts`, `level_readings`, `heartbeats`, `maintenance_events`, `daily_summary`), 1,000-row chunks, progress/cancel |
| `/account` | Avatar with circular crop (PNG/JPG/WebP ≤512 KB), name, Administrator badge, activity/sessions, change password, sign out other sessions |
| `/settings`, `/help` | Components return `null`; shell still renders title and clock (routed placeholders) |
| `/_simulator`, `*` | Simulator controls; 404 page |

Shell: 248 px sidebar (72 px rail below 1280 px), 72 px sticky top bar with title, live clock and Simulator link, account chip at bottom. Device selector, phase filter and Live/Reconnecting/Polling badge from the spec are deliberately omitted (`docs/ASSUMPTIONS.md` §2, §30).

### 4.2 Core Functionality

#### 4.2.1 Core Functions (Business Logic)

| Area | Implemented rules (source) |
|---|---|
| Ingest idempotency | `events` unique `(device_id, event_uid)`; replay is a no-op (`mock/ingest.ts`, `0006_ingest_events.sql`) |
| Ordering / backfill | `updated_at` / `levels_updated_at` guards; `started_at = least(...)`; terminal states win; `last_seen_at` only moves forward |
| Validation | 12 event types; `txn_id` required for 5 transaction types; reject missing/mismatched `reject_reason`, negative latency; clamp 0–100 with `wasClamped`; >5 min future clamped with warning |
| Alerts | Partial unique `alerts_one_open` (device, type, sensor); auto-resolve on maintenance / level recovery / heartbeat / `code='ok'`; acknowledge separate and audited; late `sms_result` replayed |
| Offline detection | Client `isOnline()` vs 90 s, re-evaluated every 5 s; designed cron alert `srv-offline-<epoch>`, `critical`, SMS `not_applicable` |
| Metrics | Today = 00:00 Manila; week = Monday 00:00; rejection rate = rejected/(accepted+rejected); water = sum `dispensed_ml` of completed; uptime from heartbeat gaps (`occurred_at` machine, `received_at` connectivity); missing denominators → `—` |
| CSV | BOM, CRLF, injection guard on text, dual timestamps, filename pattern, `export` audit row |
| Audit | `alert_ack`, `txn_label`, `maintenance_note`, `export`, `token_rotate`, `settings_update`, `device_update`, `profile_update` |
| Auth session | Per-tab `localStorage` key `bb.auth.session.v1.<tabId>`, sessions list max 10, 30-min inactivity, cross-tab `storage` events, FNV-1a hash, 30-min recovery token |

**Handlers worth naming:** `AuthProvider.signIn/signOut/changePassword/saveAvatar/saveProfileName/signOutOtherSessions`; `RequireAuth`; `Deno.serve(...)` in `supabase/functions/ingest/index.ts`; `public.ingest_events`, `public.mark_offline_devices`, `public.acknowledge_alert`, `public.label_transaction`, `public.add_maintenance_note`, `public.log_export`, `public.update_app_settings`, `public.update_device`, `public.record_login`, `public.record_password_change`, `public.update_profile_name`; mock actions `acknowledgeAlert`, `recordExport`, `addMaintenanceNote`.

#### 4.2.2 React Component Summary

| Location | Components / hooks |
|---|---|
| `src/app/` | `router`, `providers`, `AppShell`, `nav`, `ErrorBoundary` ("Try again"), `NotFoundPage` |
| `src/components/ui/` | `Badge`, `Button`, `Card`, `ChartCard`, `Drawer`, `EmptyState`, `Gauge`, `Input`, `KpiCard`, `MiniTable`, `Modal`, `Pagination`, `ProgressBar`, `RangeFilter`, `Segmented`, `Select`, `Skeleton`, `StaleNotice`, `StatCard`, `TableSkeleton`, `Textarea`, `ToastProvider` |
| `src/components/` | `Logo`, `BrandMark` |
| `src/features/auth/` | `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `AccountPage`, `AccountMenu`, `AvatarCropDialog`, `AuthProvider`, `RequireAuth`, `authStore`, `avatarCrop`, `passwordPolicy`, `initials` |
| `src/features/overview/` | `OverviewPage`, `MachineStatusCard`, `OpenAlertsCard`, `RecentTransactionsCard`, `ActivityChart` |
| `src/features/transactions/` | `TransactionsPage`, `TransactionBadges`, `TransactionDrawer`, `api.ts` (`useTransactionRows`) |
| `src/features/alerts/` | `AlertsPage`, `AcknowledgeDialog`, `alertMeta`, `api.ts` (`useAlertRows`, `useAlertCounters`) |
| `src/features/analytics/` | `AnalyticsPage`, `charts.tsx` (8 chart cards), `api.ts` (`useAnalytics`) |
| `src/features/health/` | `SystemHealthPage`, `HealthCards`, `api.ts` (`useHealth`) |
| `src/features/maintenance/` | `MaintenancePage`, `MaintenanceNoteDialog` |
| `src/features/export/` | `ExportPage`, `ExportCard` (`CHUNK_SIZE = 1_000`) |
| `src/features/simulator/` | `SimulatorPage`, `SimulatorProvider` |
| `src/lib/` hooks | `useMockDb`, `useMockDbSelector`, `useNow` |

All feature `api.ts` files use `useMemo` over mock query functions, not TanStack Query; `queryKeys.ts` is unused.

### 4.3 Troubleshooting

#### 4.3.1 Mock-mode and development issues

| Symptom | Documented fix (`README.md` §11) |
|---|---|
| "Incorrect email or password" | Check `.env.local`; restart `npm run dev` after editing env |
| Overview empty | Open `/_simulator` and start the live feed |
| "Wider screen needed" | Desktop-only v1 (≥1024 px), by design |
| Machine never goes offline in mock | Stop the live feed; threshold 90 s without heartbeat |
| Offline alert never appears (Supabase) | Check `pg_cron` and `cron.job` for `mark-offline-devices` |
| Profile photo rejected | PNG/JPG/WebP ≤512 KB |
| Signed out from another session | Another tab used "Sign out other sessions" |

#### 4.3.2 Build / installation indicators

`npm` on Windows: "running scripts is disabled on this system" → run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Historical blockers from `SYSTEM_OVERVIEW.md` §10 (dated snapshot): `0002_rls.sql` parse error; `VITE_DATA_MODE=supabase` dead-ends at login; no page reads Supabase; Edge Function never deployed; inactivity env var ignored.

#### 4.3.3 React component organization

No repository-specific duplicate-class guidance exists. Actual conventions: small Tailwind primitives in `src/components/ui/`, pages in `src/features/<feature>/`, shared logic in `src/lib/`; no component library; token-only colours; source files intentionally comment-free (`docs/ASSUMPTIONS.md` §31). No lint rule or duplicate detector is configured.

---

## 5. API Documentation

### 5.1 Endpoints and handlers

| Endpoint / handler | Type | Status |
|---|---|---|
| `POST {SUPABASE_URL}/functions/v1/ingest` | Deno Edge Function (`Deno.serve`), `verify_jwt = false` | Code complete, not deployed |
| `POST {SUPABASE_URL}/functions/v1/rotate-device-token` | Edge Function, JWT + admin check | Retained backend, no UI |
| Supabase PostgREST / RPC via `getSupabase()` | Managed HTTP API | Client exists, no page uses it |
| `public.ingest_events(p_device, p_events)` | PostgreSQL RPC, service-role only | In `0006_ingest_events.sql` |
| `public.mark_offline_devices()` | PostgreSQL RPC via `pg_cron` | In `0004_cron.sql` |
| Reporting RPCs (`dashboard_kpis`, `daily_summary`, `hourly_distribution`, `rejection_reasons`, `temperature_counts`, `latency_series`, `latency_overall`, `device_uptime`, `outages`, `ingest_delay_stats`, `lab_metrics`) | PostgreSQL functions | In `0003_functions.sql` |
| Admin RPCs (0002, 0007, 0008, 0009) | PostgreSQL `security definer` | In SQL, not called by UI |
| Browser routes (`/login`, `/`, … , `/_simulator`, `*`) | SPA client routes | Working in mock mode |
| MariaDB/XAMPP handler | **Design (TBD)** — no connector, server or HTTP handler exists | — |

### 5.2 Request and Response Formats

Ingest request (`DATABASE_AND_API.md` §7; `ingest/index.ts`):

```json
{
  "device_code": "BB-001",
  "sent_at": "2026-11-10T07:40:00Z",
  "events": [{
    "event_uid": "BB-001-000123",
    "type": "bottle_validation",
    "occurred_at": "2026-11-10T07:39:41.250Z",
    "txn_id": "BB-001-T000045",
    "data": { "result": "accepted", "weight_g": 22.4, "detection_class": "pet_bottle",
              "detection_confidence": 0.93, "validation_latency_ms": 840, "credit_ml": 150 }
  }]
}
```

Zod limits: `device_code` 1–64; `events` 1–100; `event_uid` 1–128; ISO `occurred_at` with offset; optional `txn_id` 1–128; `data` object default `{}`; ≤256 KB body; `Authorization: Bearer bb_dev_<token>`.

| Status | Body |
|---|---|
| 200 | `{"accepted":["BB-001-000123"],"duplicates":[],"rejected":[{"event_uid":"BB-001-000124","error":"level out of range"}]}` |
| 401 | `{"error":"unauthorized"}` |
| 405 / 413 / 422 / 500 | `method not allowed` / `payload too large` / `invalid envelope` (with Zod `issues`) or `body is not valid JSON` / `server misconfigured`, `server error`, `ingest failed` |

Responses set `content-type: application/json`, `cache-control: no-store`. The Edge Function pins `@supabase/supabase-js@2.45.4` and `zod@3.23.8` via esm.sh; the SPA uses `^2.57.0` / `^3.25.76` (`SYSTEM_OVERVIEW.md` §11 R19). Rotate-token: POST with user JWT + `{device_id}` → `{token, rotated_at, device_code}` once; 400/401/403/404/500 error paths; CORS `OPTIONS` supported.

### 5.3 Authentication and Authorization

Device auth: token must start `bb_dev_`; SHA-256 compared to `device_credentials.token_hash` in constant time; device looked up by `device_code` and `is_active`; service role used only for the RPC; no token/payload logged. Admin (designed): Supabase Auth email/password, signup disabled, `profiles.role='admin' && is_active`, `is_admin()` in every RLS policy and RPC; client `RequireAuth` redirects/gates. Production sign-in is **not implemented**. Implemented mock auth: FNV-1a over `bb-mock::<password>`, per-tab session JSON, inactivity, cross-tab `storage` events, 8-char policy on new passwords — demo only. `device_credentials` has RLS with no policies and `revoke all` from anon/authenticated, so neither anon nor an admin can read it.

---

## 6. Database Schema and Data Design

> **Status label for this entire section:** **Design (TBD)** for MariaDB/XAMPP. It is translated from `src/lib/mock/types.ts`, `src/lib/mock/store.ts`, `DATABASE_AND_API.md` §1 and `supabase/migrations/0001_…0009.sql`. The running application does **not** use MariaDB; no connector, driver or schema file exists. All values shown in §6.5 are illustrative mock/simulator-derived records, not captured production data.

### 6.1 Entity-Relationship Diagram

Crow's Foot notation: `||` = exactly one, `o|` = zero or one, `o{` = zero or many; left/right symbols describe cardinality at each end.

```
admin_users   ||--o{  admin_sessions      : "has active sessions"
admin_users   ||--o{  transactions        : "labelled_by"
admin_users   ||--o{  alerts              : "acknowledged_by"
admin_users   ||--o{  lab_alert_trials    : "created_by"
admin_users   ||--o{  audit_log           : "actor"

devices       ||--o|  device_credentials  : "has one hashed token"
devices       ||--o|  device_state        : "has one current state"
devices       ||--o{  events              : "emits"
devices       ||--o{  heartbeats          : "emits"
devices       ||--o{  level_readings      : "emits"
devices       ||--o{  transactions        : "produces"
devices       ||--o{  alerts              : "raises"
devices       ||--o{  maintenance_events  : "records"
devices       ||--o{  lab_alert_trials    : "trialled on"
devices       ||--o{  ingest_errors       : "logs (SET NULL on delete)"

transactions  ||--o{  events              : "logical only: (device_id, txn_id), no FK"
alerts        ||--o{  events              : "logical only: (device_id, alert_uid ↔ event_uid), no FK"
```

Design notes: `admin_users` and `admin_sessions` are **added** because MariaDB has no Supabase Auth (`auth.users`, `auth.sessions`); they map the mock credential/session store (`bb.auth.credentials.v1`, `bb.auth.sessions.v1`) and the `profiles` table. Deleting a device cascades to all its rows except `ingest_errors`, which keeps the row with `device_id = NULL`. No view is defined; reporting is done with SELECT queries (§6.7).

### 6.2 Logical Table Definitions

| Entity | Logical attributes (from mock types / SQL DDL) | Keys |
|---|---|---|
| Admin user | id, email, full name, password hash, role, active flag, avatar data URL, last login, password changed, created | PK id; UQ email |
| Admin session | id, user, device label, created, last active | PK id; FK user |
| App setting | key, JSON value, updated | PK key |
| Device | id, code, name, location, phase, firmware, last seen, active, created | PK id; UQ code |
| Device credential | device, token hash, created, rotated | PK/FK device |
| Device state | device, machine state, lockout, bin/jug level & status, counts, weights, signals, queue, uptime, reported config, levels updated, updated | PK/FK device |
| Event (raw log) | id, device, event uid, type, txn id, occurred, received, payload | PK id; UQ (device, uid) |
| Heartbeat | id, device, occurred, received, uptime, Wi-Fi/GSM, queue, network latency | PK id; UQ (device, occurred) |
| Level reading | id, device, occurred, bin/jug levels, counts, weights, clamped flag | PK id; UQ (device, occurred) |
| Transaction | id, device, txn id, phase, started, validation result, reject reason, detection class/confidence, weight, latency, credit, temperature, dispensed, duration, final status, completed, ground truth (expected/measured/note/label by/at) | PK id; UQ (device, txn id) |
| Alert | id, device, alert uid, type, severity, message, details, occurred, SMS status/time, ack by/at/note, resolved at/by, derived open key | PK id; UQ (device, uid); UQ open key |
| Maintenance event | id, device, event uid, kind, occurred, level before/after, bottles before, note | PK id; UQ (device, uid) |
| Lab alert trial | id, device, trial time, expected alert, alert/SMS received, note, created by | PK id |
| Ingest error | id, device (nullable), received, event uid, error, raw | PK id |
| Audit log | id, at, actor, action, target, meta | PK id |

### 6.3 Physical Table Definitions (MariaDB)

Assumptions: `utf8mb4` / `utf8mb4_unicode_ci`, InnoDB, UTC `DATETIME(3)` columns, `JSON` for JSONB-like fields, `BOOLEAN` (`TINYINT(1)`), `ENUM` for fixed vocabularies (the source used `text + CHECK`), `CHAR(36)` for UUID-like ids (the mock device id `mock-device-0001` also fits), `AUTO_INCREMENT` for identity columns. MariaDB 10.4+ assumed; exact XAMPP version **TBD**. The `alerts_one_open` partial-unique index is reproduced with generated columns because MariaDB has no partial indexes.

| Table | Physical types and constraints |
|---|---|
| `admin_users` | `id CHAR(36) PK`, `email VARCHAR(255) UQ NOT NULL`, `full_name VARCHAR(140)`, `password_hash VARCHAR(255) NOT NULL`, `role ENUM('admin') DEFAULT 'admin'`, `is_active BOOLEAN DEFAULT TRUE`, `avatar_data_url LONGTEXT`, `last_login_at DATETIME(3)`, `password_changed_at DATETIME(3)`, `created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)` |
| `admin_sessions` | `id CHAR(36) PK`, `user_id CHAR(36) FK→admin_users ON DELETE CASCADE`, `device_label VARCHAR(255)`, `created_at`, `last_active_at DATETIME(3)`; indexes on user and last active |
| `app_settings` | ``key VARCHAR(64) PK`` (backticked — reserved word), `value JSON NOT NULL`, `updated_at DATETIME(3) ON UPDATE CURRENT_TIMESTAMP(3)` |
| `devices` | `id CHAR(36) PK`, `device_code VARCHAR(64) UQ`, `name VARCHAR(255) NOT NULL`, `location VARCHAR(255)`, `phase ENUM('lab','pilot') DEFAULT 'lab'`, `firmware_version VARCHAR(64)`, `last_seen_at DATETIME(3)`, `is_active BOOLEAN DEFAULT TRUE`, `created_at DATETIME(3)` |
| `device_credentials` | `device_id CHAR(36) PK/FK→devices CASCADE`, `token_hash CHAR(64) NOT NULL`, `created_at DATETIME(3)`, `rotated_at DATETIME(3)` |
| `device_state` | `device_id CHAR(36) PK/FK`, `machine_state ENUM(6 states)`, `lockout_active BOOLEAN DEFAULT FALSE`, `bin_level_pct/jug_level_pct DECIMAL(5,2) CHECK 0–100`, statuses `ENUM`, counts `INT`, weights `DECIMAL(10,1)`, signals `INT`, `uptime_s BIGINT`, `reported_config JSON`, `levels_updated_at DATETIME(3)`, `updated_at DATETIME(3)` |
| `events` | `id BIGINT AUTO_INCREMENT PK`, `device_id CHAR(36) FK`, `event_uid VARCHAR(128)`, `type ENUM(12 types)`, `txn_id VARCHAR(128)`, `occurred_at/received_at DATETIME(3)`, `payload JSON NOT NULL`, UQ (device, uid), index (device, occurred desc), partial index (device, txn) |
| `heartbeats` | `id BIGINT AI PK`, `device_id FK`, `occurred_at/received_at DATETIME(3)`, `uptime_s BIGINT`, signals/queue/latency `INT`, UQ (device, occurred) |
| `level_readings` | `id BIGINT AI PK`, `device_id FK`, `occurred_at DATETIME(3)`, levels `DECIMAL(5,2)`, weights `DECIMAL(10,1)`, `was_clamped BOOLEAN DEFAULT FALSE`, UQ (device, occurred) |
| `transactions` | `id CHAR(36) PK`, `device_id FK`, `txn_id VARCHAR(128)`, `phase ENUM`, `started_at DATETIME(3)`, `validation_result ENUM`, `reject_reason ENUM`, `detection_class VARCHAR(255)`, `detection_confidence DECIMAL(5,4) CHECK 0–1`, `weight_g DECIMAL(8,2)`, `validation_latency_ms INT CHECK ≥0`, `credit_ml INT`, `temperature ENUM`, `dispensed_ml DECIMAL(8,1)`, `dispense_duration_ms INT`, `final_status ENUM(7)`, `completed_at`, lab columns (`expected_outcome ENUM`, `measured_ml DECIMAL(8,1)`, `lab_note TEXT`, `labelled_by FK→admin_users SET NULL`, `labelled_at`), UQ (device, txn) |
| `alerts` | `id CHAR(36) PK`, `device_id FK`, `alert_uid VARCHAR(128)`, `type ENUM(5)`, `severity ENUM(3)`, `message TEXT`, `details JSON`, `occurred_at`, `sms_status ENUM(4) DEFAULT 'pending'`, `sms_sent_at`, `acknowledged_by FK→admin_users SET NULL`, `acknowledged_at`, `ack_note`, `resolved_at`, `resolved_by ENUM(4)`, `sensor_key`/`open_key` generated STORED, UQ (device, uid), UQ open_key |
| `maintenance_events` | `id BIGINT AI PK`, `device_id FK`, `event_uid`, `kind ENUM('bin_emptied','jug_replaced')`, `occurred_at`, levels `DECIMAL(5,2)`, `bottle_count_before INT`, `note TEXT`, UQ (device, uid) |
| `lab_alert_trials` | `id CHAR(36) PK`, `device_id FK`, `trial_at DATETIME(3)`, `expected_alert ENUM(5)`, `alert_received BOOLEAN`, `sms_received BOOLEAN`, `note TEXT`, `created_by FK→admin_users SET NULL` |
| `ingest_errors` | `id BIGINT AI PK`, `device_id CHAR(36) FK→devices SET NULL`, `received_at DATETIME(3)`, `event_uid VARCHAR(128)`, `error TEXT NOT NULL`, `raw JSON` |
| `audit_log` | `id BIGINT AI PK`, `at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)`, `actor CHAR(36) FK→admin_users SET NULL`, `action VARCHAR(64) NOT NULL` (no ENUM constraint, matching the source), `target VARCHAR(255)`, `meta JSON` |

### 6.4 SQL Statements for MariaDB / XAMPP Shell

#### 6.4.1 DDL — CREATE DATABASE, USE, CREATE TABLE

Run in the XAMPP Shell (`mysql -u root -p`) as one script. Order matters for foreign keys.

```sql
CREATE DATABASE IF NOT EXISTS bote_bayad
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE bote_bayad;

CREATE TABLE IF NOT EXISTS admin_users (
  id CHAR(36) NOT NULL,
  email VARCHAR(255) NOT NULL,
  full_name VARCHAR(140) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin') NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  avatar_data_url LONGTEXT NULL,
  last_login_at DATETIME(3) NULL,
  password_changed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_admin_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_sessions (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  device_label VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  last_active_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_admin_sessions_user (user_id),
  KEY idx_admin_sessions_last_active (last_active_at),
  CONSTRAINT fk_admin_sessions_user FOREIGN KEY (user_id)
    REFERENCES admin_users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  `key` VARCHAR(64) NOT NULL,
  value JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS devices (
  id CHAR(36) NOT NULL,
  device_code VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  location VARCHAR(255) NULL,
  phase ENUM('lab','pilot') NOT NULL DEFAULT 'lab',
  firmware_version VARCHAR(64) NULL,
  last_seen_at DATETIME(3) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_devices_code (device_code),
  KEY idx_devices_last_seen (last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS device_credentials (
  device_id CHAR(36) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  rotated_at DATETIME(3) NULL,
  PRIMARY KEY (device_id),
  CONSTRAINT fk_dc_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS device_state (
  device_id CHAR(36) NOT NULL,
  machine_state ENUM('idle','validating','awaiting_choice','dispensing','locked_low_jug','error') NULL,
  lockout_active BOOLEAN NOT NULL DEFAULT FALSE,
  bin_level_pct DECIMAL(5,2) NULL,
  jug_level_pct DECIMAL(5,2) NULL,
  bin_status ENUM('ok','full','unknown') NOT NULL DEFAULT 'unknown',
  jug_status ENUM('ok','low','empty','unknown') NOT NULL DEFAULT 'unknown',
  bin_bottle_count INT NULL,
  bin_weight_g DECIMAL(10,1) NULL,
  jug_weight_g DECIMAL(10,1) NULL,
  wifi_rssi_dbm INT NULL,
  gsm_rssi INT NULL,
  queue_depth INT NULL,
  uptime_s BIGINT NULL,
  reported_config JSON NULL,
  levels_updated_at DATETIME(3) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (device_id),
  CONSTRAINT chk_ds_bin CHECK (bin_level_pct BETWEEN 0 AND 100),
  CONSTRAINT chk_ds_jug CHECK (jug_level_pct BETWEEN 0 AND 100),
  CONSTRAINT fk_ds_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id BIGINT NOT NULL AUTO_INCREMENT,
  device_id CHAR(36) NOT NULL,
  event_uid VARCHAR(128) NOT NULL,
  type ENUM('boot','heartbeat','level_reading','bottle_validation','credit_cancelled',
            'temperature_selected','dispense_completed','dispense_error','alert',
            'sms_result','maintenance','sensor_error') NOT NULL,
  txn_id VARCHAR(128) NULL,
  occurred_at DATETIME(3) NOT NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  payload JSON NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_events_uid (device_id, event_uid),
  KEY idx_events_occurred (device_id, occurred_at DESC),
  KEY idx_events_txn (device_id, txn_id),
  CONSTRAINT fk_events_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS heartbeats (
  id BIGINT NOT NULL AUTO_INCREMENT,
  device_id CHAR(36) NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  uptime_s BIGINT NULL,
  wifi_rssi_dbm INT NULL,
  gsm_rssi INT NULL,
  queue_depth INT NULL,
  network_latency_ms INT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hb (device_id, occurred_at),
  CONSTRAINT fk_hb_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS level_readings (
  id BIGINT NOT NULL AUTO_INCREMENT,
  device_id CHAR(36) NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  bin_level_pct DECIMAL(5,2) NULL,
  jug_level_pct DECIMAL(5,2) NULL,
  bin_bottle_count INT NULL,
  bin_weight_g DECIMAL(10,1) NULL,
  jug_weight_g DECIMAL(10,1) NULL,
  was_clamped BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_level (device_id, occurred_at),
  KEY idx_level_occurred (device_id, occurred_at DESC),
  CONSTRAINT fk_level_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id CHAR(36) NOT NULL,
  device_id CHAR(36) NOT NULL,
  txn_id VARCHAR(128) NOT NULL,
  phase ENUM('lab','pilot') NOT NULL,
  started_at DATETIME(3) NOT NULL,
  validation_result ENUM('accepted','rejected') NULL,
  reject_reason ENUM('non_pet','liquid_inside','other') NULL,
  detection_class VARCHAR(255) NULL,
  detection_confidence DECIMAL(5,4) NULL,
  weight_g DECIMAL(8,2) NULL,
  validation_latency_ms INT NULL,
  credit_ml INT NULL,
  temperature ENUM('room','cold') NULL,
  dispensed_ml DECIMAL(8,1) NULL,
  dispense_duration_ms INT NULL,
  final_status ENUM('in_progress','rejected','completed','cancelled_user',
                    'cancelled_timeout','cancelled_other','dispense_error')
    NOT NULL DEFAULT 'in_progress',
  completed_at DATETIME(3) NULL,
  expected_outcome ENUM('accept','reject_non_pet','reject_liquid','reject_other') NULL,
  measured_ml DECIMAL(8,1) NULL,
  lab_note TEXT NULL,
  labelled_by CHAR(36) NULL,
  labelled_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_txn (device_id, txn_id),
  KEY idx_txn_started (device_id, started_at DESC),
  KEY idx_txn_status (device_id, final_status),
  KEY idx_txn_validation (device_id, validation_result, reject_reason),
  CONSTRAINT chk_txn_conf CHECK (detection_confidence BETWEEN 0 AND 1),
  CONSTRAINT chk_txn_latency CHECK (validation_latency_ms >= 0),
  CONSTRAINT fk_txn_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE,
  CONSTRAINT fk_txn_labeller FOREIGN KEY (labelled_by)
    REFERENCES admin_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS alerts (
  id CHAR(36) NOT NULL,
  device_id CHAR(36) NOT NULL,
  alert_uid VARCHAR(128) NOT NULL,
  type ENUM('jug_low','jug_empty','bin_full','device_offline','sensor_error') NOT NULL,
  severity ENUM('info','warning','critical') NOT NULL,
  message TEXT NULL,
  details JSON NULL,
  occurred_at DATETIME(3) NOT NULL,
  sms_status ENUM('pending','sent','failed','not_applicable') NOT NULL DEFAULT 'pending',
  sms_sent_at DATETIME(3) NULL,
  acknowledged_by CHAR(36) NULL,
  acknowledged_at DATETIME(3) NULL,
  ack_note TEXT NULL,
  resolved_at DATETIME(3) NULL,
  resolved_by ENUM('maintenance_event','heartbeat','level_recovered','manual') NULL,
  sensor_key VARCHAR(255) GENERATED ALWAYS AS
    (IFNULL(JSON_UNQUOTE(JSON_EXTRACT(details, '$.sensor')), '')) STORED,
  open_key VARCHAR(600) GENERATED ALWAYS AS
    (CASE WHEN resolved_at IS NULL
          THEN CONCAT(device_id, '|', type, '|', sensor_key) END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_alert_uid (device_id, alert_uid),
  UNIQUE KEY uq_alerts_one_open (open_key),
  KEY idx_alerts_occurred (device_id, occurred_at DESC),
  CONSTRAINT fk_alerts_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE,
  CONSTRAINT fk_alerts_ack FOREIGN KEY (acknowledged_by)
    REFERENCES admin_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS maintenance_events (
  id BIGINT NOT NULL AUTO_INCREMENT,
  device_id CHAR(36) NOT NULL,
  event_uid VARCHAR(128) NOT NULL,
  kind ENUM('bin_emptied','jug_replaced') NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  level_before_pct DECIMAL(5,2) NULL,
  level_after_pct DECIMAL(5,2) NULL,
  bottle_count_before INT NULL,
  note TEXT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_maintenance (device_id, event_uid),
  CONSTRAINT fk_maint_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_alert_trials (
  id CHAR(36) NOT NULL,
  device_id CHAR(36) NOT NULL,
  trial_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expected_alert ENUM('jug_low','jug_empty','bin_full','device_offline','sensor_error') NOT NULL,
  alert_received BOOLEAN NOT NULL,
  sms_received BOOLEAN NULL,
  note TEXT NULL,
  created_by CHAR(36) NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_trial_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE CASCADE,
  CONSTRAINT fk_trial_creator FOREIGN KEY (created_by)
    REFERENCES admin_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ingest_errors (
  id BIGINT NOT NULL AUTO_INCREMENT,
  device_id CHAR(36) NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  event_uid VARCHAR(128) NULL,
  error TEXT NOT NULL,
  raw JSON NULL,
  PRIMARY KEY (id),
  KEY idx_ingest_errors_received (received_at DESC),
  CONSTRAINT fk_ie_device FOREIGN KEY (device_id)
    REFERENCES devices (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT NOT NULL AUTO_INCREMENT,
  at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actor CHAR(36) NULL,
  action VARCHAR(64) NOT NULL,
  target VARCHAR(255) NULL,
  meta JSON NULL,
  PRIMARY KEY (id),
  KEY idx_audit_action (action, at DESC),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor)
    REFERENCES admin_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### 6.4.2 DML — INSERT, UPDATE, DELETE, SELECT

All rows below are **illustrative mock-derived samples** (see §6.5). Timestamps are UTC. `SHA2()` derives the token hash from the actual mock token in `src/lib/mock/store.ts`.

```sql
-- INSERT: one row per table (run after the DDL above)
INSERT INTO admin_users (id, email, full_name, password_hash, role, is_active, created_at)
VALUES ('00000000-0000-0000-0000-000000000001', 'admin@gmail.com', 'AC Sabangan',
        'REPLACE_WITH_REAL_HASH', 'admin', TRUE, '2026-12-07 00:00:00.000');

INSERT INTO admin_sessions (id, user_id, device_label, created_at, last_active_at)
VALUES ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001',
        'Chrome on Windows', '2026-12-07 08:00:00.000', '2026-12-07 08:14:30.000');

INSERT INTO app_settings (`key`, value) VALUES
  ('offline_after_s', '90'), ('heartbeat_s', '30');

INSERT INTO devices (id, device_code, name, location, phase, firmware_version,
                     last_seen_at, is_active, created_at)
VALUES ('mock-device-0001', 'BB-001', 'Bote-Bayad prototype', 'PUP Parañaque', 'lab',
        NULL, '2026-12-07 08:14:30.000', TRUE, '2026-11-10 00:00:00.000');

INSERT INTO device_credentials (device_id, token_hash, created_at, rotated_at)
VALUES ('mock-device-0001',
        SHA2('bb_dev_mock_0f8a2c4e6b8d1f3a5c7e9b0d', 256),
        '2026-11-10 00:00:00.000', NULL);

INSERT INTO device_state (device_id, machine_state, lockout_active, bin_level_pct,
  jug_level_pct, bin_status, jug_status, bin_bottle_count, bin_weight_g, jug_weight_g,
  queue_depth, uptime_s, reported_config, levels_updated_at, updated_at)
VALUES ('mock-device-0001', 'idle', FALSE, 32.00, 78.00, 'ok', 'ok', 14, 350.0, 7800.0,
        0, 5400,
        '{"credit_ml":150,"idle_choose_s":15,"idle_prompt_s":10,"container_wait_s":20,"jug_low_pct":20,"bin_full_pct":90}',
        '2026-12-07 08:14:00.000', '2026-12-07 08:14:30.000');

INSERT INTO events (device_id, event_uid, type, txn_id, occurred_at, received_at, payload)
VALUES ('mock-device-0001', 'BB-001-000123', 'bottle_validation', 'BB-001-T000045',
        '2026-12-07 08:13:41.250', '2026-12-07 08:13:42.000',
        '{"result":"accepted","weight_g":22.4,"detection_class":"pet_bottle","detection_confidence":0.93,"validation_latency_ms":840,"credit_ml":150}');

INSERT INTO heartbeats (device_id, occurred_at, received_at, uptime_s, wifi_rssi_dbm,
                        gsm_rssi, queue_depth, network_latency_ms)
VALUES ('mock-device-0001', '2026-12-07 08:14:00.000', '2026-12-07 08:14:01.000',
        5400, -55, -71, 0, 180);

INSERT INTO level_readings (device_id, occurred_at, bin_level_pct, jug_level_pct,
                            bin_bottle_count, bin_weight_g, jug_weight_g, was_clamped)
VALUES ('mock-device-0001', '2026-12-07 08:14:00.000', 32.00, 78.00, 14, 350.0, 7800.0, FALSE);

INSERT INTO transactions (id, device_id, txn_id, phase, started_at, validation_result,
  detection_class, detection_confidence, weight_g, validation_latency_ms, credit_ml,
  temperature, dispensed_ml, dispense_duration_ms, final_status, completed_at)
VALUES ('00000000-0000-0000-0000-000000000101', 'mock-device-0001', 'BB-001-T000045',
        'lab', '2026-12-07 08:13:41.250', 'accepted', 'pet_bottle', 0.9300, 22.40,
        840, 150, 'room', 148.6, 3200, 'completed', '2026-12-07 08:13:47.000');

INSERT INTO transactions (id, device_id, txn_id, phase, started_at, validation_result,
  reject_reason, detection_class, detection_confidence, validation_latency_ms, final_status)
VALUES ('00000000-0000-0000-0000-000000000102', 'mock-device-0001', 'BB-001-T000046',
        'lab', '2026-12-07 08:14:10.000', 'rejected', 'liquid_inside', 'pet_bottle_with_liquid',
        0.8700, 790, 'rejected');

INSERT INTO alerts (id, device_id, alert_uid, type, severity, message, details,
  occurred_at, sms_status, sms_sent_at)
VALUES ('00000000-0000-0000-0000-000000000103', 'mock-device-0001', 'BB-001-000200',
        'jug_low', 'warning', 'Water jug level is low', '{"sensor":"jug_load_cell"}',
        '2026-12-07 08:10:00.000', 'sent', '2026-12-07 08:10:05.000');

INSERT INTO maintenance_events (device_id, event_uid, kind, occurred_at,
  level_before_pct, level_after_pct, bottle_count_before, note)
VALUES ('mock-device-0001', 'BB-001-000210', 'jug_replaced', '2026-12-07 07:55:00.000',
        18.00, 100.00, NULL, NULL);

INSERT INTO lab_alert_trials (id, device_id, trial_at, expected_alert, alert_received,
                              sms_received, note, created_by)
VALUES ('00000000-0000-0000-0000-000000000104', 'mock-device-0001',
        '2026-12-07 07:50:00.000', 'jug_low', TRUE, TRUE, 'Manual bench trial',
        '00000000-0000-0000-0000-000000000001');

INSERT INTO ingest_errors (device_id, received_at, event_uid, error, raw)
VALUES ('mock-device-0001', '2026-12-07 08:20:00.000', 'BB-001-000220',
        'level out of range', '{"bin_level_pct":128.5,"jug_level_pct":-4}');

INSERT INTO audit_log (at, actor, action, target, meta)
VALUES ('2026-12-07 08:15:00.000', '00000000-0000-0000-0000-000000000001',
        'alert_ack', '00000000-0000-0000-0000-000000000103',
        '{"note":"Acknowledged from the overview"}');

-- UPDATE: acknowledge an alert (audit row is a separate write, as in the RPC)
UPDATE alerts
   SET acknowledged_by = '00000000-0000-0000-0000-000000000001',
       acknowledged_at = UTC_TIMESTAMP(3),
       ack_note = 'Acknowledged from the overview'
 WHERE id = '00000000-0000-0000-0000-000000000103';

-- UPDATE: add a maintenance note (the only editable maintenance field)
UPDATE maintenance_events SET note = 'Jug replaced after low alert' WHERE id = 1;

-- UPDATE: runtime settings (application must enforce offline_after_s >= 2 * heartbeat_s)
UPDATE app_settings SET value = '120' WHERE `key` = 'offline_after_s';

-- UPDATE: editable device fields only
UPDATE devices SET name = 'Bote-Bayad prototype (lab)' WHERE device_code = 'BB-001';

-- DELETE: discard one ingest error; deleting a device cascades to its derived rows
DELETE FROM ingest_errors WHERE id = 1;
DELETE FROM devices WHERE id = 'mock-device-0001';   -- cascades; ingest_errors.device_id becomes NULL

-- SELECT: a transaction's raw event timeline (as in the drawer)
SELECT e.type, e.occurred_at, e.payload
  FROM events e
 WHERE e.device_id = 'mock-device-0001'
   AND e.txn_id = 'BB-001-T000045'
 ORDER BY e.occurred_at, e.id;

-- SELECT: open, actionable alerts
SELECT a.type, a.severity, a.message, a.sms_status, a.occurred_at
  FROM alerts a
 WHERE a.device_id = 'mock-device-0001'
   AND a.resolved_at IS NULL
   AND a.acknowledged_at IS NULL
 ORDER BY a.occurred_at DESC;

-- SELECT: latest machine state with its reported configuration
SELECT d.device_code, s.machine_state, s.bin_level_pct, s.jug_level_pct,
       s.reported_config, d.last_seen_at
  FROM devices d
  JOIN device_state s ON s.device_id = d.id
 WHERE d.device_code = 'BB-001';
```

### 6.5 Sample Records and Data Provenance

| Table | Current source | Real source later | Sample row above |
|---|---|---|---|
| `admin_users` | `VITE_MOCK_ADMIN_*` + `bb.auth.credentials.v1` (FNV-1a hash) | Admin inserted by an administrator; password hashing **TBD** | Demo admin `admin@gmail.com`, name from `env.ts` fallback |
| `admin_sessions` | `bb.auth.sessions.v1` (max 10) | Supabase Auth `auth.sessions` in the designed path; MariaDB design table is new | One "Chrome on Windows" session |
| `app_settings` | `emptyDb().settings` | Admin RPC `update_app_settings` | 90 s / 30 s |
| `devices`, `device_state` | `seedDevice()` / `seedState()` in `store.ts`; simulator drift | Device ingest (`boot`, `heartbeat`, `level_reading`) | `BB-001`, bin 32 %, jug 78 %, config from `DEFAULT_CONFIG` |
| `device_credentials` | `MOCK_DEVICE_TOKEN` constant | SQL snippet / `rotate-device-token` (hash only) | SHA-256 of the mock token |
| `events` | `src/lib/sim/machine.ts` → `mockIngest` | Pi gateway POST batch → `ingest_events` | One `bottle_validation` event |
| `heartbeats`, `level_readings` | Simulator `tick()` | Pi `heartbeat` / `level_reading` events | One each at 08:14 UTC |
| `transactions` | Simulator `bottleTransaction` (~70 % accepted, 148–152 mL, 620–1450 ms) | Derived from transaction events | One completed + one rejected row |
| `alerts`, `ingest_errors` | Simulator alerts/chaos mode | `alert`/`sensor_error` events, cron detector, rejected events | One `jug_low` alert, one clamp error |
| `maintenance_events` | Simulator maintenance cycle | `maintenance` events | One `jug_replaced` |
| `lab_alert_trials` | Mock trial helper / retained data | Manual admin trial log (no UI page now) | One manual trial |
| `audit_log` | Mock actions (`alert_ack`, `export`, `maintenance_note`) | Audited RPCs | One `alert_ack` entry |

**No real machine data exists in this repository.** Every number in the UI comes from simulator output (`README.md` §9). Mock retention is capped (§1.2.4); the designed MariaDB tables have no equivalent retention policy — archiving is **TBD**.

### 6.6 Backup and Restore

**TBD** — no backup/restore code, schedule or policy exists. Within the "pure SQL" constraint, a design sketch uses `SELECT ... INTO OUTFILE` and `LOAD DATA INFILE`:

```sql
SELECT * INTO OUTFILE '/tmp/bote_bayad_events.csv'
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\n'
  FROM events;

LOAD DATA INFILE '/tmp/bote_bayad_events.csv'
  INTO TABLE events
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\n';
```

Requires the `FILE` privilege and an allowed `secure_file_priv` path; foreign-key order must be respected on restore. `mysqldump`/`mysql` client tools are outside pure SQL and are **TBD**.

### 6.7 Reports and Statistics Queries

MariaDB translation of the metrics documented in `README.md` §8.5 and `docs/METRIC_SPOT_CHECKS.md`. Because Asia/Manila has no DST, the design uses a fixed `+08:00` offset; all stored timestamps are UTC. Run `SET time_zone = '+00:00';` first.

```sql
SET time_zone = '+00:00';
SET @device   = 'mock-device-0001';
SET @today    = CONVERT_TZ(UTC_DATE(), '+08:00', '+00:00');
SET @mln_date = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+08:00'));
SET @week     = CONVERT_TZ(DATE_SUB(@mln_date, INTERVAL WEEKDAY(@mln_date) DAY),
                           '+08:00', '+00:00');
SET @gap_s    = 90;
```

KPI counts (today / this week / total, accepted, rejected, reasons, completed, water):

```sql
SELECT
  SUM(t.started_at >= @today)                                   AS tx_today,
  SUM(t.started_at >= @week)                                    AS tx_week,
  COUNT(*)                                                      AS tx_total,
  SUM(t.validation_result = 'accepted')                         AS accepted_total,
  SUM(t.validation_result = 'rejected')                         AS rejected_total,
  SUM(t.reject_reason = 'non_pet')                              AS rej_non_pet,
  SUM(t.reject_reason = 'liquid_inside')                        AS rej_liquid,
  SUM(t.reject_reason = 'other')                                AS rej_other,
  SUM(t.final_status = 'completed')                             AS completed_total,
  COALESCE(SUM(CASE WHEN t.final_status = 'completed'
                    THEN t.dispensed_ml ELSE 0 END), 0)         AS water_dispensed_ml
  FROM transactions t
 WHERE t.device_id = @device;
```

Rejection reasons and shares:

```sql
SELECT reject_reason AS reason, COUNT(*) AS reason_count,
       ROUND(100 * COUNT(*) /
             NULLIF((SELECT COUNT(*) FROM transactions
                      WHERE device_id = @device AND validation_result = 'rejected'), 0), 1) AS share
  FROM transactions
 WHERE device_id = @device AND validation_result = 'rejected'
 GROUP BY reject_reason
 ORDER BY FIELD(reject_reason, 'non_pet', 'liquid_inside', 'other');
```

Peak usage hours (0–23 Asia/Manila):

```sql
SELECT HOUR(CONVERT_TZ(started_at, '+00:00', '+08:00')) AS hour,
       COUNT(*) AS tx_count
  FROM transactions
 WHERE device_id = @device
 GROUP BY hour
 ORDER BY hour;
```

Uptime / connectivity from heartbeat gaps (gaps > `@gap_s` are downtime):

```sql
WITH pts AS (
  SELECT occurred_at AS ts FROM heartbeats
   WHERE device_id = @device AND occurred_at BETWEEN @today AND UTC_TIMESTAMP(3)
  UNION ALL SELECT @today UNION ALL SELECT UTC_TIMESTAMP(3)
), gaps AS (
  SELECT TIMESTAMPDIFF(SECOND, LAG(ts) OVER (ORDER BY ts), ts) AS gap_s FROM pts
)
SELECT
  ROUND(100 * (1 - COALESCE(SUM(CASE WHEN gap_s > @gap_s THEN gap_s ELSE 0 END), 0)
       / NULLIF(TIMESTAMPDIFF(SECOND, @today, UTC_TIMESTAMP(3)), 0)), 2) AS uptime_pct,
  COALESCE(SUM(CASE WHEN gap_s > @gap_s THEN gap_s ELSE 0 END), 0) AS downtime_s,
  SUM(gap_s > @gap_s) AS outage_count
  FROM gaps;
```

Alert counters and SMS sent rate:

```sql
SELECT
  SUM(resolved_at IS NULL) AS open_alerts,
  SUM(acknowledged_at IS NOT NULL AND resolved_at IS NULL) AS acknowledged,
  SUM(sms_status = 'sent') AS sms_sent,
  SUM(sms_status = 'failed') AS sms_failed,
  SUM(sms_status = 'pending') AS sms_pending,
  SUM(sms_status = 'not_applicable') AS sms_na,
  ROUND(100 * SUM(sms_status = 'sent') /
        NULLIF(SUM(sms_status IN ('sent','failed')), 0), 1) AS sms_sent_rate
  FROM alerts
 WHERE device_id = @device;
```

Maintenance summary (last events, bottles per cycle, transactions per jug):

```sql
SELECT kind, MAX(occurred_at) AS last_at
  FROM maintenance_events WHERE device_id = @device GROUP BY kind;

SELECT ROUND(AVG(gap_s), 0) AS avg_bin_interval_s
  FROM (SELECT TIMESTAMPDIFF(SECOND,
          LAG(occurred_at) OVER (ORDER BY occurred_at), occurred_at) AS gap_s
          FROM maintenance_events
         WHERE device_id = @device AND kind = 'bin_emptied') x
 WHERE gap_s IS NOT NULL;

SELECT ROUND(AVG(bottle_count_before), 1) AS avg_bottles,
       COUNT(bottle_count_before) AS cycles_with_count
  FROM maintenance_events
 WHERE device_id = @device AND kind = 'bin_emptied' AND bottle_count_before IS NOT NULL;
```

**TBD:** exact p50/p95 percentiles equivalent to `percentile_cont`, the `lab_metrics` document, Realtime, and the offline-detector procedure have no MariaDB implementation; `src/lib/mock/analyticsQueries.ts` and `docs/METRIC_SPOT_CHECKS.md` define the intended calculations.

---

## 7. Testing

### 7.1 Test Plan

Test material: (1) 11 manual CSV files in `test-cases/` — cover sheet plus 98 cases TC1–TC98 with columns `ID`, `Test Case Description`, `Test Case Procedure & Test Data`, `Expected Output`, `Result`, `Note`; the `Result` column currently holds **19 `Pass` and 79 `Pending`** (no `Fail`), and `Tested by` / `Test Date` are blank; (2) 9 Vitest files / 45 automated tests; (3) `docs/VERIFICATION.md` RLS/ingest runbook (hosted checks documented, not executed); (4) `docs/METRIC_SPOT_CHECKS.md` independent SQL per chart. `SYSTEM_OVERVIEW.md` §12 contains a full written test plan (objectives O1–O18, suspension S1–S11, exit X1–X15); its "no automated tests" claims are stale. No CI pipeline exists.

### 7.2 Test Cases

Result values read from the `Result` column of each CSV on 08 Dec 2026:

| Module file | Cases | TC IDs | Pass | Pending | Sub-features |
|---|---|---|---|---|---|
| `01_Authentication_and_Access_Control.csv` | 19 | TC1–TC19 | 8 | 11 | Login, session, access control/RLS, recovery, account menu |
| `02_Dashboard_Overview.csv` | 15 | TC20–TC34 | 10 | 5 | Status, levels, KPIs, activity/lists, offline |
| `03_Transactions.csv` | 7 | TC35–TC41 | 0 | 7 | Pagination/columns/filters, drawer timeline, CSV, Incomplete/clock skew |
| `04_Alerts_and_Notifications.csv` | 8 | TC42–TC49 | 1 | 7 | Log/SMS N/A, acknowledge/audit, late SMS, duplicate alerts |
| `05_Analytics.csv` | 7 | TC50–TC56 | 0 | 7 | Trend/reasons/temperature/peak/water; latency; confidence |
| `06_System_Health.csv` | 8 | TC57–TC64 | 0 | 8 | Uptime/outages; latency/timeline/signal; errors/SMS |
| `07_Maintenance_and_Devices.csv` | 8 | TC65–TC72 | 0 | 8 | Maintenance cards/note; device edits/token; settings rule |
| `08_Lab_Testing_and_Evaluation_Metrics.csv` | 9 | TC73–TC81 | 0 | 9 | Label queue; metrics; dispensing precision; trials; export (page removed) |
| `09_Data_Export.csv` | 7 | TC82–TC88 | 0 | 7 | Dataset filters (written for 7; code exports 6), chunking, BOM/CRLF/guard, audit |
| `10_Device_Ingest_and_Data_Integrity.csv` | 10 | TC89–TC98 | 0 | 10 | Token, idempotency, 101 events/413/422, per-event rejection, clamping, backfill, offline |
| **Total** | **98** | TC1–TC98 | **19** | **79** | No `Fail` entries |

Cases actually marked `Pass`: `TC1, TC2, TC5, TC6, TC7, TC8, TC18, TC19` (Authentication) and `TC20, TC23, TC24, TC26, TC28, TC29, TC30, TC31, TC32, TC33` (Overview), plus `TC46` (Alerts). All other cases are `Pending`. `TC4`, the RLS/non-admin case, is correctly still `Pending` because Supabase is not connected; `TC46` (acknowledgment) is the only passing Alerts case.

Automated files and exact test names:

| File | Tests (`describe` → `it` summary) |
|---|---|
| `src/lib/__tests__/csv.test.ts` | CSV escaping: quotes commas/quotes/line breaks; formula guard vs numeric cells; CRLF + BOM; column count stable |
| `src/lib/__tests__/range.test.ts` | Day/Monday week; today/7d/30d/24h; inclusive custom; fallback; relative time; query params; presets |
| `src/lib/__tests__/status.test.ts` | Offline threshold; Incomplete after 10 min; terminal states; clock skew; alert display statuses |
| `src/lib/mock/__tests__/ingest.test.ts` | Bad token; duplicate uid; malformed event; backfill last-seen; future clamp; level clamp; late `sms_result` |
| `src/lib/mock/__tests__/analytics.test.ts` | KPIs/daily totals; rejection shares/water; percentiles/histogram; hourly continuity; uptime/outages; null uptime |
| `src/lib/mock/__tests__/maintenance.test.ts` | Newest-first; intervals/bottles/jug; null averages |
| `src/features/auth/__tests__/authStore.test.ts` | Login + session; avatar/password time; 8-char rejection; persistence across re-login; sign out others |
| `src/features/auth/__tests__/avatarCrop.test.ts` | Viewport coverage; drag bounds; square rect; zoom centre; byte estimate |
| `src/features/auth/__tests__/passwordPolicy.test.ts` | Requires eight characters |

`src/lib/mock/__tests__/helpers.ts` is a shared helper, not a test.

### 7.3 Test Results

Automated suite re-run 08 Dec 2026: `npm test` → **9 files / 45 tests passed** (8.46 s; same result on 07 Dec at 8.89 s). Also verified 07 Dec: `npm run typecheck` → clean; `npm run build` → success, 2,547 modules, 997.03 kB JS / 281.16 kB gzip, 33.64 kB CSS / 7.74 kB gzip, 14.15 s, one chunk-size warning.

Manual cases audited directly from all 11 CSV files on **08 Dec 2026**: **19 `Pass`, 79 `Pending`, 0 `Fail`** across 98 cases (pass IDs listed in §7.2). The passing cases cover mock login/session basics, Overview status/levels/KPIs/chart/lists, and one alert-acknowledgment case (`TC46`, verified from the Overview card in mock mode). Everything requiring Supabase RLS, deployed ingest, the removed Devices/Lab Testing pages, the Transactions/Analytics/System Health/Export pages, the full Alerts log, or real machine data remains `Pending`.

Hosted RLS/ingest results are **not available** (no credentials). MariaDB SQL in §6 has **not been executed** — no MariaDB instance exists in this workspace.

---

## 8. Deployment

### 8.1 Overview

Static SPA (`dist/`) on Vercel / Netlify / Cloudflare Pages, plus the designed Supabase backend. MariaDB/XAMPP is a **design target only**; no deployment exists (`README.md` §6.5, §10; `docs/ASSUMPTIONS.md` §60).

### 8.2 Prerequisites

Clean `npm install` + `npm run build`; Supabase project with `pg_cron`, migrations applied (fix `0002_rls.sql` first), first admin, device token hash, deployed `ingest` function with `--no-verify-jwt`, service-role secret; host SPA rewrite configured. Free-tier Supabase projects pause after inactivity and have realtime/request limits.

### 8.3 Environment Configuration

Browser build-time `VITE_*` values in the host dashboard; Edge secrets via `supabase secrets set`. SPA rewrites are already committed: `vercel.json`, `netlify.toml`, `public/_redirects`. MariaDB credentials/schema variables: **TBD**.

### 8.4 Troubleshooting

See `README.md` §11 (reproduced in §4.3.1) and `docs/VERIFICATION.md`. Known documented blockers: `0002_rls.sql` parse defect, no Supabase sign-in, no page reads Supabase, Edge Function never deployed.

### 8.5 Distribution

`dist/` only (index.html, hashed JS/CSS, Inter font files, `_redirects`). No installer, APK, npm package or artifact pipeline. Nothing has been deployed from this workstation.

### 8.6 Security Considerations

Admin-only RLS (designed) and `is_admin()`; no public signup; no depositor data; no secrets in `VITE_*` (only URL + anon key); service-role key only in Edge Function; device token hash with constant-time comparison and no token logging; `device_credentials` unreadable to clients; audited `security definer` RPCs. Mock mode is demo-only (FNV-1a 32-bit hash, editable session JSON, demo credentials in bundle) — never publish a mock build. Ingest has no rate limiting. MariaDB design must apply the same principles; grants/users are **TBD**.

### 8.7 Maintenance

Migrations idempotent; token rotation via SQL snippet or retained Edge Function; `pg_cron` job minute; demo-store retention/7-day seeding; CLI backfill 14 days. Release checks: `npm test`, `npm run typecheck`, `npm run build` plus hosted runbooks. Backup policy and CI: **TBD**.

---

## 9. Support and Maintenance

### 9.1 Troubleshooting Guide

Use `README.md` §11 (§4.3.1), `docs/VERIFICATION.md` for RLS/ingest checks, `docs/METRIC_SPOT_CHECKS.md` for metric mismatches, and `SYSTEM_OVERVIEW.md` §10 as a dated defect/issue register (verify against current code first).

### 9.2 Frequently Asked Questions (FAQs)

- **Run without a backend?** `copy .env.example .env.local; npm install; npm run dev`; demo login from `.env.local`.
- **Where does data come from?** `src/lib/sim/` → `mockIngest` → `bb.mock.db.v1`; no network calls.
- **How to see data?** `/_simulator` → Start live feed; backfill/outage/chaos also available.
- **Why can't I sign in with `VITE_DATA_MODE=supabase`?** `AuthProvider.signIn` returns a "later phase" error; Supabase Auth is not wired.
- **Why "Wider screen needed"?** Desktop-first v1, minimum 1024 px.
- **When does the machine go Offline?** 90 s without heartbeat; client re-checks every 5 s.
- **Why SMS N/A for offline alerts?** An unreachable machine cannot send SMS; status is `not_applicable`.
- **What does "Estimated" mean?** Bin level is derived from count + weight, not measured.
- **Why `—` instead of 0?** Zero denominators/missing data return null by design.
- **How to export?** `/export` (six datasets) or per-page Export CSV on Transactions/Alerts.
- **Are Devices/Lab Testing available?** No — removed from UI; backend data retained.
- **Is MariaDB connected?** No — §6 is a design; no driver, connector or MariaDB files exist.

### 9.3 Contact Information

**TBD.** No maintainer email, support mailbox or issue tracker is documented. The only email-like strings are the demo credential `admin@gmail.com` and test accounts in `SYSTEM_OVERVIEW.md`; `test-cases/00_Cover.csv` originator/reviewer fields are `TBD`.

---

## 10. Change Log

### 10.1 Version History for UseCase

**TBD.** No UseCase document or version history exists. Closest artifacts: `package.json` `0.1.0`; `test-cases/00_Cover.csv` version `1.0`, issue date `10-Nov-26`, one change row (`10-Nov-26 | 1.0 | PUP Parañaque | First creation | TBD | TBD | Bote-Bayad Admin Dashboard Module 1.0`); `AGENTS.md` phases 0–8; two git commits.

### 10.2 Version History for Technical Document

**TBD.** No changelog for documentation exists. Dated snapshots: `SYSTEM_OVERVIEW.md` (analysis 11 Nov 2026, status note 29 Nov 2026), cover sheet (10-Nov-26), this reference (07 Dec 2026).

---

## 11. Glossary

### 11.1 Terms and Definitions

| Term | Definition |
|---|---|
| Admin | Only application role; `role='admin'` + `is_active`; no signup UI |
| Device / BB-001 | One machine; seeded name "Bote-Bayad prototype", location "PUP Parañaque", phase `lab` |
| Device token | `bb_dev_` + 32 random bytes base64url; only SHA-256 hash stored |
| Event | Raw append-only log row; one of 12 types; unique `(device_id, event_uid)` |
| `event_uid` / `txn_id` | Sender idempotency key / machine-generated bottle-attempt id |
| Transaction | One bottle submission attempt; completed = accepted and dispensed |
| Final status | `in_progress`, `rejected`, `completed`, `cancelled_*`, `dispense_error`; terminal wins |
| Heartbeat | Event with uptime/signal/queue; `occurred_at` = machine uptime, `received_at` = connectivity |
| Level reading | Bin/jug percentages + weights; clamped 0–100 with `was_clamped` |
| Estimated / Last known | Bin level is derived; offline readings are labelled with their received time |
| Today / this week | Since 00:00 / Monday 00:00 Asia/Manila |
| Rejection rate / water dispensed / validation latency | As defined in `README.md` §8.5 |
| Machine uptime / connectivity | Heartbeat-gap analysis using `occurred_at` / `received_at`; null when no heartbeats |
| SMS sent rate | Sent ÷ (sent + failed); pending and N/A excluded |
| Alert lifecycle | Create → acknowledge (audited) → automatic resolve |
| Idempotency / store-and-forward | Replays create no duplicates; Pi queues and resends old events |
| `last_seen_at` | Monotonic receive-time liveness marker |
| RLS / `is_admin()` | Row Level Security on all designed tables; admin gate helper |
| Edge Function `ingest` | Deno endpoint authenticating the device token and calling `ingest_events` |
| `pg_cron` job | Minute job creating one `device_offline` alert per outage |
| Mock mode / Supabase mode | In-browser demo store / intended production path (sign-in not implemented) |
| Phase | `lab` or `pilot` tag copied to each transaction |
| Audit log | Rows for acknowledge, label, maintenance note, export, token/settings/device/profile updates |
| Lab metrics | Thesis metrics computed by `lab_metrics()` over labelled rows; backend retained, no UI |
| MariaDB / XAMPP Shell | Proposed local relational backend for this reference; **not implemented** in the repo |
| Generated column | MariaDB column computed from other columns; used here to emulate the partial `alerts_one_open` index |
| SPA fallback | Host rewrite of unknown paths to `/index.html` |
