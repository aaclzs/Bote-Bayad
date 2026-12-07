# Bote-Bayad Admin Dashboard — Complete System Overview

- **Document type:** System description and completion report
- **Product:** Bote-Bayad Admin Dashboard (`bote-bayad-dashboard`, v0.1.0)
- **Platform:** Web SPA (desktop) + Supabase backend
- **Date of analysis:** 11 November 2026
- **Sources read:** `package.json`, `package-lock.json`, `.env.example`, `index.html`, `vite.config.ts`, `tailwind.config.ts`, `postcss.config.js`, `tsconfig*.json`, `README.md`, `AGENTS.md`, `DASHBOARD_SPEC.md`, `DATABASE_AND_API.md`, `DESIGN_SYSTEM.md`, `docs/ASSUMPTIONS.md`, every file under `src/`, `supabase/migrations/*.sql`, `supabase/functions/ingest/index.ts`, `.gitignore`, `build.log`, `dev.log`, `test-cases/*.csv`.
- **Test-plan inputs:** §12 supplies material for template sections 1.1, 1.2.1, 1.2.2, 1.3, 1.4.1, 1.4.2, 2, 3.1, 3.2, 4.1, 4.2, 5, 6.1, 6.2 and 7.1–7.3, plus an abstract, introduction and application overview.

> **Status note (29 November 2026).** Phases 5–8 are implemented: `/transactions`, `/alerts`,
> `/analytics`, `/health`, `/maintenance` and `/export` have real pages, URL-persisted filters, CSV
> export, audited admin actions and the charts described in `DASHBOARD_SPEC.md` §§5–10. A later
> revision removed the `/devices` and `/lab-testing` pages from navigation and routing; their
> database tables, columns, mock data and backend functions were retained untouched. The account
> page now includes profile-photo upload and account-activity/session tracking. Unit tests,
> deployment configuration and the verification runbook are present. See `README.md` §8 for the
> page guide, `docs/METRIC_SPOT_CHECKS.md` for the SQL behind every chart and
> `docs/VERIFICATION.md` for the RLS/ingest checks. The completion tables below describe the
> 11 November snapshot and are kept for history.

> **Scope of this document.** It describes the administrator web dashboard and everything it depends on: the React front end, the Supabase database schema and security rules, the authentication layer, the realtime layer, the device ingest endpoint, and the deployment story. It does **not** describe the machine, its firmware, the detection model, or any data generator; where data arrives from the machine, only the received data, its storage and its display are described.

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Complete Tech Stack](#2-complete-tech-stack)
3. [Architecture and Data Flow](#3-architecture-and-data-flow)
4. [Database Details](#4-database-details)
5. [Pages and Routes](#5-pages-and-routes)
6. [Features and Functionality](#6-features-and-functionality)
7. [Components and Code Structure](#7-components-and-code-structure)
8. [Setup and Running](#8-setup-and-running)
9. [Completion Status](#9-completion-status)
10. [Known Issues and Gaps](#10-known-issues-and-gaps)
11. [Possible Risks](#11-possible-risks)
12. [Test Plan Reference](#12-test-plan-reference)
13. [Appendix A — File Inventory](#appendix-a--file-inventory)
14. [Appendix B — Metric Definitions](#appendix-b--metric-definitions)
15. [Appendix C — Glossary](#appendix-c--glossary)

---

## 1. System Overview

### 1.1 What the system is

The **Bote-Bayad Admin Dashboard** is the remote monitoring and evaluation web application for *Bote-Bayad*, an IoT reverse vending machine that exchanges one validated empty PET bottle for a fixed volume of refill water (default credit 150 mL). The machine is installed in a university setting; the dashboard is the only software surface through which staff observe it.

The dashboard is a single-page React application that:

- shows the machine's connectivity, state, and the two consumable levels (collection bin, water jug);
- stores and displays every bottle transaction the machine reports (accepted, rejected and why, temperature choice, water dispensed, validation latency);
- stores and displays the alert log (jug low/empty, bin full, device offline, sensor error) together with the SMS delivery outcome of each alert;
- persists a raw, append-only event log so the same data can be replayed, audited and exported;
- aggregates data in SQL for KPI, analytics, uptime and lab-evaluation queries;
- lets administrators label transactions with ground truth during laboratory testing and computes the thesis evaluation metrics from those labels;
- exports datasets as CSV for the thesis manuscript.

The system is anonymous by design: there are no depositor accounts, no identification, and **no personal data about bottle depositors is stored or displayed anywhere** (stated in `README.md`, `AGENTS.md` §1, `DASHBOARD_SPEC.md` §1).

### 1.2 Who uses it

| User | Role | What they do | Source |
|---|---|---|---|
| Administrator (environmental-management / maintenance staff, university management) | `admin` — the only role | Sign in, watch machine status and levels, acknowledge alerts, review transactions, export data | `DASHBOARD_SPEC.md` §1 |
| Researcher / thesis author | Same `admin` account | Label transactions in the Lab Testing page, read computed accuracy/precision metrics, export datasets | `DASHBOARD_SPEC.md` §1, §11 |
| Machine gateway (non-human caller) | Device, authenticated by a per-device bearer token | POSTs event batches to the ingest endpoint; never holds dashboard credentials or database keys | `DATABASE_AND_API.md` §2 rule 3, §7 |

There is exactly one application role (`admin`), enforced by a `check (role = 'admin')` constraint on `profiles`. Read-only or other roles are explicitly out of scope (`DASHBOARD_SPEC.md` §1). Public sign-up is disabled by design.

### 1.3 The problem it solves

The machine is physically installed somewhere the researchers cannot watch continuously. Without the dashboard:

- nobody knows whether the machine is online, out of water, or has a full bin until someone walks over to it;
- the count of bottles accepted/rejected, the total water dispensed, and the reasons for rejection (non-PET, liquid inside, other) cannot be reported in the thesis;
- there is no record of when alerts fired, whether the SMS notification actually went out, or how long the machine was down;
- the accuracy of bottle validation, the rejection rates for liquid and non-PET bottles, and the precision of metered dispensing cannot be computed, because the machine cannot know the ground truth;
- there is nothing to attach to the manuscript as evidence (CSV datasets, uptime percentages, latency percentiles, confusion matrices).

The dashboard closes those gaps by being the single place where machine telemetry is persisted, aggregated, reviewed, labelled and exported.

### 1.4 Main capabilities

| # | Capability | Where it is surfaced | Documented status |
|---|---|---|---|
| 1 | Administrator sign-in, session, inactivity sign-out, password recovery | `/login`, `/forgot-password`, `/reset-password`, `/account` | Partial |
| 2 | Live machine status: online/offline, state, firmware, signal, queue, uptime, lockout | Overview machine status card | Partial |
| 3 | Bin level and water-jug level, with thresholds and "last known" labelling | Overview level bars | Partial |
| 4 | Transaction KPIs: today / this week / total, accepted vs rejected, rejection reasons, water dispensed | Overview KPI cards | Partial |
| 5 | Today's activity chart (transactions per hour, Asia/Manila) | Overview chart | Partial |
| 6 | Open-alert list with one-click acknowledge | Overview "Open alerts" card | Partial |
| 7 | Recent transactions table (last 10) | Overview table | Partial |
| 8 | Full transaction browser with filters, pagination, timeline drawer, CSV | `/transactions` | Not started |
| 9 | Full alert log with counters, tabs, filters, acknowledge-with-note, CSV | `/alerts` | Not started |
| 10 | Analytics: acceptance over time, rejection reasons, temperature mix, peak hours, water, latency, confidence | `/analytics` | Not started |
| 11 | System health: machine uptime, connectivity uptime, outages, latency, ingest delay, signal, sensor errors, ingest rejections, SMS reliability | `/health` | Not started |
| 12 | Maintenance history: bin emptied / jug replaced, cycles, bottles per cycle | `/maintenance` | Not started |
| 13 | Lab testing: label queue plus accuracy, confusion matrix, per-class precision/recall, rejection rates, false accept/reject, dispensing precision, response time, alert accuracy | `/lab-testing` | Not started |
| 14 | CSV export centre for seven datasets with date-range and phase filters and an audit entry | `/export` | Not started |
| 15 | Device registry, editable metadata, active toggle, token rotation, ingest URL and curl snippet | `/devices` | Not started |
| 16 | Device event ingest over HTTPS (idempotent, order-tolerant, backfill-tolerant) | `supabase/functions/ingest` + `ingest_events()` | Partial |
| 17 | Server-side offline detection that raises one `device_offline` alert per outage | `pg_cron` → `mark_offline_devices()` | Partial |
| 18 | Audit trail for acknowledge, label, maintenance note, token rotation, settings change and export | `audit_log` + admin RPCs | Partial |
| 19 | Realtime push of device state, alerts and transactions | Supabase Realtime publication | Not started |
| 20 | Phase (lab / pilot) and device selection across the whole UI | Header controls | Not started |

### 1.5 Boundaries and non-goals

Explicitly outside the system (from `AGENTS.md` §1 and `README.md`):

- hardware, wiring, firmware, and the machine's own state machine;
- the bottle-detection model and the machine's local display page;
- end-user (student/depositor) accounts, identification, payments or reward points;
- user-acceptance surveys (collected in an external form; only their results reach the thesis).

The dashboard never stores or displays depositor information. Every table in the schema holds machine data, aggregate counts, or administrator identity (`profiles`, `audit_log.actor`, `alerts.acknowledged_by`, `transactions.labelled_by`).

### 1.6 Design and behavioural rules the code is built against

These rules are stated in `AGENTS.md` §2 and are visible throughout the schema and the UI:

1. **Admin-only.** All tables are protected by Row Level Security; only active rows in `profiles` with `role='admin'` may read.
2. **No secrets in the browser.** The front end uses only the Supabase URL and anon key; the service-role key lives only in the Edge Function environment.
3. **The machine never holds dashboard or database keys**, only one per-device token, stored hashed.
4. **Thresholds and timers are configuration, not constants** (defaults: 150 mL per bottle, 15 s idle-to-choose, 10 s "still there?" prompt, 20 s to place a container, 20 % jug low, 90 % bin full, 30 s heartbeat, 90 s offline).
5. **Store UTC, display `Asia/Manila`**; "today" and "this week" are Asia/Manila, week starting Monday.
6. **Ingest is idempotent** and tolerates out-of-order and backfilled events.
7. **Never fake certainty.** Bin level is labelled *Estimated*; values from an offline machine are labelled *Last known*.
8. **No invented data.** Missing values render as `—`, never as `0` (`docs/ASSUMPTIONS.md` §5).

---

## 2. Complete Tech Stack

### 2.1 Frontend

| Concern | Choice | Declared | Installed | Source |
|---|---|---|---|---|
| Framework | React | `^18.3.1` | 18.3.1 | `package.json` |
| Renderer | React DOM | `^18.3.1` | 18.3.1 | `package.json` |
| Language | TypeScript, `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`, `erasableSyntaxOnly` | `~5.9.2` | 5.9.3 | `tsconfig.app.json` |
| Build tool | Vite with `@vitejs/plugin-react` | `^7.1.3` / `^5.0.0` | 7.3.8 / 5.2.0 | `vite.config.ts` |
| Styling | Tailwind CSS 3 + PostCSS + Autoprefixer, CSS custom-property design tokens | `^3.4.17` | 3.4.19 | `tailwind.config.ts`, `src/styles/tokens.css` |
| UI library | **None** (hand-built primitives in `src/components/ui`) | — | — | `DESIGN_SYSTEM.md` §12 |
| Font | Inter, self-hosted via `@fontsource-variable/inter` (no CDN) | `^5.2.5` | 5.3.0 | `src/main.tsx`, `tailwind.config.ts` |
| Icons | Lucide React, stroke 1.75, 18–20 px | `^0.540.0` | 0.540.0 | `src/app/nav.ts`, components |
| Routing | React Router (`createBrowserRouter`, nested routes, `Navigate`) | `^6.30.1` | 6.30.6 | `src/app/router.tsx` |
| Server-state management | TanStack React Query — a `QueryClient` is configured (30 s stale time, 5 min GC, 1 retry, no refetch on focus, refetch on reconnect) but **no `useQuery` call exists anywhere** | `^5.85.0` | 5.107.1 | `src/app/providers.tsx` |
| Local state management | React context (`AuthProvider`), `useSyncExternalStore` over an in-browser store, `useState`/`useReducer`-free component state | — | — | `src/features/auth/AuthProvider.tsx`, `src/lib/mock/useMockDb.ts` |
| Charts | Recharts (bar chart used on the Overview) | `^2.15.4` | 2.15.4 | `src/features/overview/ActivityChart.tsx` |
| Forms | Plain controlled React forms + Zod schemas (no form library) | — | — | `src/features/auth/*` |
| Validation | Zod | `^3.25.76` (Edge Function pins `3.23.8` via esm.sh) | 3.25.76 | `src/lib/env.ts`, `LoginPage.tsx`, `supabase/functions/ingest/index.ts` |
| Dates | `date-fns` + `date-fns-tz` (Asia/Manila via `formatInTimeZone`/`fromZonedTime`) | `^4.1.0` / `^3.2.0` | 4.4.0 / 3.2.0 | `src/lib/time.ts` |
| Class names | `clsx` | `^2.1.1` | 2.1.1 | all UI components |
| Backend client | `@supabase/supabase-js` — a lazily-initialised singleton client with PKCE, persisted session, auto-refresh, `detectSessionInUrl` | `^2.57.0` | 2.119.0 | `src/lib/supabase.ts` |
| Module alias | `@` → `./src` (Vite `resolve.alias` + `tsconfig` `paths`) | — | — | `vite.config.ts`, `tsconfig.app.json` |

UI is light-mode only, `color-scheme: light`, no dark theme, no CSS-in-JS, no component library. All colours come from CSS variables in `src/styles/tokens.css` and are mapped to Tailwind names (`bg-surface`, `text-ink`, `border-border`, `rounded-card`, `shadow-card`, …) in `tailwind.config.ts`.

### 2.2 Backend

| Component | Technology | Location | Purpose |
|---|---|---|---|
| Device ingest API | Supabase Edge Function (Deno + TypeScript), `verify_jwt = false`, own bearer-token auth | `supabase/functions/ingest/index.ts` | Authenticates the device, validates the envelope with Zod, clamps future timestamps, calls the `ingest_events` RPC with the service role, returns per-event `accepted` / `duplicates` / `rejected` |
| Ingest logic | PostgreSQL `plpgsql` function `public.ingest_events(uuid, jsonb)`, `security definer` | `supabase/migrations/0006_ingest_events.sql` | Idempotent event application, derivation of transactions/alerts/state |
| Admin write endpoints | PostgreSQL RPCs, `security definer`, each guarded by `is_admin()` | `supabase/migrations/0002_rls.sql` | `acknowledge_alert`, `label_transaction`, `add_maintenance_note`, `log_export` |
| Reporting API | PostgreSQL functions, `security invoker` (RLS applies) | `supabase/migrations/0003_functions.sql` | KPI, daily summary, hourly distribution, rejection reasons, temperature counts, latency series/overall, uptime, outages, ingest delay, lab metrics |
| Scheduled backend job | `pg_cron` every minute calling `public.mark_offline_devices()` | `supabase/migrations/0004_cron.sql` | Creates one `device_offline` alert per offline device |
| Custom HTTP server | **None.** It runs no Node/Express server and no server-side rendering | — | — |

There is no `rotate-device-token` Edge Function in the repository, although `DASHBOARD_SPEC.md` §13 and `docs/ASSUMPTIONS.md` §10 describe it as the intended mechanism. Token rotation exists only as a documented SQL snippet in `README.md` §6.4.

### 2.3 Database

| Property | Value |
|---|---|
| Engine | Supabase PostgreSQL (PostgreSQL 15-compatible features used: `generated always as identity`, `jsonb`, `percentile_cont`, partial indexes, `pg_cron`) |
| Extensions | `pgcrypto` (for `gen_random_uuid()` / `digest()`), `pg_cron` |
| Schema | `public` only |
| Tables | 14 (see §4.2) |
| Views | **None.** `docs/ASSUMPTIONS.md` §7 records that all aggregation lives in functions, not views |
| Functions | 18 (1 helper, 4 admin RPCs, 11 reporting, 1 ingest, 1 offline detector) plus 2 trigger functions (see §4.6, §4.7) |
| Triggers | 2 (`devices_guard_admin_update`, `app_settings_touch_updated_at`) |
| Indexes | 23 index objects (primary keys, unique constraints and explicit indexes), including the partial unique index `alerts_one_open` |
| RLS | Enabled on all 14 tables; 16 policies (see §4.8) |
| Realtime | `devices`, `device_state`, `alerts`, `transactions` added to the `supabase_realtime` publication |
| Timezone | All timestamps `timestamptz` (UTC). Reporting windows computed with `at time zone 'Asia/Manila'` |
| Migrations | 6 files, `0001`–`0006`, all written idempotently (`if not exists`, `drop policy if exists`, `create or replace`) |
| Generated types | **Not found in the codebase.** `AGENTS.md` §6 requires committed `supabase gen types typescript` output; no `database.types.ts` exists, and the front end instead uses hand-written camelCase types in `src/lib/mock/types.ts` |

### 2.4 Authentication and authorisation

| Concern | Implementation (as written in code) |
|---|---|
| Method | Email + password. The intended production provider is Supabase Auth (`signInWithPassword`); the implemented provider is a browser-local credential store |
| Sign-up | Disabled by design; no sign-up UI exists |
| Session storage | `localStorage` key `bb.auth.session.v1` holding `{userId, email, fullName, role, isActive, signedInAt, lastActiveAt}` |
| Session lifetime | 30 minutes of inactivity, checked every 15 s, refreshed at most every 15 s on `pointerdown`/`keydown`/`wheel`/`touchstart`; also checked on `visibilitychange` |
| Cross-tab behaviour | `storage` events on the session key synchronise sign-out across tabs |
| Role check (client) | `AuthProvider.isAdmin = session.role === 'admin' && session.isActive`; `RequireAuth` redirects signed-out users to `/login` and renders an "Access denied" page when the session is not an active admin |
| Role check (server) | `public.is_admin()` reads `profiles` for `auth.uid()` with `role='admin' and is_active`; used by every RLS policy and every `security definer` RPC |
| Password hashing (mock) | FNV-1a over the string `bb-mock::<password>`, rendered as 8 hex characters (`src/features/auth/authStore.ts`) |
| Password policy | Minimum 8 characters, enforced in the change-password and reset-password forms and in `AuthProvider.changePassword`; recommended as a Supabase project setting |
| Recovery | Mock: a 24-hex-character recovery token stored in `localStorage` under `bb.auth.recovery.v1`, valid 30 minutes. Production: Supabase email recovery (not implemented) |
| Protected routes | Everything under `/` (the whole `AppShell`) is wrapped in `RequireAuth`; `/login`, `/forgot-password`, `/reset-password` are wrapped in `RedirectIfSignedIn` |
| Inactivity message | Sign-out reason `inactivity` is stored under `bb.auth.signed-out-reason.v1` and shown once on the login page |

`AuthProvider.signIn` returns an error in non-mock mode (`"Supabase authentication is enabled in a later phase. Set VITE_DATA_MODE=mock."`), so no Supabase sign-in path exists yet even though the client is initialised.

### 2.5 Realtime

| Item | Detail |
|---|---|
| Publication | `supabase_realtime` receives `public.devices`, `public.device_state`, `public.alerts`, `public.transactions`, added defensively in `0002_rls.sql` (checks `pg_publication_tables` first) |
| RLS interaction | Realtime honours RLS, so a subscriber only receives rows its policies allow |
| Client subscription code | **Not found in the codebase.** No `supabase.channel(...)`, `.on('postgres_changes', ...)` or `.subscribe()` call exists |
| Live-update mechanism actually used | Component re-render on a timer: `useNow(5_000)` on the Overview recomputes online/offline and relative timestamps; `useNow(1_000)` in the shell drives the clock. Data changes propagate through `useSyncExternalStore` over the in-browser store |
| Polling fallback | **Not found in the codebase.** No 10 s polling exists; TanStack Query's `refetchOnReconnect` is configured but unused |
| Connection badge ("Live / Reconnecting / Polling") | **Not found in the codebase** (`docs/ASSUMPTIONS.md` §2 records that it was deliberately omitted from the header) |

### 2.6 Storage

**Not used.** No Supabase Storage bucket is defined or referenced; there is no `storage.from(...)` call, no file upload, no attachment or image storage anywhere in `src/` or `supabase/`. CSV exports are generated in memory and downloaded through a Blob URL (`src/lib/csv.ts`), never uploaded.

### 2.7 Hosting and deployment

| Item | State |
|---|---|
| Build output | Static SPA in `dist/` (`vite build`), entry `index.html`, single JS chunk, hashed assets |
| Hosting target | Vercel, Netlify or Cloudflare Pages — documented in `README.md` §9 |
| Hosting configuration files | **Not found in the codebase** (no `vercel.json`, `netlify.toml`, `_redirects`, or `public/` directory). The SPA rewrite must be configured manually |
| Backend hosting | Supabase (Postgres, Auth, Realtime, Edge Functions) |
| Environment injection | Build-time `VITE_*` variables; Edge Function secrets set with `supabase secrets set` |
| Deployment performed | **None.** `README.md` §6.5 states "Nothing has been deployed from this repository yet"; `docs/ASSUMPTIONS.md` §27 confirms the Edge Function has never been executed |
| CI/CD | **Not found in the codebase** — no workflow files, no pipeline scripts |

### 2.8 Dev tooling, tests, linting, package manager

| Concern | State |
|---|---|
| Package manager | npm, lockfile v3 (`package-lock.json`) |
| Node requirement | 20.19+ or 22.12+ (README; tested on 24.22.2 and 26.13.0) |
| Dev server | Vite on port **5173** (`vite.config.ts`), HMR |
| Type checking | `tsc -b` over project references (`tsconfig.app.json` covers `src`; `tsconfig.node.json` covers `vite.config.ts` and `tailwind.config.ts`) |
| Build script | `tsc -b && vite build` |
| Linting / formatting | **Not configured** — no ESLint, no Prettier, no Biome config or dependency |
| Test framework | **None** — no Vitest/Jest/Playwright, no `test` script, no test files. `test-cases/*.csv` are manual test-case spreadsheets, not automated tests |
| Type-check evidence | `build.log` shows a successful `tsc -b && vite build` (2 508 modules, 811.56 kB JS, 27.38 kB CSS, 5 m 18 s) with one chunk-size warning |
| Source style rule | Source files carry **no comments** (`docs/ASSUMPTIONS.md` §31), so there are no TODO/FIXME markers to report |
| Editor/OS ignores | `.gitignore` excludes `node_modules`, `dist`, `*.local`, `.env*` (except `.env.example`), `*.log`, editor folders, and Supabase CLI state |

### 2.9 Notable dependencies and their purpose

| Dependency | Version (installed) | Used for |
|---|---|---|
`react`, `react-dom` | 18.3.1 | UI runtime
`react-router-dom` | 6.30.6 | Browser routing, guards, navigation, 404
`@tanstack/react-query` | 5.107.1 | Server-state cache configured at app root (currently no queries)
`@supabase/supabase-js` | 2.119.0 | Supabase client factory (auth, PostgREST, RPC, realtime) — currently only instantiated on demand and never called by a page
`recharts` | 2.15.4 | Hourly activity bar chart
`lucide-react` | 0.540.0 | Icons for navigation, badges, cards
`zod` | 3.25.76 | Env validation, login/forgot-password forms, ingest envelope (Edge Function pins 3.23.8)
`date-fns` | 4.4.0 | Day/week boundaries, formatting
`date-fns-tz` | 3.2.0 | `Asia/Manila` conversion and display
`clsx` | 2.1.1 | Conditional class composition
`@fontsource-variable/inter` | 5.3.0 | Self-hosted variable font
`tailwindcss` | 3.4.19 | Utility CSS + design tokens
`autoprefixer`, `postcss` | 10.6.2, 8.5.32 | CSS pipeline
`vite`, `@vitejs/plugin-react` | 7.3.8, 5.2.0 | Dev server and production bundling
`typescript` | 5.9.3 | Strict type checking
`@types/node`, `@types/react`, `@types/react-dom` | 26.6.6, 18.3.31, 18.3.7 | Types for config files and React
`tsx` | 4.23.15 | Runs TypeScript files directly from the CLI (no build step)

---

## 3. Architecture and Data Flow

### 3.1 Two runtime modes

The application decides its data source at build time from `VITE_DATA_MODE` (`src/lib/env.ts`):

| Mode | Trigger | What happens |
|---|---|---|
`mock` | `VITE_DATA_MODE=mock`, or unset while Supabase URL/key are missing | Authentication uses the local credential store; all readings come from an in-browser data store persisted in `localStorage` under `bb.mock.db.v1`; no network calls at all |
`supabase` | `VITE_DATA_MODE=supabase`, or unset with both Supabase values present | The Supabase client would be available, **but no page uses it and `signIn` refuses to authenticate**. In practice this mode currently dead-ends at the login page |

The default resolution logic: an explicit `supabase` wins; an explicit `mock` wins; otherwise Supabase is chosen only if both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` parse as valid.

### 3.2 Component diagram

```
                          ┌──────────────────────────────────────────────┐
                          │              Browser (SPA)                   │
                          │                                              │
  localStorage            │  main.tsx                                    │
  ├ bb.auth.session.v1 ◄──┼── Providers                                  │
  ├ bb.auth.credentials  │     ├─ QueryClientProvider (configured,       │
  ├ bb.auth.recovery     │     │   no queries yet)                      │
  ├ bb.mock.db.v1     ◄──┼──   └─ AuthProvider ── RequireAuth ── AppShell │
  └ bb.auth.signed-out    │                          └─ pages          │
                          │  lib/supabase.ts ──► (client factory, unused) │
                          └───────────────┬──────────────────────────────┘
                                          │  (designed, not wired)
                                          │  anon key + RLS
                                          ▼
                          ┌──────────────────────────────────────────────┐
                          │                Supabase                      │
                          │  Auth (email/password, no sign-up)           │
                          │  PostgREST  ──► public schema (RLS on)       │
                          │  RPC        ──► reporting + admin functions  │
                          │  Realtime   ──► devices, device_state,       │
                          │                 alerts, transactions         │
                          └───────────────▲──────────────────────────────┘
                                          │ service role (RPC only)
                          ┌───────────────┴──────────────────────────────┐
                          │  Edge Function  POST /functions/v1/ingest    │
                          │  verify_jwt = false, Bearer bb_dev_<token>   │
                          └───────────────▲──────────────────────────────┘
                                          │ HTTPS, batches ≤ 100 events
                          ┌───────────────┴──────────────────────────────┐
                          │  Machine gateway (device token only)         │
                          └──────────────────────────────────────────────┘
```

### 3.3 How machine data reaches the dashboard

1. **Device → Edge Function.** The gateway sends
   `POST {SUPABASE_URL}/functions/v1/ingest` with `Authorization: Bearer bb_dev_<token>` and a JSON envelope:
   `{ device_code, sent_at?, events:[{ event_uid, type, occurred_at, txn_id?, data{} }] }`.
   Limits enforced in code: **≤ 100 events per request**, **≤ 256 KB body**, POST only.
2. **Authentication.** The function rejects non-POST (405), oversized bodies (413), missing/non-`bb_dev_` tokens (401). It looks up `devices` by `device_code`; unknown or inactive device → 401. It loads `device_credentials.token_hash`, SHA-256s the presented token and compares in constant time; mismatch → 401. Missing `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` → 500.
3. **Envelope validation.** Zod: `device_code` 1–64 chars, `sent_at` optional ISO datetime with offset, `events` 1–100 items, each with `event_uid` (1–128), one of the 12 known `type` values, ISO `occurred_at`, optional `txn_id`, `data` object defaulting to `{}`. Invalid envelope → `422` with Zod issues.
4. **Timestamp repair.** Events more than 5 minutes in the future are clamped to server "now" before the RPC (the SQL function also performs this check and records an `ingest_errors` row when it is the one that clamps).
5. **Database application.** The function calls `rpc('ingest_events', { p_device, p_events })` with a service-role client that never persists a session. One database call per request; each event is applied inside its own `BEGIN … EXCEPTION` block, so a bad event becomes a per-event rejection instead of failing the batch.
6. **Idempotency.** Every event is first inserted into `events` with `on conflict (device_id, event_uid) do nothing`. If nothing was inserted, the event is a duplicate: its `event_uid` is reported as a duplicate and no derived updates run.
7. **Derivation.** Heartbeats go to `heartbeats` and update `device_state`; level readings go to `level_readings` and update `device_state` only when newer than `levels_updated_at`; transaction events upsert `transactions` by `(device_id, txn_id)`; alert/sensor events insert `alerts`; `sms_result` updates the matching alert's SMS fields; `maintenance` inserts `maintenance_events` and auto-resolves related alerts.
8. **Liveness.** After the batch, `devices.last_seen_at = greatest(last_seen_at, received_at)` — deliberately based on `received_at`, so a backfilled batch still proves the device is reachable now and never moves liveness backwards.
9. **Response.** `200 { accepted:[uid], duplicates:[uid], rejected:[{event_uid,error}] }`. Every rejection is also written to `ingest_errors` with the raw event for debugging.
10. **Display.** The dashboard reads the persisted tables: directly for lists, and through SQL functions for every aggregate. Reads are filtered by RLS (`is_admin()`), so a non-admin session receives nothing even if it knows the URL.
11. **Liveness display.** The browser decides "Online" as `now - last_seen_at < offline_after_s` (90 s), re-evaluated every 5 s, so the UI flips to Offline without waiting for the server-side cron job.

### 3.4 What is actually wired today

| Link in the chain | Implemented | Notes |
|---|---|---|
| Machine → Edge Function | Yes (code) | Written, never deployed; no CORS headers (device-to-device traffic) |
| Edge Function → `ingest_events` | Yes (code) | Never executed; depends on migrations 0001/0002/0006 |
| `ingest_events` → tables | Yes (code) | See §4.6 for validation rules |
| Database → browser | **No** | No page issues a Supabase query; `getSupabase()` is unused |
| Browser → database writes | **No** | The four admin RPCs are never called by the UI |
| Realtime → browser | **No** | Publication exists; no subscription code |
| Browser → local store | Yes | `useSyncExternalStore` over `bb.mock.db.v1`, plus the same ingest rules re-implemented in TypeScript (`src/lib/mock/ingest.ts`) |

---

## 4. Database Details

### 4.1 Conventions

- All timestamps are `timestamptz` and stored in UTC.
- Local reporting windows use literal `Asia/Manila`, independent of `VITE_APP_TIMEZONE`.
- Percentages are `numeric(5,2)` with `check between 0 and 100`; volumes `numeric(8,1)`; weights `numeric(10,1)`; confidence `numeric(5,4)` constrained to 0…1.
- Natural/business keys are protected by unique constraints (`device_code`, `(device_id, event_uid)`, `(device_id, txn_id)`, `(device_id, occurred_at)` for heartbeats and level readings, `(device_id, alert_uid)`).
- Enum-like columns use `text` + `check` rather than PostgreSQL enums, so the vocabulary is visible in the DDL.

### 4.2 Tables

#### 4.2.1 `public.profiles` — administrator directory

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `uuid` | PK, `references auth.users(id) on delete cascade` | Same id as the Supabase Auth user |
`full_name` | `text` | nullable | Displayed in the account menu and account page |
`role` | `text` | `not null default 'admin'`, `check (role = 'admin')` | Only one role exists |
`is_active` | `boolean` | `not null default true` | False ⇒ `is_admin()` false ⇒ no access |
`created_at` | `timestamptz` | `not null default now()` | |

Purpose: the authorisation list. There is deliberately **no trigger that auto-creates a profile on sign-up**; an administrator must be inserted deliberately (`README.md` §6.3).

#### 4.2.2 `public.app_settings` — editable platform settings

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`key` | `text` | PK | `offline_after_s`, `heartbeat_s` |
`value` | `jsonb` | `not null` | Stored as JSON scalars, read with `#>> '{}'` |
`updated_at` | `timestamptz` | `not null default now()` | Maintained by trigger `app_settings_touch_updated_at` |

Seeded values: `offline_after_s = 90`, `heartbeat_s = 30`.

#### 4.2.3 `public.devices` — machine registry

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `uuid` | PK, `default gen_random_uuid()` | |
`device_code` | `text` | `not null unique` | e.g. `BB-001`; the code the machine sends |
`name` | `text` | `not null` | Editable from the dashboard |
`location` | `text` | nullable | Editable from the dashboard |
`phase` | `text` | `not null default 'lab'`, `check (phase in ('lab','pilot'))` | Copied onto each new transaction; editable |
`firmware_version` | `text` | nullable | Written by ingest on `boot`; not editable from the dashboard |
`last_seen_at` | `timestamptz` | nullable | `greatest()` of received timestamps; never moves backwards |
`is_active` | `boolean` | `not null default true` | Inactive devices are refused by ingest (401) |
`created_at` | `timestamptz` | `not null default now()` | |

#### 4.2.4 `public.device_credentials` — hashed device tokens

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`device_id` | `uuid` | PK, `references devices(id) on delete cascade` | One credential row per device |
`token_hash` | `text` | `not null` | SHA-256 hex of `bb_dev_<32 random bytes base64url>` |
`created_at` | `timestamptz` | `not null default now()` | |
`rotated_at` | `timestamptz` | nullable | Set when a token is replaced |

RLS is enabled with **no policies** and `revoke all ... from anon, authenticated`, so only the service role can read it.

#### 4.2.5 `public.device_state` — latest known state, one row per device

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`device_id` | `uuid` | PK, `references devices(id) on delete cascade` | |
`machine_state` | `text` | nullable | `idle`, `validating`, `awaiting_choice`, `dispensing`, `locked_low_jug`, `error` (validated in the app, not by a check constraint) |
`lockout_active` | `boolean` | `not null default false` | True when the machine refuses bottles because the jug is low |
`bin_level_pct` | `numeric(5,2)` | `check between 0 and 100` | **Estimated** level |
`jug_level_pct` | `numeric(5,2)` | `check between 0 and 100` | |
`bin_status` | `text` | `not null default 'unknown'`, `check in ('ok','full','unknown')` | |
`jug_status` | `text` | `not null default 'unknown'`, `check in ('ok','low','empty','unknown')` | |
`bin_bottle_count` | `int` | nullable | Bottles counted in the bin |
`bin_weight_g` | `numeric(10,1)` | nullable | Load-cell reading |
`jug_weight_g` | `numeric(10,1)` | nullable | Load-cell reading (≈ 1 g per mL) |
`wifi_rssi_dbm` | `int` | nullable | |
`gsm_rssi` | `int` | nullable | |
`queue_depth` | `int` | nullable | Events still queued on the device |
`uptime_s` | `bigint` | nullable | Seconds since boot |
`reported_config` | `jsonb` | nullable | `{credit_ml, idle_choose_s, idle_prompt_s, container_wait_s, jug_low_pct, bin_full_pct}` as reported by the machine |
`levels_updated_at` | `timestamptz` | nullable | Guards against an older level reading overwriting a newer one |
`updated_at` | `timestamptz` | `not null default now()` | Monotonic guard for heartbeat/state updates |

#### 4.2.6 `public.events` — append-only raw event log

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `bigint` | PK, `generated always as identity` | |
`device_id` | `uuid` | `not null`, `references devices(id) on delete cascade` | |
`event_uid` | `text` | `not null` | Idempotency key created by the sender |
`type` | `text` | `not null`, `check in ('boot','heartbeat','level_reading','bottle_validation','credit_cancelled','temperature_selected','dispense_completed','dispense_error','alert','sms_result','maintenance','sensor_error')` | |
`txn_id` | `text` | nullable | Required for the five transaction event types (enforced in `ingest_events`) |
`occurred_at` | `timestamptz` | `not null` | Machine-stamped |
`received_at` | `timestamptz` | `not null default now()` | Server-stamped |
`payload` | `jsonb` | `not null` | The event's `data` object |
| | | `unique (device_id, event_uid)` | Makes replay a no-op |

Table comment: *"Append-only raw device event log; idempotency key is (device_id, event_uid)."*

#### 4.2.7 `public.heartbeats`

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `bigint` | PK identity | |
`device_id` | `uuid` | `not null`, FK cascade | |
`occurred_at` | `timestamptz` | `not null` | Used for machine uptime |
`received_at` | `timestamptz` | `not null default now()` | Used for connectivity uptime and ingest delay |
`uptime_s` | `bigint` | nullable | |
`wifi_rssi_dbm` | `int` | nullable | |
`gsm_rssi` | `int` | nullable | |
`queue_depth` | `int` | nullable | |
`network_latency_ms` | `int` | nullable | Previous upload's round trip |
| | | `unique (device_id, occurred_at)` | Duplicate heartbeats are ignored |

#### 4.2.8 `public.level_readings`

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `bigint` | PK identity | |
`device_id` | `uuid` | `not null`, FK cascade | |
`occurred_at` | `timestamptz` | `not null` | |
`bin_level_pct` | `numeric(5,2)` | nullable | Clamped to 0–100 before insert |
`jug_level_pct` | `numeric(5,2)` | nullable | Clamped to 0–100 before insert |
`bin_bottle_count` | `int` | nullable | |
`bin_weight_g` | `numeric(10,1)` | nullable | |
`jug_weight_g` | `numeric(10,1)` | nullable | |
`was_clamped` | `boolean` | `not null default false` | Data-quality flag; **never displayed in the UI today** |
| | | `unique (device_id, occurred_at)` | |

#### 4.2.9 `public.transactions` — one row per bottle submission attempt

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `uuid` | PK, `default gen_random_uuid()` | |
`device_id` | `uuid` | `not null`, FK cascade | |
`txn_id` | `text` | `not null` | Machine-generated, unique per device |
`phase` | `text` | `not null`, `check in ('lab','pilot')` | Copied from `devices.phase` at row creation |
`started_at` | `timestamptz` | `not null` | `least()` of the transaction's event timestamps |
`validation_result` | `text` | `check in ('accepted','rejected')` | |
`reject_reason` | `text` | `check in ('non_pet','liquid_inside','other')` | |
`detection_class` | `text` | nullable | Free text from the machine's classifier |
`detection_confidence` | `numeric(5,4)` | `check between 0 and 1` | |
`weight_g` | `numeric(8,2)` | nullable | |
`validation_latency_ms` | `int` | `check >= 0` | Measured on the machine |
`credit_ml` | `int` | nullable | Credit granted (default 150 mL) |
`temperature` | `text` | `check in ('room','cold')` | |
`dispensed_ml` | `numeric(8,1)` | nullable | Flow-sensor volume |
`dispense_duration_ms` | `int` | nullable | |
`final_status` | `text` | `not null default 'in_progress'`, `check in ('in_progress','rejected','completed','cancelled_user','cancelled_timeout','cancelled_other','dispense_error')` | |
`completed_at` | `timestamptz` | nullable | |
`expected_outcome` | `text` | `check in ('accept','reject_non_pet','reject_liquid','reject_other')` | Ground truth, written only by `label_transaction` |
`measured_ml` | `numeric(8,1)` | nullable | Ground-truth volume from a graduated cylinder |
`lab_note` | `text` | nullable | |
`labelled_by` | `uuid` | `references auth.users(id)` | |
`labelled_at` | `timestamptz` | nullable | |
| | | `unique (device_id, txn_id)` | Upsert target |

Column comment: *"Ground truth volume from a graduated cylinder, entered during lab testing."*

#### 4.2.10 `public.alerts`

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `uuid` | PK, `default gen_random_uuid()` | |
`device_id` | `uuid` | `not null`, FK cascade | |
`alert_uid` | `text` | `not null` | The originating `event_uid`, or `srv-offline-<epoch>` for server-created alerts |
`type` | `text` | `not null`, `check in ('jug_low','jug_empty','bin_full','device_offline','sensor_error')` | |
`severity` | `text` | `not null`, `check in ('info','warning','critical')` | |
`message` | `text` | nullable | Human-readable, produced by the device or the server |
`details` | `jsonb` | nullable | e.g. `{"sensor":"bin_load_cell"}` |
`occurred_at` | `timestamptz` | `not null` | When the condition began |
`sms_status` | `text` | `not null default 'pending'`, `check in ('pending','sent','failed','not_applicable')` | |
`sms_sent_at` | `timestamptz` | nullable | |
`acknowledged_by` | `uuid` | `references auth.users(id)` | |
`acknowledged_at` | `timestamptz` | nullable | |
`ack_note` | `text` | nullable | |
`resolved_at` | `timestamptz` | nullable | |
`resolved_by` | `text` | `check in ('maintenance_event','heartbeat','level_recovered','manual')` | |
| | | `unique (device_id, alert_uid)` | Idempotent alert creation |

#### 4.2.11 `public.maintenance_events`

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `bigint` | PK identity | |
`device_id` | `uuid` | `not null`, FK cascade | |
`event_uid` | `text` | `not null` | |
`kind` | `text` | `not null`, `check in ('bin_emptied','jug_replaced')` | |
`occurred_at` | `timestamptz` | `not null` | |
`level_before_pct` | `numeric(5,2)` | nullable | |
`level_after_pct` | `numeric(5,2)` | nullable | |
`bottle_count_before` | `int` | nullable | Used for "bottles collected per emptying cycle" |
`note` | `text` | nullable | Written only by `add_maintenance_note` |
| | | `unique (device_id, event_uid)` | |

#### 4.2.12 `public.lab_alert_trials` — manual alert/SMS accuracy log

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `uuid` | PK, `default gen_random_uuid()` | |
`device_id` | `uuid` | `not null`, FK cascade | |
`trial_at` | `timestamptz` | `not null default now()` | |
`expected_alert` | `text` | `not null`, `check in ('jug_low','jug_empty','bin_full','device_offline','sensor_error')` | |
`alert_received` | `boolean` | `not null` | |
`sms_received` | `boolean` | nullable | |
`note` | `text` | nullable | |
`created_by` | `uuid` | `references auth.users(id)` | |

Admins insert these rows directly (`insert` policy), which is the documented deviation in `docs/ASSUMPTIONS.md` §15.

#### 4.2.13 `public.ingest_errors` — rejected and repaired device events

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `bigint` | PK identity | |
`device_id` | `uuid` | `references devices(id) on delete set null` | Nullable so credentials/device problems can still be logged |
`received_at` | `timestamptz` | `not null default now()` | |
`event_uid` | `text` | nullable | Null when the uid itself was missing |
`error` | `text` | `not null` | SQL error text or data-quality warning |
`raw` | `jsonb` | nullable | The offending event |

#### 4.2.14 `public.audit_log` — administrative action trail

| Column | Type | Constraints / default | Notes |
|---|---|---|---|
`id` | `bigint` | PK identity | |
`at` | `timestamptz` | `not null default now()` | |
`actor` | `uuid` | `references auth.users(id)` | |
`action` | `text` | `not null` | `alert_ack`, `txn_label`, `maintenance_note`, `export`, `token_rotate`, `settings_update`, `device_update` (free text; no check constraint) |
`target` | `text` | nullable | Alert id, transaction id, dataset name, … |
`meta` | `jsonb` | nullable | Context (note, expected outcome, measured mL, row count, …) |

### 4.3 Relationships

```
auth.users 1 ──< profiles            (id = id, cascade delete)
auth.users 1 ──< alerts.acknowledged_by / transactions.labelled_by / audit_log.actor
auth.users 1 ──< lab_alert_trials.created_by

devices 1 ──1  device_credentials    (device_id PK, cascade)
devices 1 ──1  device_state          (device_id PK, cascade)
devices 1 ──<  events                (device_id, cascade)
devices 1 ──<  heartbeats            (device_id, cascade)
devices 1 ──<  level_readings        (device_id, cascade)
devices 1 ──<  transactions          (device_id, cascade)
devices 1 ──<  alerts                (device_id, cascade)
devices 1 ──<  maintenance_events    (device_id, cascade)
devices 1 ──<  lab_alert_trials      (device_id, cascade)

transactions (device_id, txn_id)  ←→  events (device_id, txn_id)   [logical, no FK]
alerts        (device_id, alert_uid) ←→ events (device_id, event_uid) [logical, no FK]
```

Deleting a device cascades to everything it produced; `ingest_errors` keeps the row but nulls `device_id` (audit-safe).

### 4.4 Indexes

| Index | Definition | Purpose |
|---|---|---|
`profiles_pkey` | PK `(id)` | |
`app_settings_pkey` | PK `(key)` | |
`devices_pkey` / `devices_device_code_key` | PK `(id)` / unique `(device_code)` | Ingest lookup by code |
`device_credentials_pkey` | PK `(device_id)` | |
`device_state_pkey` | PK `(device_id)` | |
`events_pkey` | PK `(id)` | |
`events_device_occurred_idx` | `(device_id, occurred_at desc)` | Timelines, export ordering |
`events_device_txn_idx` | `(device_id, txn_id) where txn_id is not null` | Transaction timeline drawer |
`events_device_id_event_uid_key` | unique `(device_id, event_uid)` | Idempotency |
`heartbeats_device_id_occurred_at_key` | unique `(device_id, occurred_at)` | Duplicate suppression |
`level_readings_device_occurred_idx` | `(device_id, occurred_at desc)` | Level history, export |
`level_readings_device_id_occurred_at_key` | unique `(device_id, occurred_at)` | Duplicate suppression |
`transactions_device_started_idx` | `(device_id, started_at desc)` | Paginated table, analytics |
`transactions_device_status_idx` | `(device_id, final_status)` | Status filtering |
`transactions_device_validation_idx` | `(device_id, validation_result, reject_reason)` | Rejection analytics |
`transactions_device_id_txn_id_key` | unique `(device_id, txn_id)` | Upsert target |
`alerts_one_open` | unique `(device_id, type, coalesce(details->>'sensor','')) where resolved_at is null` | Prevents alert storms; one open alert per device+type+sensor |
`alerts_device_occurred_idx` | `(device_id, occurred_at desc)` | Alert list |
`alerts_device_id_alert_uid_key` | unique `(device_id, alert_uid)` | Idempotent alert creation |
`maintenance_events_device_id_event_uid_key` | unique `(device_id, event_uid)` | |
`lab_alert_trials_pkey` | PK `(id)` | |
`ingest_errors_pkey` | PK `(id)` | |
`audit_log_pkey` | PK `(id)` | |

### 4.5 Views

**None.** `docs/ASSUMPTIONS.md` §7 records the decision: all aggregation is expressed as `security invoker` functions, which get the same RLS behaviour as views created `with (security_invoker = true)`. Any future view must be created with that option.

### 4.6 Functions

#### 4.6.1 Helper and admin RPCs (`0001`, `0002`)

| Function | Signature | Security | Behaviour |
|---|---|---|---|
`is_admin()` | `() returns boolean` | `stable security definer`, `search_path=public` | `exists (select 1 from profiles where id = auth.uid() and role='admin' and is_active)` |
`acknowledge_alert(p_alert uuid, p_note text default null)` | returns `public.alerts` | `security definer` | Raises `forbidden` (42501) if not admin; sets `acknowledged_by/at` and keeps an existing note when the new one is blank; raises `alert not found` (P0002); writes `audit_log(action='alert_ack', target=p_alert, meta={note})`; returns the updated row |
`label_transaction(p_txn uuid, p_expected text, p_measured_ml numeric default null, p_note text default null)` | returns `public.transactions` | `security definer` | Admin check; rejects an unknown `expected` value (22023) and a negative measured volume (22023); sets `expected_outcome`, `measured_ml`, `lab_note`, `labelled_by=auth.uid()`, `labelled_at=now()`; writes `audit_log(action='txn_label', meta={expected_outcome, measured_ml, note})` |
`add_maintenance_note(p_id bigint, p_note text)` | returns `public.maintenance_events` | `security definer` | Admin check; sets `note`; writes `audit_log(action='maintenance_note')` |
`log_export(p_dataset text, p_from timestamptz, p_to timestamptz, p_rows int)` | `returns void` | `security definer` | Admin check; writes `audit_log(action='export', target=p_dataset, meta={from,to,rows})` |

All four RPCs revoke `execute` from `public, anon` and grant it to `authenticated`; each re-checks `is_admin()` because `security definer` bypasses RLS.

#### 4.6.2 Reporting functions (`0003`) — all `stable security invoker`

| Function | Parameters (defaults) | Returns |
|---|---|---|
`dashboard_kpis` | `p_device uuid, p_phase text default null` | `tx_today, tx_week, tx_total, accepted_total, rejected_total, rej_non_pet, rej_liquid, rej_other, completed_total, water_dispensed_ml` — "today" = since 00:00 Asia/Manila, "week" = since Monday 00:00 Asia/Manila, computed from `now()` |
`daily_summary` | `p_device, p_from, p_to, p_phase` | Per local day: `day, tx_count, accepted, rejected, rej_non_pet, rej_liquid, rej_other, dispensed_ml, room_count, cold_count`; the day series is generated so empty days appear as zero rows |
`hourly_distribution` | `p_device, p_from, p_to, p_phase` | `hour` 0–23 (Asia/Manila) and `tx_count` |
`rejection_reasons` | `p_device, p_from, p_to, p_phase` | `reason` (`non_pet`,`liquid_inside`,`other`), `reason_count`, `share` (percent, `null` when there are no rejections) |
`temperature_counts` | `p_device, p_from, p_to, p_phase` | `room`, `cold` |
`latency_series` | `p_device, p_from, p_to, p_phase, p_bucket 'day'` | Per hour/day bucket: `bucket_start, p50_ms, p95_ms, max_ms, n` |
`latency_overall` | `p_device, p_from, p_to, p_phase` | `avg_ms, p50_ms, p95_ms, max_ms, n` |
`device_uptime` | `p_device, p_from, p_to, p_gap_s default 90` | `machine_uptime_pct, machine_downtime_s, machine_outage_count, connectivity_uptime_pct, connectivity_downtime_s, connectivity_outage_count`. Machine uptime uses `occurred_at` (backfilled heartbeats count), connectivity uses `received_at`. Returns all-NULL when the window is invalid or has no heartbeats — never 0 % or 100 % |
`outages` | `p_device, p_from, p_to, p_gap_s default 90` | `started_at, ended_at, duration_s` for each gap greater than the threshold, with sentinels at the window edges |
`ingest_delay_stats` | `p_device, p_from, p_to` | `p50_s, p95_s, max_s, n` of `received_at - occurred_at` for heartbeats |
`lab_metrics` | `p_device, p_from, p_to, p_phase` | A single `jsonb` document: `n_labelled`, `n_window`, `accuracy`, `confusion[]` (`expected`,`actual`,`count`), `per_class[]` (`outcome`,`expected_n`,`predicted_n`,`correct_n`,`precision`,`recall`), `liquid_rejection_rate` + `liquid_n`, `non_pet_rejection_rate` + `non_pet_n`, `false_accept_rate` + `false_accept_n`, `false_reject_rate` + `false_reject_n`, `dispensing_credit_vs_measured` and `dispensing_flow_vs_measured` (each `n, mae_ml, mean_pct_error, stddev_ml`), `latency` (`n, avg_ms, p50_ms, p95_ms`), `alert_trials[]` (`expected_alert`, `trials`, `alert_received_rate`, `sms_received_rate`) |

Every metric carries its own `n` and returns `null` instead of dividing by zero. Precision/recall are computed per outcome class; only rows with both `expected_outcome` and a derivable `actual_outcome` are used.

#### 4.6.3 Ingest function (`0006`)

`public.ingest_events(p_device uuid, p_events jsonb) returns jsonb` — `security definer`, `search_path=public`, execute revoked from `public, anon, authenticated` (service role only).

Behaviour:

1. Validates `p_device` (unknown device → `P0002`) and that `p_events` is a JSON array (`22023`).
2. Iterates events; more than 100 raises "more than 100 events in one request".
3. Per event, inside an exception block: requires `event_uid`, a known `type`, and a parseable `occurred_at`; clamps events more than 5 minutes in the future to `now()` and records an `ingest_errors` row describing the clamp.
4. Inserts into `events` with `on conflict do nothing`; a conflict appends to `duplicates` and skips all derived work.
5. Requires `txn_id` for `bottle_validation`, `temperature_selected`, `dispense_completed`, `dispense_error`, `credit_cancelled` (after the event insert, so the exception rolls the insert back).
6. `bottle_validation` validation: `result` must be `accepted|rejected`; a rejection must carry a `reject_reason` (`non_pet|liquid_inside|other`); an acceptance must not; `validation_latency_ms` must not be negative; `detection_confidence` must be 0…1.
7. `level_reading` validation: values outside −50…150 are rejected; values inside that band but outside 0…100 are clamped and `was_clamped` is set.
8. `alert` requires a known `alert_type`; `maintenance` requires `kind in ('bin_emptied','jug_replaced')`.
9. Applies the event (see the table below), appends the uid to `accepted`, and on any SQL error writes `ingest_errors` and appends to `rejected`.
10. After the loop, re-applies any `sms_result` events whose alert still has `sms_status='pending'` (handles SMS results that arrived before their alert), then sets `devices.last_seen_at`.
11. Returns `{ accepted: [...], duplicates: [...], rejected: [{event_uid, error}] }`.

Event application rules:

| `type` | Effect |
|---|---|
`boot` | Sets `devices.firmware_version`, stores `data.config` into `device_state.reported_config`, advances `updated_at` monotonically |
`heartbeat` | Inserts `heartbeats` (unique per `occurred_at`), updates `device_state` machine state / lockout / signal / queue / uptime when newer, resolves any open `device_offline` alert with `resolved_by='heartbeat'` |
`level_reading` | Inserts `level_readings`; if newer than `levels_updated_at`, updates bin/jug percentage, counts and weights, derives `bin_status` (≥ `bin_full_pct` ⇒ `full`), `jug_status` (≤ 0 ⇒ `empty`, ≤ `jug_low_pct` ⇒ `low`) and `lockout_active`; auto-resolves `jug_low`/`jug_empty` when the jug rises more than 10 points above the low threshold, and `bin_full` when the bin falls below the full threshold |
`bottle_validation` | Upserts the transaction with result, reason, class, confidence, weight, latency and credit; sets `final_status='rejected'` for rejections |
`temperature_selected` | Upserts the transaction and sets `temperature` |
`dispense_completed` | Upserts the transaction, sets `dispensed_ml`, `dispense_duration_ms`, `temperature`, `final_status='completed'`, `completed_at` |
`dispense_error` | Upserts the transaction and sets `final_status='dispense_error'` |
`credit_cancelled` | Maps `cause`: `user`→`cancelled_user`, `idle_timeout`/`container_timeout`→`cancelled_timeout`, anything else→`cancelled_other` |
`alert` | Inserts an alert with `alert_uid = event_uid`, severity (default `warning`), message, details, SMS status (default `pending`) |
`sensor_error` | Inserts a `sensor_error` alert with `details = {sensor, code}`; a code of `ok` creates it already resolved (`resolved_by='manual'`) |
`sms_result` | Updates the matching alert's `sms_status`/`sms_sent_at` |
`maintenance` | Inserts `maintenance_events`; `jug_replaced` resolves `jug_low`/`jug_empty` and resets jug status/lockout; `bin_emptied` resolves `bin_full` and resets bin status and bottle count |

Terminal-state handling: once a transaction is in `rejected`, `completed`, `cancelled_*` or `dispense_error`, a later event wins only when it is newer than the stored `completed_at` (or `started_at`). `started_at` is always the earliest event timestamp seen.

#### 4.6.4 Scheduled function (`0004`)

`public.mark_offline_devices() returns int` — `security definer`, execute revoked from `public, anon, authenticated`; invoked by `pg_cron`.

- Reads `offline_after_s` from `app_settings` (default 90, tolerant of a missing or malformed row).
- For every active device with `last_seen_at` older than the threshold and no open `device_offline` alert, inserts one alert with `severity='critical'`, `sms_status='not_applicable'`, `alert_uid='srv-offline-<epoch>'`, and `occurred_at = last_seen_at + offline_after_s` (the moment it went offline, not the moment the job ran).
- Devices that have never been seen (`last_seen_at is null`) never produce an offline alert.
- Returns the number of inserted alerts (via `get diagnostics row_count`).

### 4.7 Triggers

| Trigger | Table / timing | Function | Effect |
|---|---|---|---|
`devices_guard_admin_update` | `before update for each row` on `devices` | `public.devices_guard_admin_update()` (`security definer`) | When a user JWT is present (`auth.uid() is not null`) it rejects any change to `id`, `device_code`, `firmware_version`, `last_seen_at` or `created_at` with SQLSTATE 42501; only `name`, `location`, `phase`, `is_active` may be edited from the dashboard. Service-role calls (ingest) are exempt |
`app_settings_touch_updated_at` | `before update for each row` on `app_settings` | `public.app_settings_touch_updated_at()` | Sets `new.updated_at = now()` |

### 4.8 Row Level Security policies

RLS is enabled on all 14 tables. Sixteen policies exist:

| Table | Policy | Command | Role | Predicate |
|---|---|---|---|---|
`profiles` | admins can read profiles | SELECT | `authenticated` | `is_admin()` |
`app_settings` | admins can read app settings | SELECT | `authenticated` | `is_admin()` |
`app_settings` | admins can update app settings | UPDATE | `authenticated` | `is_admin()` using + with check |
`devices` | admins can read devices | SELECT | `authenticated` | `is_admin()` |
`devices` | admins can update devices | UPDATE | `authenticated` | `is_admin()` using + with check, additionally column-limited by the trigger |
`device_state` | admins can read device state | SELECT | `authenticated` | `is_admin()` |
`events` | admins can read events | SELECT | `authenticated` | `is_admin()` |
`heartbeats` | admins can read heartbeats | SELECT | `authenticated` | `is_admin()` |
`level_readings` | admins can read level readings | SELECT | `authenticated` | `is_admin()` |
`transactions` | admins can read transactions | SELECT | `authenticated` | `is_admin()` |
`alerts` | admins can read alerts | SELECT | `authenticated` | `is_admin()` |
`maintenance_events` | admins can read maintenance events | SELECT | `authenticated` | `is_admin()` |
`lab_alert_trials` | admins can read lab alert trials | SELECT | `authenticated` | `is_admin()` |
`lab_alert_trials` | admins can insert lab alert trials | INSERT | `authenticated` | `is_admin()` with check |
`ingest_errors` | admins can read ingest errors | SELECT | `authenticated` | `is_admin()` |
`audit_log` | admins can read audit log | SELECT | `authenticated` | `is_admin()` |
`device_credentials` | *(none)* | — | — | RLS on, no policy, `revoke all` from `anon, authenticated` ⇒ invisible to every client |

Rules that follow from this:

- `anon` has **no** policy on any table, so an unauthenticated request returns zero rows from PostgREST.
- No client INSERT/UPDATE/DELETE policy exists on `events`, `heartbeats`, `level_readings`, `transactions`, `alerts`, `maintenance_events`, `device_state`, `ingest_errors`, `audit_log`, `profiles`. Those tables are written only by the service role and by the `security definer` RPCs.
- `revoke insert, update, delete` is applied to the device-written tables for `anon, authenticated` as defence in depth, then `insert` is re-granted on `lab_alert_trials`.
- Function grants: the four admin RPCs and the reporting functions are granted to `authenticated`; `ingest_events`, `mark_offline_devices` and (implicitly) nothing else are reachable only by the service role.

> **Important:** as written, `0002_rls.sql` cannot be executed — see §10.1. None of the policies above exist in any database today.

### 4.9 Realtime publication

`0002_rls.sql` closes with a `do` block that checks `pg_publication_tables` and adds `devices`, `device_state`, `alerts`, `transactions` to `supabase_realtime` when the publication exists. The guard makes re-running the migration safe. No client code consumes these streams (§2.5).

### 4.10 Seed data (`0005_seed.sql`)

| Object | Seeded value |
|---|---|
`app_settings` | `offline_after_s = 90`, `heartbeat_s = 30` (JSON numbers; `on conflict do nothing`) |
`devices` | one row: `device_code='BB-001'`, `name='Bote-Bayad prototype'`, `location='PUP Parañaque'`, `phase='lab'` |
`device_state` | one blank state row for `BB-001` (all levels null, statuses `unknown`/`ok`, config null) |

Not seeded: `profiles` (the first admin is created manually), `device_credentials` (token generated by hand), and every transactional table. `docs/ASSUMPTIONS.md` §17 records that the seeded name/location are editable from the Devices page.

### 4.11 Migration files and execution order

| File | Contents | Idempotent | Parses cleanly |
|---|---|---|---|
`0001_schema.sql` | Extensions, all 14 tables, indexes, `is_admin()`, three `comment on` statements | Yes (`if not exists`) | Yes |
`0002_rls.sql` | RLS enablement, 16 policies, 2 triggers + functions, grants/revokes, 4 admin RPCs, realtime publication | Yes (`drop policy if exists`, `create or replace`) | **No — lines 99–101 open a comment block with `*` instead of `/*`** |
`0003_functions.sql` | 11 reporting functions + grants | Yes (`create or replace`) | Yes |
`0004_cron.sql` | `pg_cron` extension, `mark_offline_devices()`, conditional cron schedule, notice when `pg_cron` is unavailable | Yes (unschedules before scheduling) | Yes |
`0005_seed.sql` | Settings, device `BB-001`, state row | Yes (`on conflict do nothing`) | Yes |
`0006_ingest_events.sql` | `ingest_events(uuid, jsonb)` + comment + revoke | Yes (`create or replace`) | Yes |

Documented order (`README.md` §6.1): run `0001` → `0002` → `0003` → `0004` → `0005` → `0006` in the SQL Editor, with `pg_cron` enabled before `0004`, and `0006` before deploying the Edge Function.

---

## 5. Pages and Routes

### 5.1 Route map

| Path | Page | Guard | Page component | Renders content today |
|---|---|---|---|---|
`/login` | Sign in | `RedirectIfSignedIn` | `src/features/auth/LoginPage.tsx` | Yes |
`/forgot-password` | Request recovery link | `RedirectIfSignedIn` | `src/features/auth/ForgotPasswordPage.tsx` | Yes |
`/reset-password` | Set a new password | `RedirectIfSignedIn` | `src/features/auth/ResetPasswordPage.tsx` | Yes |
`/` | Overview | `RequireAuth` → `AppShell` | `src/features/overview/OverviewPage.tsx` | Yes |
`/transactions` | Transactions | as above | `src/features/transactions/TransactionsPage.tsx` | **No — returns `null`** |
`/alerts` | Alerts | as above | `src/features/alerts/AlertsPage.tsx` | **No — returns `null`** |
`/analytics` | Analytics | as above | `src/features/analytics/AnalyticsPage.tsx` | **No — returns `null`** |
`/health` | System Health | as above | `src/features/health/SystemHealthPage.tsx` | **No — returns `null`** |
`/maintenance` | Maintenance | as above | `src/features/maintenance/MaintenancePage.tsx` | **No — returns `null`** |
`/lab-testing` | Lab Testing | as above | `src/features/labtest/LabTestingPage.tsx` | **No — returns `null`** |
`/export` | Export | as above | `src/features/export/ExportPage.tsx` | **No — returns `null`** |
`/devices` | Devices | as above | `src/features/devices/DevicesPage.tsx` | **No — returns `null`** |
`/settings` | Settings | as above | `src/features/settings/SettingsPage.tsx` | **No — returns `null`** |
`/help` | Help | as above | `src/features/help/HelpPage.tsx` | **No — returns `null`** |
`/account` | My Account | as above | `src/features/auth/AccountPage.tsx` | Yes |
`*` | Not found | none | `src/app/NotFoundPage.tsx` | Yes |
| *(in-page)* | Access denied | inside `RequireAuth` | `AccessDeniedPage` in `src/features/auth/RequireAuth.tsx` | Yes, when the session is not an active admin |

Note: `src/app/router.tsx` also declares a further internal route that is outside the scope of this document and is therefore not listed here.

The sidebar (`src/app/nav.ts`) exposes exactly these destinations: Overview, Transactions, Alerts, Analytics, System Health, Maintenance, Lab Testing, Export, Devices, plus a footer group with Settings and Help. `/account` is reachable only from the account menu.

### 5.2 Global shell (`AppShell`)

**Purpose:** permanent chrome around every authenticated page.

**Access:** any signed-in, active admin.

**Route scope:** the `/` layout route; wraps all children through `<Outlet />`.

What it shows:

| Element | Detail | Source |
|---|---|---|
| Viewport notice | Full-screen overlay below 1024 px: monitor icon, "Wider screen needed", "Please use a laptop or desktop screen for the dashboard." | `AppShell.tsx` (`lg:hidden` fixed overlay) |
| Sidebar | Frosted panel, **248 px** at ≥1280 px, **72 px** icon rail from 1024–1279 px; brand mark + wordmark at the top; nine main nav items with Lucide icons; a 3 px left indicator and blue-tinted background on the active item; tooltips (`title`) when collapsed | `nav.ts`, `BrandMark.tsx` |
| Support nav | Settings and Help pinned to the bottom of the sidebar, above a hairline | `nav.ts` `FOOTER_NAV_ITEMS` |
| Top bar | Sticky, 72 px, frosted, hairline; gradient page title taken from the active nav item; live clock line `EEEE, MMMM d, yyyy · h:mm:ss a` in Asia/Manila, refreshed every second | `formatClockLine`, `useNow(1_000)` |
| Account menu | 40 px initials avatar + chevron; opens a 240 px menu with name, email, "Admin" badge, "My Account" link and "Logout" | `AccountMenu.tsx` |
| Content area | Centred, `max-width: 1440px`, 24 px horizontal padding (32 px at ≥1280 px), 20 px gaps between cards | `AppShell.tsx` |

Actions: navigate to any sidebar destination, open/close the account menu (click outside or `Esc` closes it), open `/account`, log out.

States/realtime: no loading, empty or error state (the shell always renders). The clock and every `useNow` consumer re-render once per second.

**Completion:** Done. Present and working in the built app for all widths ≥1024 px.

**Deviations from `DASHBOARD_SPEC.md` §3** (recorded in `docs/ASSUMPTIONS.md` §2 and §30): the top bar has no device selector, no phase filter (All/Lab/Pilot) and no connection badge (Live/Reconnecting/Polling); there is no global offline banner in the shell (the Overview renders its own); the sidebar does not become a bottom tab bar on mobile, and there is no global toast region.

### 5.3 `/login` — Sign in

**Purpose:** authenticate an administrator.

**Access:** anonymous; a signed-in session is redirected to `/`.

**Component:** `src/features/auth/LoginPage.tsx`.

What it shows:

| Element | Detail |
|---|---|
| Background | Full-viewport page gradient plus two blurred orbs (blue-300, aqua-200 at 40 %) |
| Card | 420 px frosted card, 24 px radius, 40 px padding |
| Branding | Logo mark, "Bote-Bayad Admin", subtitle "Remote vending machine monitoring" |
| Notice (conditional) | Info panel: "You were signed out after N minutes of inactivity." when the stored sign-out reason is `inactivity`, or "Your password was updated. Sign in with the new password." when the URL has `?reset=1` |
| Email field | Labelled, `type=email`, `autocomplete=username`, placeholder `admin@example.com`, autofocus, inline Zod error |
| Password field | Labelled, `type=password` with a Show/Hide toggle (`aria-pressed`, `aria-label`), `autocomplete=current-password`, inline error |
| Form error | Red panel with alert icon and the message (generic: "Incorrect email or password.") |
| Submit | Full-width primary "Sign in" button; shows an inline spinner and stays disabled while pending |
| Footer links | "Forgot password?" and the muted text "Administrator access only" |
| Configuration warning | When not in mock mode and Supabase env values are invalid: amber panel "Supabase is not configured yet" listing the Zod issues |

Actions: submit the form; toggle password visibility; navigate to `/forgot-password`. On success the page calls `clearSignOutReason()` and navigates to the originally requested path (`location.state.from`) or `/`.

States: idle, field errors, pending (350 ms artificial delay), form error, success (redirect). No realtime behaviour.

**Completion: Partial.** The full form, validation, error handling and redirect work against the in-browser credential store. In `supabase` mode `signIn` returns "Supabase authentication is enabled in a later phase", so password sign-in against Supabase Auth is not implemented.

### 5.4 `/forgot-password` — Request a recovery link

**Purpose:** start password recovery without revealing whether an email exists.

**Access:** anonymous.

**Component:** `src/features/auth/ForgotPasswordPage.tsx`.

What it shows / does:

- 460 px frosted card with logo and "Reset your password".
- Email field with Zod validation and inline error; helper text explaining the generic response.
- "Send recovery link" primary button with spinner and a 400 ms artificial delay.
- On submit the page **always** shows: "If `<email>` belongs to an admin account, a recovery link is on its way. The link expires in 30 minutes."
- In mock mode only, when the email matches the stored credential, it also renders an "Open reset form" button linking to `/reset-password?token=<token>` (the mock "email").
- "Back to sign in" link.

States: idle, invalid email, pending, sent. No realtime.

**Completion: Partial.** The flow works end-to-end inside the browser. No email is sent, no Supabase `resetPasswordForEmail` call exists.

### 5.5 `/reset-password` — Set a new password

**Purpose:** complete recovery by choosing a new password.

**Access:** anonymous.

**Component:** `src/features/auth/ResetPasswordPage.tsx`.

What it shows / does:

- Reads `?token=` from the URL.
- If the token is missing (mock mode), shows a red "No recovery token in this link" panel with a "Request a new link" button.
- Otherwise: explanation text, "New password" and "Confirm new password" fields, and an "Update password" button.
- Validation: at least 8 characters, both values equal, token valid and not expired (30 min). Invalid/expired token → "This recovery link is invalid or has expired. Request a new one."
- On success: stores the new password hash, clears any session, navigates to `/login?reset=1`.
- "Back to sign in" link.

**Completion: Partial.** Mock-only; no Supabase recovery-token exchange is implemented.

### 5.6 `/` — Overview

**Purpose:** the operational cockpit — one screen that answers "is the machine healthy, how full is the bin, how much water is left, what happened today, and is anything wrong right now".

**Access:** signed-in active admin only (`RequireAuth`). A non-admin session sees the Access denied page instead.

**Component:** `src/features/overview/OverviewPage.tsx` plus `MachineStatusCard`, `OpenAlertsCard`, `RecentTransactionsCard`, `ActivityChart`.

Data sources (all from the in-browser store via `src/lib/mock/queries.ts`):

| Query | Function | Returns |
|---|---|---|
Device + state | `db.devices.find(MOCK_DEVICE_ID)`, `db.deviceStates[MOCK_DEVICE_ID]` | one device and its latest state |
Config | `getDeviceConfig(db, deviceId)` | `reportedConfig`, falling back to `DEFAULT_CONFIG` (150 mL, 15 s, 10 s, 20 s, 20 %, 90 %) |
Online flag | `isOnline(lastSeenAt, offline_after_s, now)` | `now - last_seen_at < 90 s` |
KPIs | `getKpis(db, deviceId, 'all')` | today/week/total counts, accepted, rejected, reasons, completed, water |
Hourly | `getHourlyToday(db, deviceId, now)` | 24 buckets since 00:00 Asia/Manila |
Open alerts | `listOpenAlerts(db, deviceId).slice(0, 5)` | newest first |
Recent | `listTransactions(db, deviceId, 10)` | newest 10 |

Sections, top to bottom:

1. **Offline banner** (only when offline): amber panel, `role="status"`, wifi-off icon, "Machine offline since `<Asia/Manila date-time>`" and the sentence "Levels and readings below are the last values received before the connection dropped." The "offline since" moment is computed as `last_seen_at + offline_after_s`.
2. **Row 1 — three cards (4/12 columns each at ≥1280 px):**
   - **Machine status card** — title "Machine status" with a "System health" link to `/health`; badges `Online` (ok, wifi icon) or `Offline` (danger, wifi-off icon); a machine-state badge with a CPU icon and a label from `idle → Idle`, `validating → Validating`, `awaiting_choice → Awaiting choice`, `dispensing → Dispensing`, `locked_low_jug → Locked: low jug`, `error → Error` (tone: ok for idle, danger for error, warn for lockout, info otherwise, neutral when unknown); a `Lockout` chip with a key icon when `lockout_active`; "Last seen" as a relative value (`just now` under 60 s, otherwise `N min ago`/`N h ago`/…, with the absolute time in a tooltip) and the absolute time beneath, or "No data received yet"; a six-cell grid of Firmware, Uptime (`formatDuration`), Queue (pending events on the device), Wi-Fi (dBm), GSM (dBm), Phase; a footer strip with "Reporting"/"Not reporting", the device code and the location.
   - **Water jug level card** — title, big rounded percentage, status badge (`OK`/`LOW`/`EMPTY`/`Unknown` with icon), flat 10 px progress bar, a 2 px threshold tick with the label `Low 20%`, an `as of <relative>` line (or `Last known` when offline, with the bar greyed), and `X.XX kg remaining` when `jug_weight_g` is present. `role="meter"` with `aria-valuemin/max/now` and a descriptive `aria-label`.
   - **Collection bin level card** — identical structure plus an **"Estimated"** chip, threshold label `Full 90%`, and the detail line `N bottles · M g`.
3. **Row 2 — four KPI cards**, each a link:
   - **Transactions today** → `/transactions`; value = today's count; helper "`N` this week · `N` total".
   - **Accepted vs rejected** → `/transactions`; value = accepted total, unit "accepted"; helper "`N` rejected · `X.X%` rejection rate" (rate = rejected / (accepted + rejected), rendered `0.0%` when there are no attempts).
   - **Rejection reasons** → `/analytics`; value = rejected total, unit "rejected"; a three-column footer with Non-PET, Liquid and Other counts.
   - **Water dispensed** → `/analytics`; value in mL; helper "`X.XX L` · `N` completed bottles".
4. **Row 3 — activity chart (8/12) + open alerts (4/12):**
   - **Today's activity** — card description "Bottle transactions per hour, Asia/Manila"; Recharts bar chart, 220 px tall, horizontal dashed grid only, x-axis ticks at 0/3/6/9/12/15/18/21/23 formatted `12 AM`, `3 AM`, …, `12 PM`, integer y-axis, bars capped at 26 px, current hour filled `--blue-600` and all other hours `--blue-300`, tooltip "`N` transactions".
   - **Open alerts** — title with a "View all" link to `/alerts`; up to 5 open alerts, each with a severity-tinted circular icon (droplet / droplets / bin / wifi-off / triangle-alert), the type label (`Water jug low`, `Water jug empty`, `Collection bin full`, `Device offline`, `Sensor error`), the message (or "Reported by the machine."), an SMS badge (`SMS sent` ok, `SMS failed` danger, `SMS pending` info, `SMS N/A` neutral with the tooltip "A machine that cannot be reached cannot send an SMS either."), an "Acknowledged" tick when `acknowledged_at` is set, otherwise an inline ghost **Acknowledge** button, and the relative time.
   - Acknowledging calls `acknowledgeAlert(id, 'Acknowledged from the overview')`, which sets `acknowledged_by='mock-admin-0001'`, `acknowledged_at=now`, the note, and appends an `alert_ack` row to the local audit log.
5. **Row 4 — Recent transactions** (full width): title with "View all" → `/transactions`; a six-column table (Time with relative time beneath, Result badge Accepted/Rejected/Pending, Reason, Temperature, Dispensed mL right-aligned, Status badge using the label map) showing the newest 10 rows.
6. **Footer line** (right-aligned, muted): "Machine uptime `<duration>` · levels updated `<absolute time>`" or `—`.

Realtime/refresh behaviour: no network subscription. `useNow(5_000)` re-renders every 5 s, so the online/offline decision, the banner and all relative timestamps update on their own; the store notifies React on every mutation.

States: **loading** — `OverviewSkeleton` (three 160 px blocks, four 132 px blocks, a 280 px chart block and a 260 px table block with shimmer) while the demo store initialises; **empty** — if the device or its state row is missing the component returns `null` (blank content area, no message); cards with no rows render an empty card body with no text (`docs/ASSUMPTIONS.md` §32); **error** — no error state, no retry, no toast; **stale** — offline values are labelled "Last known" and the banner explains them.

**Completion: Partial.** Every element is implemented and renders real values, but all values come from the in-browser demo store, not from Supabase; there is no realtime subscription, no device/phase selector, no error state, and the page is hard-wired to a single device id.

### 5.7 `/transactions` — Transactions

**Purpose:** the full, filterable transaction ledger, and the entry point to a single transaction's event timeline.

**Access:** signed-in active admin.

**Component:** `src/features/transactions/TransactionsPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §5), none of which exists in code:

| Area | Specification |
|---|---|
Toolbar | Date range with presets (Today, 7 days, 30 days, custom), result (accepted/rejected), reject reason, temperature, final status and phase filters; filters reflected in the URL query string; "Export CSV" secondary button |
Table columns | Time, Transaction ID, Result, Reject reason, Detection class, Confidence, Weight (g), Temperature, Credit (mL), Dispensed (mL), Validation latency (ms), Final status, Phase |
Pagination | Server-side, 25/50/100 rows per page, row count and page controls in the footer |
Row interaction | Click opens a 480 px right-hand drawer containing the full event timeline for that transaction (from `events`), with completed steps filled and pending steps ringed |
Data source | `transactions` (filtered, paginated) and `events` (timeline) |
States | Loading skeleton, "No data for this range" empty state, error with retry, stale markers when the device is offline |
Realtime | New transactions appear without a refresh (publication includes `transactions`) |

**Completion: Not started.** The route exists and the shell renders its title, but the page body is empty.

### 5.8 `/alerts` — Alerts

**Purpose:** the full alert log, SMS-delivery evidence, and the acknowledge workflow.

**Access:** signed-in active admin.

**Component:** `src/features/alerts/AlertsPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §6):

| Area | Specification |
|---|---|
Summary counters | Open alerts, acknowledged count, SMS sent rate, failed SMS count |
Tabs | Open and All |
Columns | Time, Type (Jug low / Jug empty / Bin full / Device offline / Sensor error), Severity, Message, SMS status (Sent / Failed / Pending / N/A), SMS time, Status (Open / Acknowledged / Resolved), Resolved at, Resolved by |
Filters | Type, status, SMS status, date range |
Special case | `device_offline` alerts always show **SMS: N/A** with an info tooltip (a powered-off machine cannot send an SMS); the server creates them with `sms_status='not_applicable'` |
Acknowledge | Admin action with an optional note; persists through `acknowledge_alert`, writes `audit_log`, does not resolve the alert (resolution is automatic) |
Export | CSV of the current filter |
States | Loading, empty, error with retry, stale labelling |

**Completion: Not started.** No page code beyond an empty component.

### 5.9 `/analytics` — Analytics

**Purpose:** the charts that go into the thesis results chapter.

**Access:** signed-in active admin.

**Component:** `src/features/analytics/AnalyticsPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §7): a date-range and phase filter bar (sticky under the top bar) driving seven widgets, each a Recharts card with a table-view toggle, a loading skeleton and a "No data for this range" empty state:

1. Accepted vs rejected over time (stacked bar, daily or hourly) — `daily_summary`.
2. Rejection reasons (bar or donut, counts and share) — `rejection_reasons`.
3. Room vs cold selection counts and share — `temperature_counts`.
4. Peak usage hours, transactions per hour 0–23 Asia/Manila with the top three highlighted — `hourly_distribution`.
5. Water dispensed per day (mL) and cumulative — `daily_summary.dispensed_ml`.
6. Validation latency p50/p95 over time plus a histogram — `latency_series` / `latency_overall`.
7. Detection-confidence distribution split by accepted/rejected — requires `transactions.detection_confidence` (no SQL function exists for it).

**Completion: Not started.** No page code, no query hooks. All but widget 7 have a SQL function available.

### 5.10 `/health` — System Health

**Purpose:** reliability and responsiveness evidence — uptime, outages, latency, signal, ingest health, SMS reliability.

**Access:** signed-in active admin.

**Component:** `src/features/health/SystemHealthPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §8):

| Section | Detail | SQL available |
|---|---|---|
Four stat cards | Machine uptime %, Dashboard connectivity %, Latency p95, SMS success rate | `device_uptime`, `latency_overall` |
Uptime definitions | Machine uptime from heartbeat `occurred_at` (backfill counts, Wi-Fi outage does not look like downtime); connectivity from `received_at`; both explained in tooltips | `device_uptime` |
Period control | 24 h / 7 d / 30 d / custom | — |
Outage list | Start, end, duration for gaps greater than `offline_after_s` (5/12 columns) | `outages` |
Heartbeat timeline | Dots per expected interval with gaps highlighted (7/12 columns) | `heartbeats` |
IoT latency | `network_latency_ms` p50/p95/max from heartbeats, plus ingest delay `received_at - occurred_at` | `ingest_delay_stats` |
Signal over time | Wi-Fi RSSI and GSM | `heartbeats` |
Sensor error log | Alerts of type `sensor_error`, grouped by sensor | `alerts` |
Ingest rejections | Rows from `ingest_errors` with reasons | `ingest_errors` |
SMS reliability | Sent vs failed vs pending counts | `alerts` |

**Completion: Not started.** No page code. The SQL functions and the `ingest_errors` table exist but nothing calls them.

### 5.11 `/maintenance` — Maintenance

**Purpose:** prove that bin-emptying and jug-replacement happened, and derive service intervals.

**Access:** signed-in active admin.

**Component:** `src/features/maintenance/MaintenancePage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §10): timeline and counts of `bin_emptied` and `jug_replaced` events with time and level before/after; cards for last bin emptied, last jug replaced, average time between bin-emptied events, bottles collected per emptying cycle (from `bottle_count_before`), and transactions per jug. Read-only, except that an admin may attach a note to an event through `add_maintenance_note` (which writes `audit_log`).

**Completion: Not started.** Table, RPC and admin update policy exist; no UI, no query.

### 5.12 `/lab-testing` — Lab Testing

**Purpose:** compute the thesis evaluation metrics, which need ground truth the machine cannot know.

**Access:** signed-in active admin (researcher).

**Component:** `src/features/labtest/LabTestingPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §11, `DATABASE_AND_API.md` §3.2):

| Area | Specification |
|---|---|
Layout | 5/12 columns for the label queue, 7/12 for the metric cards |
Label queue | Recent unlabelled transactions with a quick form: expected outcome (`accept`, `reject_non_pet`, `reject_liquid`, `reject_other`), measured volume in mL from a graduated cylinder, note; keyboard-friendly; saved through `label_transaction` (which stamps `labelled_by`/`labelled_at` and writes `audit_log`) |
Filters | Date range and phase; only labelled rows count |
Metrics | Accuracy; confusion matrix (expected × actual) as a 4×4 blue heat grid; per-class precision and recall; liquid-contamination rejection rate; non-PET rejection rate; false-accept and false-reject rates; metered dispensing precision (MAE, mean % error, standard deviation of `measured_ml` vs `credit_ml`, and `dispensed_ml` vs `measured_ml`); response time (mean, p50, p95 of `validation_latency_ms`); alert and SMS accuracy from `lab_alert_trials` |
Presentation | Every metric shows its formula and its `n`; missing denominators render `—`, never 0 |
Manual trials | Table for `lab_alert_trials`: trial, expected alert, alert received (y/n), SMS received (y/n) |
Output | "Export metrics summary" CSV and a printable summary view |

**Completion: Not started.** `lab_metrics()` and the `label_transaction` RPC are written; there is no page, no label form, no metric rendering, no export.

### 5.13 `/export` — Export

**Purpose:** produce the CSV datasets the thesis needs.

**Access:** signed-in active admin.

**Component:** `src/features/export/ExportPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §12): a three-column grid of dataset cards, each with a date range, phase filter and an "Export CSV" button with a progress bar and cancel support. Datasets: `transactions`, `alerts`, `level_readings`, `heartbeats`, `maintenance_events`, `lab_metrics_summary`, `daily_summary`. Fetching pages of 1,000 rows; UTF-8 **with BOM** and CRLF line endings so Excel opens the file correctly; CSV-injection guard on text cells; both an ISO-UTC and an Asia/Manila timestamp column; filename `bote-bayad_<dataset>_<from>_<to>_<yyyyMMdd-HHmm>.csv`; every export recorded through `log_export`.

Existing building block: `src/lib/csv.ts` already implements the BOM, CRLF joining, quoting/escaping, the injection guard (text only, numbers stay numeric — `docs/ASSUMPTIONS.md` §4), the filename builder and the Blob download. It is **not imported by any page**.

**Completion: Not started.** Helper only.

### 5.14 `/devices` — Devices

**Purpose:** manage the machine registry, the ingest settings and the device token.

**Access:** signed-in active admin.

**Component:** `src/features/devices/DevicesPage.tsx` — **returns `null`.**

Designed behaviour (`DASHBOARD_SPEC.md` §13):

| Area | Specification |
|---|---|
Registry table | Code, name, location, phase (lab/pilot, editable), firmware, last seen, active toggle |
Editing | Name, location, phase and active state only; enforced in the database by the `devices_guard_admin_update` trigger, which rejects changes to any other column |
Token rotation | Calls an admin-only Edge Function, shows the new token **once** with a copy button and a warning, stores only its SHA-256 hash and sets `rotated_at`. The function (`rotate-device-token`) is **not found in the codebase** |
Integration help | The ingest URL and a copy-paste `curl` snippet |
Settings | `offline_after_s` and `heartbeat_s`, validated so that `offline_after_s >= 2 × heartbeat_s`, saved to `app_settings` |

**Completion: Not started.** Registry policies, the guard trigger and the `app_settings` shape exist; no page, no rotation endpoint.

### 5.15 `/settings` — Settings

**Purpose:** a home for platform preferences.

**Access:** signed-in active admin.

**Component:** `src/features/settings/SettingsPage.tsx` — **returns `null`.**

What it shows: nothing. `docs/ASSUMPTIONS.md` §38 records that Settings is a routed placeholder that renders only the page title and clock. No settings UI is specified elsewhere in the codebase; the only persisted preferences are the two `app_settings` keys, which `DASHBOARD_SPEC.md` §13 assigns to the Devices page.

**Completion: Not started.** The route exists; the content is "Not found in the codebase" beyond the placeholder decision.

### 5.16 `/help` — Help

**Purpose:** in-app documentation.

**Access:** signed-in active admin.

**Component:** `src/features/help/HelpPage.tsx` — **returns `null`.**

What it shows: nothing (same placeholder decision as Settings, `docs/ASSUMPTIONS.md` §38). No help content exists anywhere in the repository; operational documentation lives in `README.md` only.

**Completion: Not started.**

### 5.17 `/account` — My Account

**Purpose:** show the signed-in administrator's profile and let them change the password.

**Access:** signed-in active admin. Reached from the account menu (it is not in the sidebar).

**Component:** `src/features/auth/AccountPage.tsx`.

What it shows:

| Card | Contents |
|---|---|
**Profile** | Circular avatar with camera upload and a crop dialog (drag to reposition, zoom slider, Cancel/Save, square 1:1 output), editable first and last name, email and role badge "Administrator" with a shield icon |
**Account activity** | Last login, password last changed, current and other active sessions, and Sign out other sessions |
**Change password** | Current password, New password (hint "At least 8 characters."), Confirm new password; "Update password" button with spinner; success panel "Password updated." with a tick |

Actions: save the cropped photo, save the name, change the password and sign out other sessions. Every save writes to the browser-local credential store and shows a success or error message. Validation: minimum 8 characters; new values must match; the current password must be correct (`changePassword` re-verifies it). Profile name, photo and password survive reload and re-login.

States: idle, validation error, wrong current password, pending, success. No realtime, no loading state (the session is already in memory).

**Completion: Partial.** Fully working for the browser-local credential store; no Supabase `updateUser` path, and the change affects only that browser.

### 5.18 `*` — Page not found

**Purpose:** recover from bad URLs.

**Access:** anyone (it sits outside `RequireAuth`).

**Component:** `src/app/NotFoundPage.tsx`.

Shows: centred card, logo, "Page not found", "That address does not exist. Check the link, or return to the overview.", and a secondary "Back to overview" button linking to `/`.

**Completion: Done.**

### 5.19 Access denied (rendered by `RequireAuth`)

**Purpose:** stop a signed-in account that is not an active admin.

**Access:** any signed-in session whose `role` is not `admin` or whose `isActive` is false.

**Component:** `AccessDeniedPage` inside `src/features/auth/RequireAuth.tsx`.

Shows: centred card, logo, shield-alert icon, "Access denied", "Your account does not have dashboard access. Ask an administrator to activate your profile, or sign in with a different account.", the signed-in email, and a "Sign out" button. No dashboard data is rendered at all.

**Completion: Partial.** The guard and the page are implemented, but under the current credential store every session is created with `role='admin'` and `isActive=true` (`createSession`), so the state cannot be produced without editing `localStorage`; the real check against `profiles` requires Supabase.

---

## 6. Features and Functionality

Each feature lists how it works, the pages and tables it touches, and its documented status.

### 6.1 Administrator authentication

**How it works.** The login form validates with Zod (`email` must be a valid address, `password` non-empty), then calls `AuthProvider.signIn`. In mock mode the credentials are compared against `readCredentials()`: the stored email must match case-insensitively and the FNV-1a hash of the supplied password must equal the stored hash. A 350 ms artificial delay mimics a network round trip; the button shows a spinner and is disabled. Failures always produce the same message ("Incorrect email or password.") so the form never reveals whether an email exists. Success creates a session and writes it to `localStorage`.

**Pages:** `/login`. **Tables (designed):** `auth.users`, `profiles`.

**Status:** Partial — works only against the browser-local credential store; no Supabase Auth call.

### 6.2 Session persistence and restoration

**How it works.** `readSession()` runs during `AuthProvider` initialisation, so a page refresh restores the session. On each read it re-syncs `fullName` from the credential store, rejects an inactive or non-admin session at the guard, and expires the session if `Date.now() - lastActiveAt` exceeds the inactivity window. The Supabase client, when used, is configured with `persistSession`, `autoRefreshToken`, `detectSessionInUrl` and PKCE.

**Pages:** all authenticated pages. **Status:** Partial (localStorage only).

### 6.3 Inactivity auto sign-out

**How it works.** While a session exists, `AuthProvider` listens for `pointerdown`, `keydown`, `wheel` and `touchstart`; activity is throttled to one write per 15 s and updates `lastActiveAt`. A 15 s interval re-reads the session and signs out when it has expired; `visibilitychange` performs the same check when the tab becomes visible again. The reason (`inactivity`) is stored and shown once on the login page.

**Pages:** all authenticated pages → `/login`.

**Status:** Partial. **Defect:** the expiry window is the hard-coded constant `INACTIVITY_TIMEOUT_MS = 30 * 60_000` in `authStore.ts`; `VITE_INACTIVITY_TIMEOUT_MIN` is only used for the login notice, so the environment variable does not actually change the timeout.

### 6.4 Cross-tab sign-out

**How it works.** A `storage` listener on the session key re-reads the session in every other tab. When another tab logs out (or the session expires), the listener sets the local session to `null`, and the guard redirects to `/login`.

**Pages:** all. **Status:** Partial (implemented for the browser store; Supabase `onAuthStateChange` is not wired).

### 6.5 Password recovery

**How it works.** `/forgot-password` validates the email and always shows the same generic confirmation. In mock mode, if the email matches, a 24-hex-character token is generated locally and stored with a 30-minute expiry, and a direct link to the reset form is rendered (standing in for the email). `/reset-password` validates the new password (≥ 8 characters, confirmation match), consumes the token, writes the new hash, clears sessions and redirects to `/login?reset=1`.

**Pages:** `/forgot-password`, `/reset-password`, `/login`. **Status:** Partial (no email delivery).

### 6.6 Change password

**How it works.** `/account` re-verifies the current password through `verifyPassword`, enforces 8+ characters and matching confirmation, then `setPassword()` rewrites the stored hash and password-changed time. Success shows an inline confirmation.

**Pages:** `/account`. **Status:** Partial (browser-local; no Supabase `updateUser`).

### 6.7 Route guarding and access control

**How it works.** The `/` layout route is wrapped in `RequireAuth`: no session → `<Navigate to="/login" state={{from}}>`; session but not an active admin → `AccessDeniedPage`; otherwise `<AppShell>`. `/login`, `/forgot-password` and `/reset-password` are wrapped in `RedirectIfSignedIn`, which bounces a signed-in user to `/`. Server-side, RLS with `is_admin()` is the real gate, and every admin RPC re-checks `is_admin()`.

**Pages:** all. **Tables:** `profiles` (policy + `is_admin()`). **Status:** Partial (client guard works; the server-side gate has never been applied because of the `0002_rls.sql` syntax error).

### 6.8 Machine status monitoring

**How it works.** `device_state` holds the latest values per device; `devices.last_seen_at` holds liveness. Ingest updates `device_state` only when the incoming event is newer (`updated_at`/`levels_updated_at` guards), so out-of-order batches cannot move the display backwards. The Overview renders online/offline from `last_seen_at` versus `offline_after_s`, the machine state label, the lockout chip, firmware, uptime, queue depth, both signal strengths, device code, location and phase.

**Pages:** `/` (machine status card), `/health` (planned). **Tables:** `devices`, `device_state`, `heartbeats`, `events`.

**Status:** Partial (rendered from the in-browser store; no realtime).

### 6.9 Bin level monitoring

**How it works.** Level readings arrive as percentages plus bottle count and weight; the server clamps to 0–100 and flags `was_clamped`; `bin_status` is derived from the machine's reported `bin_full_pct` (default 90 %). The dashboard shows the percentage with a threshold tick, an **Estimated** chip (the bin level is derived, never measured directly), the bottle count and weight, and `as of`/`Last known` timing.

**Pages:** `/` (collection bin card), `/analytics`, `/export` (planned). **Tables:** `device_state`, `level_readings`, `alerts` (`bin_full`).

**Status:** Partial.

### 6.10 Water-jug monitoring and low-jug lockout

**How it works.** `jug_level_pct` drives `jug_status` (`ok`, `low` at or below `jug_low_pct` — default 20 %, `empty` at 0) and `lockout_active`, which the machine reports and the server derives. The Overview shows the percentage, a `Low 20%` threshold tick, `X.XX kg remaining`, and the `Lockout` chip on the status card. A `jug_low`/`jug_empty` alert is raised by the machine and auto-resolved by a jug replacement or a rise of more than 10 points above the threshold.

**Pages:** `/` (jug card, status card), `/alerts`, `/maintenance` (planned). **Tables:** `device_state`, `level_readings`, `alerts`, `maintenance_events`.

**Status:** Partial.

### 6.11 Online/offline derivation and the offline banner

**How it works.** `isOnline(lastSeenAt, offlineAfterS, now)` compares the last accepted receive time with the 90 s threshold, re-evaluated every 5 s by `useNow`. When false, the Overview shows an amber banner naming the moment the machine went offline (`last_seen_at + offline_after_s`) and states that the readings below are last-known. Independently, `mark_offline_devices()` runs every minute in the database to create the persistent `device_offline` alert with `sms_status='not_applicable'`, because a machine that cannot reach the network cannot send an SMS either.

**Pages:** `/` (banner, badges, "Last known" captions), `/alerts` (planned). **Tables:** `devices.last_seen_at`, `alerts`, `app_settings.offline_after_s`.

**Status:** Partial (client derivation works on stored data; the cron job has never run).

### 6.12 Transaction KPIs

**How it works.** Designed as one SQL call, `dashboard_kpis(device, phase)`, returning today/week/total counts (Asia/Manila boundaries, week starting Monday), accepted/rejected totals, rejections by reason, completed count and total water dispensed. The current Overview computes the same figures in JavaScript from the stored transactions — `getKpis()` filters by device and phase, uses `manilaStartOfDay()`/`manilaStartOfWeek()`, counts `final_status='completed'` and sums `dispensed_ml`.

**Pages:** `/`. **Tables:** `transactions`.

**Status:** Partial (client-side aggregation over demo data; the SQL function exists but is unused).

### 6.13 Alert log and acknowledgement

**How it works.** Alerts are created by `alert`/`sensor_error` events (with a partial unique index preventing a second open alert of the same device+type+sensor), by `mark_offline_devices()`, and are resolved automatically by a heartbeat, a level recovery, a maintenance event, or manually. Acknowledgement is a separate, non-resolving action: `acknowledge_alert(alert, note)` sets `acknowledged_by/at/ack_note` and writes an `audit_log` row. The Overview lists the five newest open alerts and acknowledges them with a fixed note ("Acknowledged from the overview") through the local action.

**Pages:** `/` (open alerts card), `/alerts` (planned). **Tables:** `alerts`, `audit_log`, `events`.

**Status:** Partial (single-device, demo-store acknowledgement; no note field, no counters, no full log).

### 6.14 Recent transactions

**How it works.** `listTransactions(db, deviceId, 10)` sorts by `started_at` descending and slices. The card renders time (absolute + relative), result badge, reject reason, temperature, dispensed volume and final status, with a "View all" link.

**Pages:** `/`, `/transactions` (planned). **Tables:** `transactions`.

**Status:** Partial.

### 6.15 Today's activity chart

**How it works.** `getHourlyToday()` buckets today's transactions (since 00:00 Asia/Manila) into 24 hours using a fixed UTC+8 offset, and the Recharts bar chart highlights the current hour. It complements the SQL `hourly_distribution()` function, which does the same over an arbitrary window.

**Pages:** `/`, `/analytics` (planned). **Tables:** `transactions`.

**Status:** Partial.

### 6.16 Transaction browser, filters, timeline and per-table CSV

Designed as described in §5.7. No implementation exists: no filter parsing from the URL, no pagination, no timeline drawer, no export button.
**Status:** Not started.

### 6.17 Alert management page

Designed as described in §5.8: counters, tabs, four filters, SMS evidence, acknowledge with note, CSV. Not implemented.
**Status:** Not started.

### 6.18 Analytics dashboards

Designed as described in §5.9: seven chart widgets with table-view toggles. The SQL functions for six of them exist. Not implemented.
**Status:** Not started.

### 6.19 System health and uptime metrics

Designed as described in §5.10, backed by `device_uptime`, `outages`, `latency_series`, `latency_overall`, `ingest_delay_stats`, `heartbeats` and `ingest_errors`. Not implemented in the UI; the SQL is written but never executed.
**Status:** Not started.

### 6.20 Maintenance history

Designed as described in §5.11, backed by `maintenance_events` and `add_maintenance_note`. Not implemented in the UI.
**Status:** Not started.

### 6.21 Lab testing and thesis metrics

Designed as described in §5.12: a labelling workflow that stamps ground truth onto transactions, and a metrics panel computed by `lab_metrics()` (accuracy, confusion matrix, per-class precision/recall, liquid and non-PET rejection rates, false accept/reject, dispensing precision in two comparisons, response time, alert/SMS trial rates), each with its own `n`, plus a metrics CSV. Not implemented in the UI; the SQL and RPC exist.
**Status:** Not started.

### 6.22 CSV export

Designed as described in §5.13. The serialiser exists (`toCsv`, `toCsvFile`, `escapeCsvField`, `sanitizeCsvText`, `csvFilename`, `downloadCsv`) with BOM, CRLF, quoting, injection guard, and a filename stamped with the local date/time; `formatLocalForExport()` produces the Asia/Manila timestamp column. No dataset card, no chunked fetch, no progress/cancel, no `log_export` call.
**Status:** Not started.

### 6.23 Device registry, settings and token rotation

Designed as described in §5.14. The database supports it: admins may `select`/`update` `devices` (limited to name, location, phase, is_active by trigger), `app_settings` is updatable, and `device_credentials.rotated_at` exists. There is no page and no rotation endpoint.
**Status:** Not started.

### 6.24 Audit trail

**How it works.** `audit_log` records `alert_ack`, `txn_label`, `maintenance_note`, `export` through the RPCs, and is designed to record `token_rotate`, `settings_update` and `device_update`. Admins can read it (RLS policy). The Overview's acknowledge path writes an equivalent entry into the local store.

**Pages:** none (no audit viewer exists). **Tables:** `audit_log`.

**Status:** Partial (schema, RPC writes and one local write exist; no UI, and four of the seven action types have no write path).

### 6.25 Realtime push updates

Designed as: subscribe to `devices`, `device_state`, `alerts` and `transactions`; show "Reconnecting…" and fall back to 10 s polling; invalidate the relevant TanStack Query keys on change. Only the publication exists. No subscription, no badge, no polling.
**Status:** Not started.

### 6.26 Phase (lab/pilot) filtering

Every reporting function accepts `p_phase`, `transactions.phase` is copied from the device at row creation, and `getKpis(db, id, 'all')` supports a phase argument. No UI control exists to change it; the Overview always passes `'all'`.
**Status:** Not started.

### 6.27 Device selection

`DASHBOARD_SPEC.md` §3 specifies a device selector defaulting to the only device. No selector exists; the Overview is hard-wired to the stored device id, and every query accepts a single device id.
**Status:** Not started.

### 6.28 Global error handling, toasts and retry

Designed as: a toast region, an error boundary, inline retry on failed reads. None exists — no `ErrorBoundary`, no toast component, no retry affordance. Pages either render data or `null`.
**Status:** Not started.

### 6.29 Responsive behaviour

Designed in `DESIGN_SYSTEM.md` §2 as desktop-first with a friendly full-page notice below 1024 px, deferring mobile to v2 — which replaces the 360 px requirement in `AGENTS.md` §6. Implemented exactly that way: `ViewportNotice` covers the app below `lg` (1024 px).
**Status:** Not started (mobile/tablet layout), with the desktop notice implemented.

### 6.30 Application shell and navigation

Sidebar (icon rail below 1280 px), sticky top bar with page title and live Asia/Manila clock, account menu, content container, and the full route map. Implemented and used by every authenticated page.
**Status:** Done.

### 6.31 Design-system primitives

Implemented: `Card`, `Badge`, `Button`, `Input`, `Gauge`, `KpiCard`, `Modal`, `Skeleton`/`OverviewSkeleton`, `Logo`, `BrandMark`, plus the token sheet and Tailwind mapping. Designed but **not found in the codebase**: `DataTable`, `DateRange`, `Segmented`, `ChartCard`, `Drawer`, `Toast`, `EmptyState`, `StatCard`, and the `/_design` preview page.
**Status:** Partial.

### 6.32 Data access layer

Designed: every server read through a TanStack Query hook in `features/*/api.ts`, aggregation in SQL. Actual: the Overview imports the demo store directly (`@/lib/mock/queries`), there is no `api.ts` file in any feature, `src/lib/queryKeys.ts` is complete but unused, and `getSupabase()` is never called.
**Status:** Not started.

---

## 7. Components and Code Structure

### 7.1 Folder structure

```
bote-bayad-dashboard/
├─ index.html                      SPA entry; lang="en"; noindex; Inter via JS import
├─ package.json / package-lock.json
├─ vite.config.ts                  React plugin, `@` → ./src alias, port 5173
├─ tailwind.config.ts              Token → utility mapping (colours, radii, shadows, type scale)
├─ postcss.config.js               tailwindcss + autoprefixer
├─ tsconfig.json                   Project references (app + node)
├─ tsconfig.app.json               Strict, ES2022, bundler resolution, src only, "@/*" paths
├─ tsconfig.node.json              Types for vite.config.ts and tailwind.config.ts
├─ .env.example                    Documented environment variables (names only)
├─ AGENTS.md                       Build brief, hard rules, build order, definition of done
├─ DASHBOARD_SPEC.md               Page-by-page behavioural specification
├─ DATABASE_AND_API.md             Schema, security, ingest API, event semantics
├─ DESIGN_SYSTEM.md                Visual language, tokens, component specs, page layouts
├─ README.md                       Setup, auth, Supabase setup, status, deploy, troubleshooting
├─ build.log / dev.log             Last type-check+build and dev-server output (git-ignored)
├─ docs/
│  └─ ASSUMPTIONS.md               Every decision taken where the specs were silent or in conflict
├─ test-cases/                     Manual test-case spreadsheets (11 CSV files, no automation)
├─ supabase/
│  ├─ migrations/
│  │  ├─ 0001_schema.sql           Tables, indexes, is_admin()
│  │  ├─ 0002_rls.sql              RLS policies, triggers, grants, admin RPCs, realtime publication
│  │  ├─ 0003_functions.sql        Reporting functions
│  │  ├─ 0004_cron.sql             pg_cron job + mark_offline_devices()
│  │  ├─ 0005_seed.sql             Settings, device BB-001, initial state
│  │  └─ 0006_ingest_events.sql    Ingest function used by the Edge Function
│  └─ functions/
│     └─ ingest/index.ts           Deno Edge Function (device ingest)
└─ src/
   ├─ main.tsx                     Font import, StrictMode, Providers + RouterProvider
   ├─ index.css                    Tailwind layers, card/focus/title classes, skeleton, scrollbars, reduced motion
   ├─ vite-env.d.ts                Typed VITE_* variables
   ├─ styles/tokens.css            The only place raw colour values exist
   ├─ app/
   │  ├─ router.tsx                createBrowserRouter route table
   │  ├─ providers.tsx             QueryClientProvider + AuthProvider
   │  ├─ AppShell.tsx              Sidebar, top bar, clock, account menu, viewport notice
   │  ├─ nav.ts                    Sidebar item definitions (icon, label, path)
   │  └─ NotFoundPage.tsx          404
   ├─ components/
   │  ├─ Logo.tsx                  Inline SVG water-drop mark with gradient
   │  ├─ BrandMark.tsx             Logo + wordmark, collapsed variant
   │  └─ ui/                       Card, Badge, Button, Input, Gauge, KpiCard, Modal, Skeleton
   ├─ features/
   │  ├─ auth/                     AuthProvider, authStore, RequireAuth, Login, ForgotPassword,
   │  │                            ResetPassword, AccountPage, AccountMenu
   │  ├─ overview/                 OverviewPage, MachineStatusCard, OpenAlertsCard,
   │  │                            RecentTransactionsCard, ActivityChart
   │  ├─ transactions/             TransactionsPage (stub)
   │  ├─ alerts/                   AlertsPage (stub)
   │  ├─ analytics/                AnalyticsPage (stub)
   │  ├─ health/                   SystemHealthPage (stub)
   │  ├─ maintenance/              MaintenancePage (stub)
   │  ├─ labtest/                  LabTestingPage (stub)
   │  ├─ export/                   ExportPage (stub)
   │  ├─ devices/                  DevicesPage (stub)
   │  ├─ settings/                 SettingsPage (stub)
   │  └─ help/                     HelpPage (stub)
   └─ lib/
      ├─ env.ts                    Zod-validated configuration, data-mode resolution, mock credentials
      ├─ supabase.ts               Lazy Supabase client singleton (PKCE, persisted session)
      ├─ time.ts                   Asia/Manila formatting, day/week boundaries, relative time, duration
      ├─ format.ts                 en-PH number/percent/volume formatting and label maps
      ├─ csv.ts                    CSV serialiser, injection guard, BOM/CRLF, filename, download
      ├─ queryKeys.ts              TanStack Query key factory (unused)
      ├─ useNow.ts                 Self-refreshing clock hook
      └─ mock/                     In-browser demo data layer used while VITE_DATA_MODE=mock
         ├─ types.ts               camelCase mirror of the SQL schema plus device-event shapes
         ├─ store.ts               localStorage snapshot, retention caps, mutation/subscribe API
         ├─ queries.ts             isOnline, getKpis, getStats, listTransactions, listOpenAlerts,
         │                         getHourlyToday, getDeviceConfig, manila day/week helpers
         ├─ ingest.ts              TypeScript implementation of the ingest rules (idempotency,
         │                         ordering, terminal states, clamping, alert lifecycle)
         ├─ actions.ts             acknowledgeAlert + local audit entry
         ├─ offline.ts             markOfflineDevices (client-side offline alert creation)
         └─ useMockDb.ts           useSyncExternalStore bindings
```

Folders that exist in the repository but are outside this document's scope are not listed.

### 7.2 Reusable UI components

| Component | File | Props / purpose |
|---|---|---|
`Card` | `components/ui/Card.tsx` | `title`, `action`, `description`, `footer`, `solid`, `padded`; frosted or solid surface with optional header/footer |
`Badge` | `components/ui/Badge.tsx` | `tone` (`ok`,`warn`,`danger`,`info`,`neutral`), `icon`, `title`; 28 px pill, status colour + icon + text (never colour alone) |
`Button` | `components/ui/Button.tsx` | `variant` (`primary`,`secondary`,`ghost`,`danger`), `size` (`md` 44 px / `sm` 36 px), `loading` (inline spinner, `aria-busy`), `leadingIcon` |
`Input` | `components/ui/Input.tsx` | `label`, `hint`, `error`, `trailing`; generated id, `aria-invalid`, `aria-describedby`, error icon + message |
`Gauge` | `components/ui/Gauge.tsx` | `label`, `value`, `status`, `thresholdPct`, `thresholdLabel`, `updatedAt`, `offline`, `estimated`, `detail`; `role="meter"` progress bar with threshold tick and status badge |
`KpiCard` | `components/ui/KpiCard.tsx` | `label`, `value`, `unit`, `icon`, `to`, `helper`, `footer`; a link card with hover lift |
`Modal` | `components/ui/Modal.tsx` | `title`, `description`, `onClose`, `children`, `footer`; scrim, focus trap, `Esc`, body scroll lock, focus restore. Not referenced by any documented page |
`Skeleton` / `OverviewSkeleton` | `components/ui/Skeleton.tsx` | Shimmer blocks matching the Overview layout |
`Logo` | `components/Logo.tsx` | Inline SVG, `role="img"`, `aria-label="Bote-Bayad"`, size prop |
`BrandMark` | `components/BrandMark.tsx` | Logo + gradient wordmark; `collapsed` variant for the icon rail |

### 7.3 Hooks

| Hook | File | Purpose |
|---|---|---|
`useAuth()` | `features/auth/AuthProvider.tsx` | Reads `{status, session, isAdmin, isMock, inactivityTimeoutMin, signIn, signOut, changePassword}`; throws outside the provider |
`useMockDb()` | `lib/mock/useMockDb.ts` | Subscribes a component to the in-browser store via `useSyncExternalStore` |
`useMockDbSelector(selector)` | `lib/mock/useMockDb.ts` | Same with a selector (unused by pages) |
`useNow(intervalMs)` | `lib/useNow.ts` | Returns `Date.now()` refreshed on an interval (1 s in the shell, 5 s on the Overview) |

No custom data-fetching hooks exist.

### 7.4 Services and utilities

| Utility | File | Responsibility |
|---|---|---|
Env/config | `lib/env.ts` | Zod validation of Supabase URL/key and inactivity timeout; `dataMode` resolution (`mock`/`supabase`); mock admin fallbacks; `env` object (`timezone`, `inactivityTimeoutMin`, flags); `APP_NAME` |
Supabase client | `lib/supabase.ts` | `getSupabase()` lazy singleton with PKCE and persisted session; throws a descriptive error when unconfigured; `supabaseReady` flag |
Formatting | `lib/format.ts` | `formatNumber`/`formatInteger`/`formatPercent`/`formatRatio`/`formatMl`/`formatSignedNumber`/`formatMs`; `LABELS` maps for phase, result, reason, status, temperature, bin/jug status, SMS status, alert type, severity; `labelFor(group, value)` |
Time | `lib/time.ts` | `formatDateTime`, `formatTime`, `formatDate`, `formatLongDate`, `formatClockLine`, `formatRelative`, `formatDuration`, `startOfLocalDay/Week`, `endOfLocalDay`, `localDayKey`, `toIsoUtc`, `formatLocalForExport`, `APP_TIMEZONE` |
CSV | `lib/csv.ts` | `toCsv`, `toCsvFile` (BOM + CRLF), `escapeCsvField`, `sanitizeCsvText`, `csvFilename`, `downloadCsv` |
Query keys | `lib/queryKeys.ts` | Nested key factory for devices, overview, transactions, alerts, analytics, health, maintenance, lab (unused) |
Auth store | `features/auth/authStore.ts` | Credential read/verify/set, session read/write/touch/clear, sign-out reason, recovery token issue/consume, cross-tab subscription, `authKeys` |
Demo store | `lib/mock/store.ts` | Snapshot load/save with 350 ms debounce, retention caps (1 500 events, 6 000 heartbeats, 800 level readings, 3 000 transactions, 500 alerts, 200 ingest errors, 500 audit rows), mutation/subscribe, `DEFAULT_CONFIG`, device/token constants |
Demo queries | `lib/mock/queries.ts` | Read helpers listed in §7.1 |
Demo ingest | `lib/mock/ingest.ts` | The same rules as `ingest_events`: token check, ≤100 events, per-event validation, duplicate detection, out-of-order-safe terminal states, future-timestamp repair, alert create/resolve, `sms_result` replay, retention trimming |
Demo actions | `lib/mock/actions.ts` | `acknowledgeAlert(id, note)` with audit entry |
Demo offline | `lib/mock/offline.ts` | `markOfflineDevices(db, now)` creating `srv-offline-<epoch>` alerts |

### 7.5 Styling system

- `src/styles/tokens.css` defines every colour, gradient, radius, shadow and type scale as CSS custom properties; `tailwind.config.ts` maps them to utilities (`bg-base`, `text-strong`, `border-border`, `bg-ok-bg`, `rounded-card` 20 px, `rounded-panel` 14 px, `rounded-btn` 12 px, `shadow-card`, `shadow-pop`, `text-kpi`, `text-caption`, `text-table-head`, `bg-primary`, `bg-sky`, `bg-water`, `ease-smooth`).
- `src/index.css` adds `@layer` base/component classes: `.card`, `.card-solid`, `.focus-ring`, `.title-gradient`, `.title-gradient-static`, `.brand-sheen`, `.skeleton`, compact nav sizing, thin custom scrollbars, and a `prefers-reduced-motion` block that disables shimmer, brand sweep and long transitions.
- Fonts are self-hosted (no CDN). Numbers use `font-variant-numeric: tabular-nums` through the `.tabular` class, `table`, and `[data-numeric]`.
- Accessibility: every status uses icon + text; focus rings are always visible; the gauge uses `role="meter"` with min/max/now and a descriptive label; the modal traps focus and restores it; the account menu supports `Esc` and outside-click; `lang="en"`; charts have axis labels but no text alternative yet.

### 7.6 Conventions the code follows (and where it diverges)

| Convention (from `AGENTS.md` §6) | State |
|---|---|
TypeScript strict mode, committed DB types | Strict mode yes; **DB types absent** (`src/lib/mock/types.ts` is a hand-written mirror) |
Server reads through `features/*/api.ts` hooks | **Not followed** — pages import the demo layer directly |
Aggregation in SQL, not React | **Not followed today** — the Overview aggregates in JS; the SQL functions exist unused |
Every page has loading/empty/error/stale states | **Not followed** — only the Overview has a loading skeleton; empty renders nothing; no error state anywhere |
Usable at 360 px | **Deliberately overridden** by `DESIGN_SYSTEM.md` (desktop ≥1024 px) |
Status never by colour alone | Followed (badges always include icon + text) |
No data invented in the UI | Followed — values come from the store; missing values render `—` (one exception: the Overview rejection rate renders `0.0%` when there is no data) |

---

## 8. Setup and Running

### 8.1 Requirements

| Tool | Version |
|---|---|
Node.js | 20.19+ or 22.12+ (verified on 24.22.2 and 26.13.0)
npm | 10+
Supabase CLI (optional, for functions/secrets) | not pinned in the repository
`pg_cron` extension | must be enabled in the Supabase project before `0004_cron.sql`

### 8.2 Environment variables (names and purpose only)

| Variable | Scope | Purpose |
|---|---|---|
`VITE_SUPABASE_URL` | Browser (public) | Supabase project URL; validated as a URL |
`VITE_SUPABASE_ANON_KEY` | Browser (public) | Supabase anon key used by the client; never the service-role key |
`VITE_INACTIVITY_TIMEOUT_MIN` | Browser (public) | Inactivity sign-out window in minutes (validated 1…1440). Currently only used for the login notice |
`VITE_APP_TIMEZONE` | Browser (public) | Display timezone, default `Asia/Manila` |
`VITE_DATA_MODE` | Browser (public) | `mock` or `supabase`; defaults to `supabase` only when the URL and key are present |
`VITE_MOCK_ADMIN_EMAIL` | Browser (public) | Email of the demo administrator (mock mode) |
`VITE_MOCK_ADMIN_PASSWORD` | Browser (public) | Password of the demo administrator (mock mode) |
`VITE_MOCK_ADMIN_NAME` | Browser (public) | Display name of the demo administrator |
`SUPABASE_URL` | Edge Function (server secret) | Supabase URL used by the ingest function (provided by the runtime) |
`SUPABASE_SERVICE_ROLE_KEY` | Edge Function (server secret) | Service-role key used for the `ingest_events` RPC; must never be a `VITE_*` variable |

`.env.example` ships with placeholders; `.env.local` (git-ignored) is what the app reads. Demo credential values are configured there and are not reproduced in this document.

### 8.3 Install, run, build

```powershell
npm install          # install dependencies from package-lock.json
npm run dev          # Vite dev server, http://localhost:5173
npm run typecheck    # tsc -b (app + node projects)
npm run build        # tsc -b && vite build → dist/
npm run preview      # serve the production build locally
```

### 8.4 Supabase project setup

1. Create a project at the Supabase dashboard.
2. In **Database → Extensions**, enable `pg_cron`.
3. In the **SQL Editor**, run in order: `0001_schema.sql`, `0002_rls.sql`, `0003_functions.sql`, `0004_cron.sql`, `0005_seed.sql`, `0006_ingest_events.sql`.
4. In **Authentication → Sign In / Providers → Email**, disable "Enable sign ups", set the minimum password length to 8, keep email confirmation for recovery.
5. Put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` and set `VITE_DATA_MODE=supabase`.

> `0002_rls.sql` currently fails to parse (§10.1), so steps 3 and everything downstream cannot complete as written.

### 8.5 Creating the first administrator

Create the user in **Authentication → Users**, copy the UUID, then:

```sql
insert into public.profiles (id, full_name, role, is_active)
values ('<uuid>', 'Administrator', 'admin', true)
on conflict (id) do update set full_name = excluded.full_name, is_active = true;
```

There is no sign-up UI and no trigger that creates profiles automatically.

### 8.6 Device token generation and storage

Generate 32 random bytes, encode as base64url with the `bb_dev_` prefix, SHA-256 the token, and store **only the hash**:

```sql
insert into public.device_credentials (device_id, token_hash)
values (
  (select id from public.devices where device_code = 'BB-001'),
  '<hex-hash-of-token>'
)
on conflict (device_id) do update
  set token_hash = excluded.token_hash, rotated_at = now();
```

The plaintext token is shown once and kept only on the device.

### 8.7 Deploying the ingest Edge Function

```powershell
supabase login
supabase link --project-ref <ref>
supabase functions deploy ingest --no-verify-jwt
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

`--no-verify-jwt` is required because the endpoint authenticates a device token, not a Supabase user JWT.

### 8.8 Deploying the front end

| Host | Build | Output | Required rewrite |
|---|---|---|---|
Vercel | `npm run build` (preset: Vite) | `dist` | `/(.*)` → `/index.html` |
Netlify | `npm run build` | `dist` | `/* /index.html 200` |
Cloudflare Pages | `npm run build` | `dist` | SPA fallback enabled |

Set the `VITE_*` variables in the host dashboard. No hosting configuration is committed, so the rewrite must be created manually or deep links will 404.

### 8.9 Troubleshooting (from `README.md` §10)

| Symptom | Fix |
|---|---|
Login says "Incorrect email or password" | Check `.env.local`; restart `npm run dev` after editing env |
Overview is empty | The demo store has no data yet; wait for initialisation or clear `bb.mock.db.v1` |
"Wider screen needed" | Expected below 1024 px; the dashboard is desktop-only in v1 |
Machine never goes offline | The threshold is 90 s without a new `last_seen_at` |
Offline alert never appears (Supabase) | Check that `pg_cron` is enabled and the `mark-offline-devices` job is scheduled |
`npm` blocked by execution policy (Windows) | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |

---

## 9. Completion Status

### 9.1 How status was assigned

| Status | Meaning in this document |
|---|---|
**Done** | Implemented and running in the current build (type-checks, builds, and exercises real behaviour with no mock or placeholder), or a database object whose SQL is complete **and** executed. |
**Partial** | An implementation exists but is incomplete, mock-only, unused by the UI, or blocked from running. |
**Not started** | No implementation exists (a route that renders `null` still counts as Not started for the page content). |

Database objects are marked **Partial** because no migration has ever been applied to a real project and `0002_rls.sql` cannot run. If "Done" is defined as "the SQL file is complete and valid", all 14 tables and 18 functions move to Done; that alternative is noted so the table can be re-read either way.

### 9.2 Status table

#### Pages

| Item | Type | Status | Evidence |
|---|---|---|---|
`/login` — Sign in | Page | Partial | `src/features/auth/LoginPage.tsx` complete; `AuthProvider.signIn` returns an error unless `VITE_DATA_MODE=mock`, so Supabase sign-in is unavailable |
`/forgot-password` — Request recovery | Page | Partial | `ForgotPasswordPage.tsx` works with a browser-generated token; no email/Supabase call |
`/reset-password` — Set new password | Page | Partial | `ResetPasswordPage.tsx` consumes a localStorage token only |
`/` — Overview | Page | Partial | `OverviewPage.tsx` fully rendered but sourced from `@/lib/mock/*` (localStorage), hard-wired to one device; no realtime, error or empty state |
`/transactions` — Transactions | Page | Not started | `TransactionsPage.tsx` returns `null` |
`/alerts` — Alerts | Page | Not started | `AlertsPage.tsx` returns `null` |
`/analytics` — Analytics | Page | Not started | `AnalyticsPage.tsx` returns `null` |
`/health` — System Health | Page | Not started | `SystemHealthPage.tsx` returns `null` |
`/maintenance` — Maintenance | Page | Not started | `MaintenancePage.tsx` returns `null` |
`/lab-testing` — Lab Testing | Page | Not started | `LabTestingPage.tsx` returns `null` |
`/export` — Export | Page | Not started | `ExportPage.tsx` returns `null` |
`/devices` — Devices | Page | Not started | `DevicesPage.tsx` returns `null` |
`/settings` — Settings | Page | Not started | `SettingsPage.tsx` returns `null`; placeholder per `docs/ASSUMPTIONS.md` §38 |
`/help` — Help | Page | Not started | `HelpPage.tsx` returns `null`; no help content exists |
`/account` — My Account | Page | Partial | `AccountPage.tsx` complete for the localStorage credential store; no Supabase `updateUser` |
`*` — Page not found | Page | Done | `src/app/NotFoundPage.tsx` renders and links back to `/` |
Access denied (`RequireAuth`) | Page | Partial | `AccessDeniedPage` implemented, but `createSession` always yields `role='admin', isActive=true`, so the state is unreachable without editing `localStorage` |
`AppShell` — global chrome | Page (layout) | Done | `src/app/AppShell.tsx` + `nav.ts`; used by every authenticated route; verified in build |

#### Features

| Item | Type | Status | Evidence |
|---|---|---|---|
Administrator login | Feature | Partial | Mock credential store only (`src/features/auth/authStore.ts`); Supabase path returns an error |
Session persistence and restoration | Feature | Partial | `readSession()` on provider init; `localStorage` only |
Inactivity auto sign-out | Feature | Partial | Implemented in `AuthProvider`, but the window is the hard-coded `INACTIVITY_TIMEOUT_MS = 30 * 60_000`; `VITE_INACTIVITY_TIMEOUT_MIN` is ignored |
Cross-tab sign-out | Feature | Partial | `subscribeToStorage` on `bb.auth.session.v1`; no Supabase `onAuthStateChange` |
Password recovery | Feature | Partial | `issueRecoveryToken`/`consumeRecoveryToken` in the browser; no email delivery |
Change password | Feature | Partial | `setPassword()` in `authStore.ts`; browser-local |
Route guarding and access denied | Feature | Partial | `RequireAuth.tsx` works client-side; server gate not applied (see RLS row) |
Machine status monitoring | Feature | Partial | `MachineStatusCard.tsx`; data from the demo store; no realtime |
Bin-level monitoring (estimated) | Feature | Partial | `Gauge` with `estimated` on `OverviewPage.tsx`; demo data |
Jug-level monitoring and lockout chip | Feature | Partial | `Gauge` + `lockoutActive` badge; demo data |
Online/offline derivation and banner | Feature | Partial | `isOnline()` + banner in `OverviewPage.tsx`; server cron unexecuted |
Transaction KPIs | Feature | Partial | `getKpis()` in `src/lib/mock/queries.ts` (JS aggregation over demo data); `dashboard_kpis()` unused |
Open-alert list and acknowledge | Feature | Partial | `OpenAlertsCard.tsx` + `acknowledgeAlert()`; fixed note, 5 rows, demo store only |
Recent transactions | Feature | Partial | `RecentTransactionsCard.tsx`, newest 10 from the demo store |
Today's activity chart | Feature | Partial | `ActivityChart.tsx` + `getHourlyToday()` |
Transactions browser (filters, pagination, timeline, CSV) | Feature | Not started | No code in `src/features/transactions/` |
Alert log page | Feature | Not started | No code in `src/features/alerts/` |
Analytics dashboards | Feature | Not started | No code in `src/features/analytics/` |
System health and uptime metrics | Feature | Not started | No code in `src/features/health/` |
Maintenance history | Feature | Not started | No code in `src/features/maintenance/` |
Lab labelling and thesis metrics | Feature | Not started | No code in `src/features/labtest/` |
CSV export centre | Feature | Not started | No code in `src/features/export/`; `src/lib/csv.ts` is unused |
Device registry, settings and token rotation | Feature | Not started | No code in `src/features/devices/`; `rotate-device-token` not found |
Audit trail | Feature | Partial | `audit_log` + RPC writes in `0002_rls.sql`; local write in `actions.ts`; no viewer, no token/settings/device action writes |
Realtime push updates | Feature | Not started | No `channel()`/`postgres_changes` anywhere; publication only |
Phase (lab/pilot) filtering UI | Feature | Not started | `OverviewPage.tsx` always passes `'all'`; no control |
Device selection | Feature | Not started | Single hard-coded device id in `store.ts`/`OverviewPage.tsx` |
Global error handling (boundary/toasts/retry) | Feature | Not started | No ErrorBoundary, toast or retry code |
Responsive/mobile layout | Feature | Not started | `ViewportNotice` blocks <1024 px; mobile deferred |
Application shell and navigation | Feature | Done | `AppShell.tsx`, `nav.ts`, `router.tsx` |
Design-system primitives | Feature | Partial | 8 primitives + tokens exist; `DataTable`, `DateRange`, `Segmented`, `ChartCard`, `Drawer`, `Toast`, `EmptyState`, `StatCard` not found |
Data access layer (`features/*/api.ts`, TanStack Query) | Feature | Not started | No `api.ts`, no `useQuery`; `queryKeys.ts` unused |

#### Database tables

| Item | Type | Status | Evidence |
|---|---|---|---|
`profiles` | Table | Partial | Complete DDL in `0001_schema.sql` (lines 4–10); never applied; RLS file cannot run |
`app_settings` | Table | Partial | `0001_schema.sql` lines 28–32 + seed in `0005_seed.sql`; never applied |
`devices` | Table | Partial | `0001_schema.sql` lines 34–44; seed `BB-001` in `0005_seed.sql`; never applied |
`device_credentials` | Table | Partial | `0001_schema.sql` lines 46–51; `revoke all` in `0002_rls.sql` line 146 |
`device_state` | Table | Partial | `0001_schema.sql` lines 53–71; empty row seeded for `BB-001` |
`events` | Table | Partial | `0001_schema.sql` lines 73–91 with table comment |
`heartbeats` | Table | Partial | `0001_schema.sql` lines 93–104 |
`level_readings` | Table | Partial | `0001_schema.sql` lines 106–119 |
`transactions` | Table | Partial | `0001_schema.sql` lines 121–158 |
`alerts` | Table | Partial | `0001_schema.sql` lines 160–188 incl. partial unique index |
`maintenance_events` | Table | Partial | `0001_schema.sql` lines 190–201 |
`lab_alert_trials` | Table | Partial | `0001_schema.sql` lines 203–214 |
`ingest_errors` | Table | Partial | `0001_schema.sql` lines 216–223 |
`audit_log` | Table | Partial | `0001_schema.sql` lines 225–232 |

#### Database functions, triggers and policies

| Item | Type | Status | Evidence |
|---|---|---|---|
`is_admin()` | Function | Partial | `0001_schema.sql` lines 12–26; used by all policies; never executed |
`acknowledge_alert()` | Function (RPC) | Partial | `0002_rls.sql` lines 164–193; inside the file that fails to parse |
`label_transaction()` | Function (RPC) | Partial | `0002_rls.sql` lines 195–245 |
`add_maintenance_note()` | Function (RPC) | Partial | `0002_rls.sql` lines 247–274 |
`log_export()` | Function (RPC) | Partial | `0002_rls.sql` lines 276–300 |
`dashboard_kpis()` | Function | Partial | `0003_functions.sql` lines 2–38; never executed, not called by the UI |
`daily_summary()` | Function | Partial | `0003_functions.sql` lines 40–88 |
`hourly_distribution()` | Function | Partial | `0003_functions.sql` lines 90–111 |
`rejection_reasons()` | Function | Partial | `0003_functions.sql` lines 113–145 |
`temperature_counts()` | Function | Partial | `0003_functions.sql` lines 147–166 |
`latency_series()` | Function | Partial | `0003_functions.sql` lines 168–197 |
`latency_overall()` | Function | Partial | `0003_functions.sql` lines 199–222 |
`device_uptime()` | Function | Partial | `0003_functions.sql` lines 224–323; NULL-handling documented in `docs/ASSUMPTIONS.md` §5 |
`outages()` | Function | Partial | `0003_functions.sql` lines 325–353 |
`ingest_delay_stats()` | Function | Partial | `0003_functions.sql` lines 355–378 |
`lab_metrics()` | Function | Partial | `0003_functions.sql` lines 380–560 |
`ingest_events()` | Function | Partial | `0006_ingest_events.sql` lines 2–480; never executed |
`mark_offline_devices()` | Function | Partial | `0004_cron.sql` lines 4–55; never scheduled in a live project |
`devices_guard_admin_update` trigger | Trigger | Partial | `0002_rls.sql` lines 102–129; unreachable until the file parses |
`app_settings_touch_updated_at` trigger | Trigger | Partial | `0002_rls.sql` lines 131–144 |
RLS policy set (16 policies, 14 tables) | Security policy | Partial | `0002_rls.sql` lines 2–97; file has a syntax error at lines 99–101, so no policy is created |
`pg_cron` schedule `mark-offline-devices` | Scheduled job | Partial | `0004_cron.sql` lines 62–77; conditional on the extension, never run |
Seed data (`app_settings`, `BB-001`, state row) | Seed data | Partial | `0005_seed.sql`; never applied |

#### Integrations

| Item | Type | Status | Evidence |
|---|---|---|---|
Supabase Auth | Integration | Partial | `src/lib/supabase.ts` configures auth (PKCE, persist, refresh); `AuthProvider` never calls it and rejects non-mock sign-in |
Supabase Postgres / PostgREST | Integration | Partial | Schema, RLS and RPC SQL written; zero queries in `src/`; `getSupabase()` unused |
Edge Function `ingest` | Integration | Partial | `supabase/functions/ingest/index.ts` complete; never deployed or executed (`docs/ASSUMPTIONS.md` §27) |
Supabase Realtime | Integration | Not started | Publication added in `0002_rls.sql` lines 312–330; no client subscription |
Supabase Storage | Integration | Not started | Not used — no bucket definitions, no storage calls |
`pg_cron` offline detector | Integration | Partial | `0004_cron.sql`; needs the extension enabled and a live project |
Supabase email recovery | Integration | Not started | No `resetPasswordForEmail` call |
Device → ingest → database, end to end | Integration | Partial | Both halves written and mutually consistent in intent; never run together; SQL and mock differ on terminal-state handling (§10.2) |
TanStack Query server-state layer | Integration | Not started | `QueryClientProvider` configured in `providers.tsx`; no query or mutation |
Static hosting deployment | Integration | Not started | No host config file; `README.md` §6.5 states nothing has been deployed |
Production build (`npm run build`) | Integration | Done | `build.log`: `tsc -b && vite build` succeeded, 2 508 modules, 811.56 kB JS + 27.38 kB CSS |
Type-check pipeline (`npm run typecheck`) | Integration | Done | `tsc -b` with strict app + node projects passes (same build log) |

### 9.3 Summary

| Category | Items | Done | Partial | Not started |
|---|---|---|---|---|
Pages | 18 | 2 | 6 | 10 |
Features | 32 | 1 | 17 | 14 |
Database tables | 14 | 0 | 14 | 0 |
Database functions / triggers / policies / cron / seed | 23 | 0 | 23 | 0 |
Integrations | 12 | 2 | 5 | 5 |
**Total** | **99** | **5** | **65** | **29** |

Percentages of the 99 tracked items:

| Status | Count | Share |
|---|---|---|
Done | 5 | 5.1 % |
Partial | 65 | 65.7 % |
Not started | 29 | 29.3 % |

Reading the numbers by layer:

| Layer | Done | Partial | Not started | Reading |
|---|---|---|---|---|
Pages (18) | 2 | 6 | 10 | The shell, the 404 page and three auth screens exist; only the Overview renders machine data, and from the demo store |
Features (32) | 1 | 17 | 14 | Auth, status, levels and Overview metrics work in mock form; browsing, analytics, health, lab and export do not exist |
Database (37) | 0 | 37 | 0 | Fully specified in SQL, never executed |
Integrations (12) | 2 | 5 | 5 | Build and type-check work; nothing else runs end to end |

### 9.4 What remains to be built

**Blocking (nothing works end to end until these are done)**

1. Fix the unterminated comment block in `supabase/migrations/0002_rls.sql` (lines 99–101) and re-run migrations `0001`→`0006` on a real project; confirm every table, policy, trigger and function exists.
2. Implement Supabase sign-in/sign-out (`signInWithPassword`, profile lookup, `onAuthStateChange`, `updateUser`, `resetPasswordForEmail`) and make `RequireAuth` check the real `profiles` row.
3. Replace the direct `@/lib/mock/*` imports in pages with TanStack Query hooks in `features/*/api.ts` backed by Supabase.
4. Deploy the `ingest` Edge Function with `--no-verify-jwt` and set `SUPABASE_SERVICE_ROLE_KEY`; verify token rejection returns 401 and duplicates return as duplicates.

**Pages (10 empty components, plus Overview rework)**

5. Transactions: server-side pagination, URL-synced filters, row drawer with event timeline, per-filter CSV.
6. Alerts: counters, Open/All tabs, four filters, SMS column with the N/A tooltip, acknowledge with note, CSV.
7. Analytics: seven chart widgets with table-view toggles and empty states (one additional SQL function needed for the detection-confidence histogram).
8. System Health: uptime cards, outage list, heartbeat timeline, latency and ingest delay, signal charts, sensor-error and ingest-error logs, SMS reliability.
9. Maintenance: summary cards and event timeline with note editing.
10. Lab Testing: label queue form plus metric cards, confusion-matrix heat grid, alert-trial table, metrics CSV and printable summary.
11. Export: seven dataset cards, chunked fetch (1,000 rows) with progress and cancel, `log_export` call.
12. Devices: registry table with editable name/location/phase/active, `rotate-device-token` Edge Function and one-time token display, ingest URL + curl snippet, `offline_after_s`/`heartbeat_s` editor with the `offline_after_s ≥ 2 × heartbeat_s` rule.
13. Settings and Help: content still undefined ("Not found in the codebase").
14. Overview cleanup: remove the hard-coded device id, add error and empty states, fix the `0.0 %` rejection rate when there is no data.

**Cross-cutting**

15. Realtime subscriptions plus the connection badge and 10 s polling fallback.
16. Phase filter and device selector in the shell, wired into every query.
17. Global error boundary, toast region, and per-page retry.
18. Responsive layout (or a formally accepted desktop-only scope).
19. Generated database types committed and used instead of hand-written camelCase types.
20. Automated tests: CSV escaping, Asia/Manila day/week helpers, status derivation (Vitest), plus documented SQL checks for KPIs, uptime and lab metrics.
21. Linting/formatting configuration and a CI job that type-checks, tests and applies migrations to a scratch database.
22. Hosting configuration (SPA rewrite) and an actual deployment.
23. Audit coverage for token rotation, settings changes and device updates; an audit viewer.
24. Admin write paths in the UI for `acknowledge_alert`, `label_transaction`, `add_maintenance_note`, `log_export`.

---

## 10. Known Issues and Gaps

### 10.1 Blocking defects

| # | Issue | Evidence | Effect |
|---|---|---|---|
1 | **`0002_rls.sql` does not parse.** Lines 99–101 are a comment block that opens with `*` instead of `/*`. | `supabase/migrations/0002_rls.sql`, after the `admins can update devices` policy | The entire migration aborts: no RLS is enabled, no policy exists, no trigger, no admin RPC, no grant/revoke, no realtime publication. Every downstream security claim is unrealised. |
2 | **No migration has ever been executed** and the Edge Function has never been deployed. | `docs/ASSUMPTIONS.md` §27; `README.md` §6.5 | The database layer is entirely unverified. Syntax errors beyond the first one will only surface on the first run. |
3 | **Supabase sign-in is not implemented.** `signIn` returns an error when `isMockMode` is false. | `src/features/auth/AuthProvider.tsx` lines 61–66 | Setting `VITE_DATA_MODE=supabase` locks every user out of the dashboard. |
4 | **No page reads Supabase.** `getSupabase()` is defined but never imported by a feature. | `grep` for `getSupabase` finds only `src/lib/supabase.ts` | The dashboard cannot show real machine data at all today. |

### 10.2 Functional bugs

| # | Issue | Evidence | Effect |
|---|---|---|---|
5 | Inactivity timeout is hard-coded and ignores its environment variable. | `authStore.ts`: `INACTIVITY_TIMEOUT_MS = 30 * 60_000`; `env.inactivityTimeoutMin` is only used in the login notice | Setting `VITE_INACTIVITY_TIMEOUT_MIN` has no effect, contradicting `AGENTS.md` rule 4. |
6 | SQL and TypeScript ingest disagree on terminal states. | `0006_ingest_events.sql` lines 296–303: a later `bottle_validation` sets `final_status = excluded.final_status` whenever `coalesce(completed_at, started_at) < v_occurred`, which can turn `rejected` back into `in_progress`. `src/lib/mock/ingest.ts` `markTerminal()` correctly refuses that. | In production, a late non-terminal event can revert a rejected transaction; the demo behaves differently from the server. |
7 | Overview shows `0.0%` rejection rate when there are no transactions. | `OverviewPage.tsx` lines 48–49: `attempted === 0 ? 0 : …`, rendered with `toFixed(1)` | Violates the "missing values are never zero" rule (`docs/ASSUMPTIONS.md` §5). |
8 | `formatRelative` reports a timestamp up to 60 s in the future as "just now". | `src/lib/time.ts` lines 74–76 | Weakens the clock-skew rule in `DASHBOARD_SPEC.md` §14. |
9 | The >100-events guard in `ingest_events` raises out of the function instead of reporting per-event rejections. | `0006_ingest_events.sql` lines 33–40 (`raise`/`exit` before the per-event exception block, plus dead `v_rejected` assignment) | A 101-event batch produces a 500-class RPC error, not an `accepted/duplicates/rejected` response. |
10 | Future-timestamp clamping happens twice, and the Edge Function's clamp hides the data-quality record. | `supabase/functions/ingest/index.ts` lines 138–146 clamp before the RPC; `0006_ingest_events.sql` lines 75–84 only log when *it* clamps | Clock-skewed events arrive already repaired, so no `ingest_errors` warning is written for them. |
11 | Body-size guard compares characters, not bytes. | `functions/ingest/index.ts` line 94 (`raw.length > MAX_BODY_BYTES`); `content-length` may be absent | A multi-byte payload slightly over 256 KB can pass. |
12 | `readSession()` re-syncs `fullName` but never re-checks `isActive` against a server. | `authStore.ts` lines 102–117 | Deactivating an admin in the database does not end an existing session until the token expires. |
13 | `createSession` always writes `role: 'admin'` and the credential store's `isActive`. | `authStore.ts` lines 146–157 | The Access-denied state is unreachable in mock mode, so the guard's negative path is untested. |
14 | The Overview returns `null` when the device or state row is missing. | `OverviewPage.tsx` line 39 | Blank page with no explanation, instead of an empty state. |
15 | Empty lists render nothing at all. | `OpenAlertsCard.tsx` line 74 (`alerts.length > 0 && …`); `RecentTransactionsCard.tsx` rows loop over an empty array | No "No data yet" text anywhere, contrary to `AGENTS.md` §2 rule 8 and §6 state requirements. |
16 | A `sensor_error` alert with `code='ok'` is stored already resolved and therefore never appears as open. | `0006_ingest_events.sql` lines 393–408 | Intended behaviour for auto-resolution, but it means an "ok" event cannot clear a previously open sensor alert — it inserts a second, already-resolved row instead. |
17 | The `alerts_one_open` unique index keys on `coalesce(details->>'sensor','')`; alert inserts use bare `on conflict do nothing`. | `0001_schema.sql` lines 184–186; `0006_ingest_events.sql` line 391 | Works, but a suppressed duplicate is still reported as `accepted`, so the device deletes an event the dashboard never surfaced. |

### 10.3 Hard-coded values and mock data

| # | Issue | Evidence |
|---|---|---|
18 | Every Overview number comes from the browser store (`localStorage` key `bb.mock.db.v1`), not from the database. | `OverviewPage.tsx` imports `@/lib/mock/queries`; `src/lib/mock/store.ts` |
19 | One device only: `MOCK_DEVICE_ID = 'mock-device-0001'` and `MOCK_DEVICE_CODE = 'BB-001'` are constants used by pages and queries. | `src/lib/mock/store.ts` lines 5–6; `OverviewPage.tsx` |
20 | The acknowledge note is a literal string. | `OverviewPage.tsx` line 181: `'Acknowledged from the overview'` |
21 | The acknowledged actor is a literal id. | `src/lib/mock/actions.ts` line 8: `'mock-admin-0001'` |
22 | Default machine configuration (150 mL, 15 s, 10 s, 20 s, 20 %, 90 %) is duplicated as a fallback constant in the client. | `src/lib/mock/store.ts` `DEFAULT_CONFIG` |
23 | Demo-store retention silently truncates data (1 500 events, 3 000 transactions, 800 level readings, 500 alerts). | `src/lib/mock/store.ts` `RETENTION`; `ingest.ts` calls `trimInPlace` |
24 | Mock credentials carry hard-coded fallbacks in source. | `src/lib/env.ts` lines 65–72 (`?? 'admin@gmail.com'`, `?? '1234'`, `?? 'AC Sabangan'`) |

### 10.4 Missing validation and error handling

| # | Issue | Evidence |
|---|---|---|
25 | No global error boundary. | No `ErrorBoundary` in `src/` |
26 | No toast/notification system. | No toast component or provider |
27 | No retry affordance on any page. | `OverviewPage` has no error branch |
28 | The offline banner is the only warning state; there is no "stale data" treatment outside the Overview, and `level_readings.was_clamped` is never shown. | `Gauge.tsx` handles `offline` only; no component reads `wasClamped` |
29 | No row-level data-quality indicators, no clock-skew icon. | `DASHBOARD_SPEC.md` §14 requires both; neither exists in `src/` |
30 | Password length is validated only in the UI and in `AuthProvider`; the mock store itself accepts any password via `setPassword`. | `authStore.ts` `setPassword`; `docs/ASSUMPTIONS.md` §22 |
31 | The Edge Function has no rate limiting, no per-device throttle and no CAPTCHA-style protection on token guessing. | `functions/ingest/index.ts` |
32 | The ingest function returns `500` on a missing secret but logs the reason; it never logs the token (good) but also never logs which device failed. | `functions/ingest/index.ts` lines 84–89 |

### 10.5 Security concerns

| # | Concern | Evidence | Severity |
|---|---|---|---|
33 | The mock "hash" is FNV-1a, 32 bits, unsalted. | `authStore.ts` `hashPassword` | High in any mode where mock auth is exposed |
34 | The session is a plain JSON object in `localStorage` that any script (or user) can edit to `role:'admin', isActive:true`. | `authStore.ts` `writeSession`/`readSession` | High for a deployed mock build |
35 | Demo credentials are compiled into the bundle through `VITE_*` variables, and fallbacks are hard-coded in `src/lib/env.ts`. | `.env.example`, `env.ts` | High if a mock build is published |
36 | Device tokens are stored as plain SHA-256 without a salt or keyed HMAC; the token is high-entropy, which mitigates but does not remove the risk if the table leaks. | `README.md` §6.4, `functions/ingest/index.ts` | Medium |
37 | `device_credentials` protection depends on `0002_rls.sql` — the file that cannot run. | `0002_rls.sql` lines 5, 146 | High until fixed |
38 | The ingest endpoint runs with JWT verification disabled; the only gate is the bearer token. | `README.md` §6.5 | Medium |
39 | `audit_log.action` has no `check` constraint, so the vocabulary is convention only. | `0001_schema.sql` lines 225–232 | Low |
40 | `lab_alert_trials` is directly insertable by any admin without an audit entry (a documented deviation). | `docs/ASSUMPTIONS.md` §15 | Low |

### 10.6 Tooling, testing and documentation gaps

| # | Issue | Evidence |
|---|---|---|
41 | No automated tests of any kind, although `AGENTS.md` §8 requires unit tests for CSV escaping, Asia/Manila windows, status derivation and SQL spot checks. | `package.json` has no `test` script; no test files |
42 | No linter or formatter. | No ESLint/Prettier/Biome config or dependency |
43 | No CI pipeline, so the broken migration was never caught. | No workflow files |
44 | Generated database types are missing, contrary to `AGENTS.md` §6. | No `database.types.ts`; `src/lib/mock/types.ts` is hand-written |
45 | No `features/*/api.ts` layer, no `useQuery`, and `src/lib/queryKeys.ts` is dead code. | `src/lib/queryKeys.ts`; `src/app/providers.tsx` |
46 | `src/lib/csv.ts` is complete but unused; no test exercises it. | grep finds no importer |
47 | Dead exports: `getStats`, `getRecentAlerts`, `useMockDbSelector`, `formatLocalForExport`, `supabaseReady`, `AuthStatus`, `SignOutReason: 'expired'`, `Modal` (only used by an out-of-scope page). | `src/lib/mock/queries.ts`, `useMockDb.ts`, `time.ts`, `supabase.ts`, `AuthProvider.tsx`, `authStore.ts`, `components/ui/Modal.tsx` |
48 | `README.md` §8 still describes phases 5–8 as "next"/"todo" while the repository contains later work; the status table is stale. | `README.md` lines 221–236 |
49 | The single production chunk is 811.56 kB (235.98 kB gzipped) with a chunk-size warning. | `build.log` |
50 | No TODO/FIXME comments exist because all source files are comment-free by project rule, so intent is only recoverable from the spec files. | `docs/ASSUMPTIONS.md` §31 |

---

## 11. Possible Risks

| # | Risk | Area | Likelihood | Impact | Suggested mitigation or test |
|---|---|---|---|---|---|
R1 | RLS migration cannot execute, leaving every table readable/writable by the anon key if the table grants exist | database | High | High | Add the missing `/*`; apply migrations to a scratch project in CI; assert `relrowsecurity` is true on all 14 tables and that an anon key returns zero rows |
R2 | Unexecuted SQL hides further syntax or semantic errors (functions, triggers, cron) | database | High | High | Apply `0001`→`0006` to a throwaway Supabase project and run one smoke query per function; seed known rows and compare results with hand calculations |
R3 | Browser-only authentication (control store in `localStorage`, weak hash, editable session) | auth | High | High | Never ship a mock build; wire Supabase Auth before publishing; add a build-time guard that refuses `VITE_DATA_MODE=mock` in production |
R4 | Supabase sign-in path does not exist, so production mode cannot authenticate anyone | auth | High | High | Implement `signInWithPassword` + `profiles` lookup + `onAuthStateChange`; test wrong password, inactive profile, missing profile |
R5 | Inactivity timeout ignores configuration | auth | Medium | Low | Read `VITE_INACTIVITY_TIMEOUT_MIN` inside the session expiry; unit-test with a mocked clock |
R6 | Deactivated admin keeps a live session until it expires | auth | Medium | Medium | Re-check `profiles.is_active` on a short interval or on every guarded navigation; test by deactivating a user mid-session |
R7 | No brute-force protection or lockout on the login form | auth | Medium | High | Rely on (and document) Supabase Auth rate limits; add client-side throttling and generic errors; monitor failed attempts |
R8 | Ingest accepts any caller that holds a token; token hashing is unsalted SHA-256 and there is no per-device rate limit | backend | Medium | High | Keyed HMAC or Argon2id hashing, per-device quotas, alerting on 401 spikes, scheduled rotation |
R9 | Malformed or hostile event batches (bad types, negative latencies, absurd levels, >100 events) | data flow | Medium | Medium | Fuzz the endpoint with a matrix of invalid payloads; assert per-event rejection, `ingest_errors` rows and a 200 response |
R10 | SQL and client ingest rules disagree on terminal states, so replayed/out-of-order events can reopen a rejected transaction | data flow | Medium | Medium | Port the mock's `markTerminal` guard into `0006`; add a replay test that sends events in reverse order and compares results |
R11 | Backfilled or clock-skewed events distort KPIs, uptime and "today" counts | data flow | Medium | Medium | Test with future-dated, duplicated and shuffled batches; keep both `occurred_at` and `received_at` in every export and chart |
R12 | No realtime; the UI only re-renders on a timer, so data can look live while it is stale | realtime | High | Medium | Subscribe to the four published tables; add the Live/Reconnecting/Polling badge; test by dropping the network and reconnecting |
R13 | Realtime subscription gaps or RLS misconfiguration silently deliver nothing | realtime | Medium | Medium | Assert the publication contents and policy coverage; poll as a fallback every 10 s |
R14 | Large datasets: no pagination, client-side slicing, 3 000-row retail cap, no chunked export | frontend | High | Medium | Server-side pagination and SQL aggregation; load-test with 100 000 transactions; instrument query durations |
R15 | Single 811 kB bundle, no code splitting, slow first paint on campus Wi-Fi | frontend | Medium | Low | Route-level `lazy()` imports, `manualChunks` for Recharts and Supabase, budget check in CI |
R16 | Desktop-only layout: a blanket "Wider screen needed" overlay below 1024 px | frontend | High | Medium | Either implement responsive layouts or obtain explicit acceptance of the desktop-only scope for the defence |
R17 | No error boundary, toast or retry; one thrown render blanks the app | frontend | High | Medium | Add a top-level and per-route error boundary, a toast provider and retry buttons; test by forcing a query failure |
R18 | Missing empty states make an unconfigured system look broken | frontend | Medium | Low | Render explicit "No data yet" empty states with a call to action; visual test each card with zero rows |
R19 | Dependency drift: Edge Function pins `@supabase/supabase-js@2.45.4` and `zod@3.23.8` via esm.sh while the app uses 2.119.0 / 3.25.76 | deployment | Medium | Medium | Pin and periodically bump both sides; use an import map; add a dependency audit step |
R20 | Reliance on Supabase free tier (project pause after inactivity, realtime message and request limits) | deployment | Medium | High | Document the limits; keep the project awake during the pilot; upgrade before the defence; have a local export of the data |
R21 | No hosting configuration; SPA rewrites are manual, so deep links and refreshes can 404 | deployment | Medium | Medium | Commit `vercel.json`/`_redirects`; test a hard refresh on `/lab-testing` after deploy |
R22 | No automated tests or CI, so regressions (like the broken migration) ship unnoticed | deployment | High | Medium | Add Vitest for CSV/time/status helpers and a migration smoke test in CI; require the build to pass on every change |
R23 | Audit trail incomplete: token rotation, settings changes and device updates have no write path, and there is no viewer | backend | Medium | Medium | Implement the remaining audit writes inside the RPCs/triggers and add an audit view for administrators |
R24 | Alert accuracy evidence depends on `lab_alert_trials`, which can be inserted without validation beyond a check constraint and without an audit row | database | Low | Medium | Add server-side validation and an audit entry when trials are created |
R25 | Timezone drift: the server hard-codes `Asia/Manila` while the client reads `VITE_APP_TIMEZONE` | data flow | Low | Medium | Fix the server timezone as the single source of truth and validate the client value at startup; unit-test DST-free boundaries |
R26 | Device/last-seen semantics: `last_seen_at` uses `received_at`, so a device that only backfills still looks online | data flow | Medium | Medium | Document the semantics in the UI tooltip; optionally show "backlog" using `queue_depth` and ingest delay |
R27 | Unfinished pages could be mistaken for broken ones during evaluation | deployment | Medium | High | Keep the "Not started" list visible to the panel, or hide unfinished routes until implemented |
R28 | General: no backup/restore or data-retention policy is defined for thesis data | deployment (General) | Low | High | Take a scheduled `pg_dump` before the pilot; document retention in the README |

---

## 12. Test Plan Reference

This section turns the system description into test-plan content. It is written so each subsection can be copied into the corresponding numbered section of the software test plan.

**Basis of every statement:** the code, SQL, specification files and the existing `test-cases/*.csv` suites described in §1–§11. Three kinds of item are explicitly labelled:

- **From the system** — verifiable in the repository today (features, limits, thresholds, schema, endpoints).
- **Planning assumption** — effort figures, staffing, week numbers and dates. The repository contains no calendar, staffing plan or effort record, so these are proposals derived from the build order in `AGENTS.md` §7 and the remaining-work list in §9.4.
- **Not found in the codebase** — where the system genuinely does not define something (for example calendar dates or a delivery mailbox).

### 12.1 Abstract

Bote-Bayad is an IoT reverse vending machine that exchanges one validated empty PET bottle for a fixed volume of refill water, and this project delivers its administrator web dashboard: the only software through which staff observe the machine, review its transactions, manage its alerts, compute thesis evaluation metrics and export evidence. The dashboard is a React 18 + TypeScript single-page application built with Vite and Tailwind, backed by Supabase (PostgreSQL, Auth, Realtime and Edge Functions). Fourteen relational tables store the machine registry, its latest state, an append-only event log, heartbeats, level readings, transactions, alerts, maintenance events, lab trials, ingest errors and an audit trail; sixteen row-level security policies restrict every read to an active administrator, and eighteen SQL functions perform all aggregation (KPI, daily summary, hourly distribution, rejection reasons, temperature mix, latency percentiles, uptime, outages, ingest delay and laboratory metrics). Machine data enters through an HTTPS Edge Function that authenticates a per-device bearer token, validates the batch with Zod, and applies it idempotently through a single SQL function that tolerates duplicates, out-of-order delivery and backfill. This document records the completed system, its measured implementation state (99 tracked items: 5 Done, 65 Partial, 29 Not started), its fifty known issues and twenty-eight risks, and the complete test plan needed to verify it: test types, features in and out of scope, objectives, suspension and exit criteria, system and human resources, the test environment, task estimates, schedule and deliverables.

### 12.2 Introduction

**Purpose of the test plan.** To define how the Bote-Bayad Admin Dashboard is verified before, during and after laboratory and pilot testing, so that every claim in the thesis — machine status, bin and jug levels, transaction counts, rejection reasons, water dispensed, alert and SMS delivery, uptime, latency and classification accuracy — is supported by an executed test rather than an assertion.

**Scope of the system under test.** The dashboard front end (12 authenticated page routes, 3 public auth routes, 1 error route), the Supabase schema and security model, the administrative SQL functions, the device ingest endpoint, the scheduled offline detector, and the CSV export path. The front end is a desktop web application supporting viewports of 1024 px and wider; the backend is a hosted Supabase project.

**Out of scope.** The machine, its firmware, its sensors, its local display, the bottle-detection model, depositor identification and user-acceptance survey mechanics (see §1.5 and §12.6).

**Relationship to the other project documents.** `AGENTS.md` defines the hard rules and build order; `DASHBOARD_SPEC.md` defines page behaviour; `DATABASE_AND_API.md` defines the schema, security and ingest contract; `DESIGN_SYSTEM.md` defines the visual and accessibility bars; `docs/ASSUMPTIONS.md` records every decision where those documents were silent; `README.md` documents setup and deployment; this document consolidates the implementation state (§9, §10, §11) and the test plan (§12); `test-cases/*.csv` holds the 98 written test cases.

**How to read the status columns.** "Partial" means an implementation exists but is mock-only, unused or blocked from running; "Not started" means no implementation exists. A test case for a "Not started" item is written but cannot execute yet; it becomes executable when the corresponding row in §9.2 turns to Done.

### 12.3 Application Overview

The dashboard is organised around one machine and one role.

| Layer | What it is | Key detail |
|---|---|---|
Front end | React SPA, 12 authenticated routes + 3 auth routes + 404 | Sidebar shell with a live Asia/Manila clock; desktop-only (≥1024 px); Tailwind design tokens |
Data access | TanStack Query provider configured; pages currently read an in-browser store | No `useQuery` exists yet (§6.32) |
Authentication | Email + password; single `admin` role from `profiles` | Route guard + `is_admin()` in every RLS policy; 30-minute inactivity sign-out |
Database | 14 tables, 16 RLS policies, 18 functions, 2 triggers, 6 migrations | All timestamps UTC, all reports in Asia/Manila |
Ingest | `POST /functions/v1/ingest`, Bearer `bb_dev_<token>`, ≤100 events, ≤256 KB, 5-minute future tolerance | Idempotent on `(device_id, event_uid)`; per-event accept/duplicate/reject |
Live data | Publication on `devices`, `device_state`, `alerts`, `transactions` | Client subscription not yet written; Overview re-evaluates every 5 s |
Scheduled job | `pg_cron` every minute → `mark_offline_devices()` | One `device_offline` alert per outage, `sms_status='not_applicable'` |
Exports | Client-side CSV with BOM, CRLF, injection guard | Seven datasets defined; page not built |

Functional areas and their implementation state (full detail in §5 and §6):

| # | Area | Page(s) | State |
|---|---|---|---|
1 | Authentication and session | `/login`, `/forgot-password`, `/reset-password`, `/account` | Partial
2 | Machine status and levels | `/` (status card, two gauges, offline banner) | Partial
3 | Transaction KPIs and activity | `/` (four KPI cards, hourly chart, recent table) | Partial
4 | Alert review and acknowledgement | `/` (open alerts card), `/alerts` | Partial / Not started
5 | Transaction browsing | `/transactions` | Not started
6 | Analytics | `/analytics` | Not started
7 | Reliability and latency | `/health` | Not started
8 | Maintenance history | `/maintenance` | Not started
9 | Laboratory labelling and metrics | `/lab-testing` | Not started
10 | Data export | `/export` | Not started
11 | Device registry and token rotation | `/devices` | Not started
12 | Settings and help | `/settings`, `/help` | Not started

### 12.4 Test Type (template 1.1)

The system needs the following test types. The "Cases" column points at the module in `test-cases/`; "Automation" states what exists today.

| Test type | What it verifies in this system | Technique | Cases | Automation |
|---|---|---|---|---|
**Functional** | Every page does what §5 says: forms validate, badges and counts render the correct values, buttons perform their action, guards redirect | Manual black-box execution of step-by-step cases | All 10 modules (98 cases) | None
**Integration** | Device → Edge Function → `ingest_events` → tables → page; CSV download opens in Excel; RPC called from the UI writes `audit_log` | End-to-end batch POSTs followed by SQL verification | 10_Device_Ingest_and_Data_Integrity (10 cases) | None
**Data integrity and idempotency** | Replaying a batch creates no duplicate rows; out-of-order and backfilled events do not move `last_seen_at` backwards or reopen terminal transactions; percentages clamp; duplicates reported as duplicates | Replay, shuffle, backdate, poison payloads | 10 (shared) | None
**Security and access control** | Anonymous and non-admin sessions read zero rows; `device_credentials` is unreachable; a bad token returns 401; admin-only RPCs reject non-admins; audit rows are written | Negative testing with anon key, non-admin user, invalid token, direct PostgREST calls | 01_Authentication_and_Access_Control (19 cases) | None
**Reliability and availability** | Offline detection flips within 90 s; the offline alert appears once; auto-resolution on heartbeat, level recovery and maintenance; realtime reconnect behaviour | Stop the event source, resume it, inspect alerts and timestamps | 02 (15), 04 (8), 06 (8) | None
**Accuracy and computation** | KPI, uptime, latency percentiles and lab metrics match independent hand/SQL calculations to the stated precision | Independent SQL query written by the tester, compared with the page | 05 (7), 08 (9) | None
**Performance and capacity** | Table pagination and export remain usable at volume; the SPA loads acceptably on campus Wi-Fi; a 100-event ingest batch completes inside the function timeout | Timed runs against a seeded dataset; bundle-size inspection | Not yet written | Bundle size observable in `build.log` (811.56 kB, 235.98 kB gzip)
**Usability and accessibility** | Status never conveyed by colour alone; keyboard reachability and visible focus; `role="meter"` values; contrast; 1024 px layout without horizontal page scroll | Heuristic review plus keyboard-only walkthrough | 02, 03, 05, 09 | None
**Compatibility and responsive** | Supported browsers render identically; the "Wider screen needed" notice appears below 1024 px; no layout break at 1024/1280/1366/1440/1920 px | Cross-browser matrix at the five widths | Not yet written | None
**Regression** | Fixing one defect does not break a passing area; migrations remain idempotent when re-run | Re-execution of the full suite after each change | All modules | None
**Installation and build** | Clean install, type-check and production build succeed from the lockfile | `npm install`, `npm run typecheck`, `npm run build` on a clean clone | Not yet written | **Automated**: `tsc -b` + `vite build` (the only automated gate today)
**User acceptance** | An administrator and the panel can complete the real tasks (sign in, read status, acknowledge an alert, label a trial, export a dataset) without assistance | Task-based observation with the panel | Derived from 01–09 | None

Notes on test-type coverage:

- Only two checks are automated today: the TypeScript project build and the Vite production build. There is no unit-test framework, no end-to-end framework and no CI pipeline (§10.6).
- Security testing is not optional for this system: the client guard is only a convenience, and the real gate is row-level security, which has never been applied to a database (§10.1).
- Accuracy testing requires an independent calculation, not a re-read of the UI, because the same SQL function that produces a figure could be wrong.

### 12.5 Features to be Tested (template 1.2.1)

Ten modules and 98 cases already exist in `test-cases/`, written against the same specification this document describes.

| # | Module | File | Cases | Declared categories | Features covered | Executable today | Blocker |
|---|---|---|---|---|---|---|---|
1 | Authentication and Access Control | `01_Authentication_and_Access_Control.csv` | 19 | Functionality, Security | Login, generic errors, show/hide password, forgot/reset, inactivity sign-out, cross-tab logout, route guard, access denied, RLS negative tests | Partly (mock auth only) | Supabase sign-in not implemented (§10.1 #3)
2 | Dashboard Overview | `02_Dashboard_Overview.csv` | 15 | Functionality, Usability, Reliability | Status card, level bars, KPI cards, activity chart, open alerts, recent transactions, offline banner, lockout chip | Yes, on demo data | Realtime cases blocked (§10.1 #4)
3 | Transactions | `03_Transactions.csv` | 7 | Functionality, Usability | Table columns, filters, URL state, pagination, timeline drawer, per-filter CSV | No | Page returns `null` (§9.2)
4 | Alerts and Notifications | `04_Alerts_and_Notifications.csv` | 8 | Functionality, Reliability | Counters, tabs, filters, SMS column and N/A tooltip, acknowledge with note, auto-resolution, CSV | No | Page returns `null`
5 | Analytics | `05_Analytics.csv` | 7 | Functionality, Usability | Acceptance over time, rejection reasons, temperature mix, peak hours, water per day, latency, confidence distribution | No | Page returns `null`
6 | System Health | `06_System_Health.csv` | 8 | Reliability, Functionality | Uptime and connectivity percentages, outage list, heartbeat timeline, latency, ingest delay, signal, sensor errors, ingest rejections, SMS reliability | No | Page returns `null`
7 | Maintenance and Devices | `07_Maintenance_and_Devices.csv` | 8 | Functionality, Security | Maintenance timeline and cards, note editing, device registry edits, token rotation, settings validation | No | Pages return `null`
8 | Lab Testing and Evaluation Metrics | `08_Lab_Testing_and_Evaluation_Metrics.csv` | 9 | Functionality, Accuracy | Label queue, accuracy, confusion matrix, per-class precision/recall, rejection rates, false accept/reject, dispensing precision, response time, alert trials, metrics CSV | No | Page returns `null`
9 | Data Export | `09_Data_Export.csv` | 7 | Functionality, Usability | Seven datasets, date and phase filters, BOM/CRLF, injection guard, dual timestamps, filename, audit entry, Excel compatibility | No | Page returns `null`
10 | Device Ingest and Data Integrity | `10_Device_Ingest_and_Data_Integrity.csv` | 10 | Reliability, Integration | Token authentication (401), envelope validation (422), per-event rejection, duplicates, out-of-order, backfill, clamping, `last_seen_at`, `ingest_errors` | No | Edge Function not deployed (§10.1 #2)

**Priority for the test cycle** (derived from what the thesis must report):

| Priority | Modules | Rationale |
|---|---|---|
P1 — must pass before any demonstration | 1, 2, 10 | Without authentication and ingest there is no data; without the Overview there is nothing to demonstrate; ingest integrity is the thesis's reliability claim
P2 — required for the results chapter | 3, 4, 8, 9 | Transaction counts, alert/SMS evidence, laboratory accuracy and the exported datasets are the thesis's primary results
P3 — required for the discussion chapter | 5, 6, 7 | Analytics, uptime/latency and maintenance cycles are supporting evidence and defence material

**Also to be tested although no cases are written yet** (new cases required):

| Area | What to test | Source |
|---|---|---|
Session hardening | Inactivity expiry at the configured value (the current implementation hard-codes 30 min), cross-tab propagation | §10.2 #5, #6 |
Realtime behaviour | Subscribe, disconnect, reconnect, polling fallback, connection badge | §2.5, §6.25 |
Responsive behaviour | 1024/1280/1366/1440/1920 px and the sub-1024 notice | §6.29 |
Performance | 10 000 and 100 000 transaction datasets, page response, export duration | §11 R14 |
Build and install | Clean clone → install → typecheck → build | §2.8 |
Accessibility | Keyboard-only path through every page, focus order, meter/label ARIA | `DESIGN_SYSTEM.md` §11 |

### 12.6 Features Not to be Tested (template 1.2.2)

| Excluded item | Why it is excluded | Reference |
|---|---|---|
Machine hardware, wiring, load cells, valves, flow sensor, GSM module | Out of project scope; not part of this repository | §1.5
Firmware and the machine's state machine | Out of project scope | §1.5
Bottle-detection model and its training data | Out of project scope; only its reported outputs are stored and displayed | §1.5, §4.2.9
The machine's local display page | Out of project scope | §1.5
Depositor accounts, identification, payments, points | The machine is anonymous by design; no such feature or table exists | §1.2, §4.2
User-acceptance survey mechanics | Conducted in an external form; only its results appear in the thesis | §1.5
SMS gateway delivery | The dashboard records the outcome reported by the machine (`sms_status`, `sms_sent_at`); it does not send SMS | §4.2.10, §6.13
Mobile and tablet layouts below 1024 px | Deferred to v2; the app intentionally shows a notice instead | §6.29
Dark mode | Not implemented by decision | `DESIGN_SYSTEM.md` §2
Multi-device operation | One device is in scope; the selector does not exist | §6.27
Token-rotation endpoint | The endpoint does not exist in the repository | §2.2
Email delivery of recovery links | Handled by Supabase, not by this codebase | §6.5
Load beyond the stated data volumes | Only the volumes in §12.13 are in scope for this cycle | §11 R14
Browsers outside the supported list | Only the browsers in §12.13 are supported | §12.13

**Features excluded from *this* cycle but in scope for the final cycle** (they are not implemented, so they cannot be executed now): Transactions, Alerts, Analytics, System Health, Maintenance, Lab Testing, Export, Devices, Settings, Help. Their cases exist and are already numbered; they become executable when §9.2 changes to Done. Testing them today would only prove that an empty component renders nothing.

### 12.7 Risk and Issues (template 1.3)

Test-specific view of §10 and §11. "Issue" refers to the numbering in §10.

| # | Risk or issue | Effect on testing | Mitigation or contingency | Issue |
|---|---|---|---|---|
T1 | `0002_rls.sql` cannot execute (unterminated comment) | Blocks every database test: no policy, no RPC, no publication; security cases cannot run at all | Fix before cycle starts; treat as entry blocker; re-verify with a query over `pg_policies` | §10.1 #1
T2 | No migration has ever been applied | First run may reveal further SQL defects, invalidating schedules | Apply `0001`→`0006` on a scratch project in week 1; keep the project for all cycles | §10.1 #2
T3 | Supabase sign-in not implemented | Every authentication case that exercises Supabase Auth cannot execute | Test mock mode for UI behaviour; mark Supabase cases "blocked", not "passed" | §10.1 #3
T4 | No page reads Supabase | Every data page test is blocked; only demo-store behaviour is observable | Run the suite in two passes: demo-store behaviour now, Supabase behaviour after wiring | §10.1 #4
T5 | SQL and client ingest differ on terminal states | A replay test could pass in the browser and fail on the server | Test ingest only against the deployed endpoint; add the reverse-order replay case | §10.2 #6
T6 | No realtime subscription | Live-update cases cannot pass; a "no refresh needed" claim is unverifiable | Exclude realtime cases from the P1 gate until implemented; test the 5 s re-evaluation instead | §2.5
T7 | Desktop-only layout (notice below 1024 px) | Mobile test cases would fail by design | Document as an accepted deviation; test the notice itself | §6.29
T8 | No automated tests or CI | Regressions are only found by re-execution; the broken migration was never caught | Manual regression checklist per change; add CI in week 8 | §10.6
T9 | Free-tier Supabase limits (pause, realtime, requests) | A paused project mid-cycle looks like a product failure | Keep the project active, verify it is awake before each session, export data daily | §11 R20
T10 | Data volumes capped in the demo store (1 500 events, 3 000 transactions) | Analytics and export cannot be validated at realistic volume | Seed a Supabase test project to the volumes in §12.13 before P2 | §10.3 #23
T11 | Single `admin` role only | The "access denied" and non-admin negative paths need a hand-crafted profile | Insert an inactive and a non-admin test profile in the test project | §2.4, §5.19
T12 | Device token handling is manual (SQL snippet) | A wrong or stale hash produces a 401 that looks like a code defect | Record the exact token hash per environment; verify before each ingest session | §8.6
T13 | Clock skew between workstation, database and event source | "Today", uptime and ingest delay could be wrong for environmental reasons | Synchronise clocks, record the offset, and treat a positive offset above 5 minutes as a defect | §11 R25
T14 | Estimates and schedule are planning assumptions | Slippage if a blocker (T1–T4) is discovered late | Re-baseline after week 2; the schedule in §12.20 assumes blockers are cleared in week 1 | §12.19
T15 | Testers share one admin account | Actions cannot be attributed; audit rows show one actor | Create one admin user per tester; `audit_log.actor` then proves attribution | §4.2.14

### 12.8 Who Will Test (template 1.4.1)

The system has exactly one application role (`admin`, enforced by `check (role='admin')` in `profiles`), so test responsibilities are divided by *activity*, not by permission level.

| Role in the test | Who | Responsibilities | Access required | Modules owned |
|---|---|---|---|---|
**Test lead** | One project member | Owns the plan, entry/exit gates, suspension decisions, final summary report and traceability | Admin profile; Supabase dashboard read access | All
**Functional tester A** | Project member | Executes authentication, overview and alert cases; records results and evidence | Admin profile; a second non-admin profile and the anon key for negative cases | 01, 02, 04
**Functional tester B** | Project member | Executes transactions, analytics, health and maintenance cases; verifies figures with independent SQL | Admin profile; SQL editor access | 03, 05, 06, 07
**Data and integration tester** | Project member | Generates event batches, replays and shuffles them, verifies idempotency, clamping and `last_seen_at`; verifies exports | Device token; service-role access limited to the test project | 09, 10
**Database administrator** | Project member acting as DBA | Applies migrations, creates test profiles and tokens, verifies RLS with SQL, restores the test project between cycles | Supabase owner on the test project | Cross-cutting
**Adviser** | Faculty adviser | Reviews the plan, witnesses gate decisions, spot-checks evidence | Read-only observer; no credentials | Acceptance of 01, 08, 10
**Panel** | Thesis panel | Executes user-acceptance tasks unassisted and signs the acceptance record | One temporary admin account | UAT derived from 01–09

Notes:

- The panel and adviser are *evaluators*, not functional testers; they must not be used to discover routine defects.
- Because no read-only role exists, every tester holding an admin profile can modify data. The test project must therefore be disposable and reseeded between cycles.
- The negative security cases require two accounts that the product itself cannot create (an inactive profile and a non-admin profile); the DBA creates them by SQL.

### 12.9 When Will Testing Occur (template 1.4.2)

Testing is tied to the system's own phases and gates. Actual calendar dates are **not found in the codebase**; the timing below is expressed relative to the build order in `AGENTS.md` §7 and the remaining work in §9.4.

| Test level | When | Trigger to start | Trigger to finish | Environment |
|---|---|---|---|---|
Static and build checks | Every change, from day one | Code committed | Type-check and build pass | Local
Unit-level checks (CSV, time windows, status derivation) | As each helper is finalised | Helper implemented | Assertions pass | Local
Integration of ingest | After migrations applied and the Edge Function deployed | `ingest_events` callable | Valid batch returns `accepted`; replay returns `duplicates` | Staging Supabase
System testing per module | As each page reaches "Done" in §9.2 | Page implemented against Supabase | Module suite executed and closed | Staging Supabase
End-to-end pass | After all P1 modules are Done | Authentication + Overview + ingest all live | Full P1 suite green | Staging Supabase
Laboratory-phase validation | During the machine's `lab` phase | Labelling workflow live | `lab_metrics` matches hand calculation | Staging Supabase + lab records
Regression | Before every demonstration and after every defect fix | Change merged | Previously passing cases still pass | Staging Supabase
Pilot-phase validation | During the machine's `pilot` phase, 1–2 weeks | Lab exit criteria met | Uptime, latency and alert evidence collected | Production-like Supabase
Acceptance | Before final defence | Pilot data exported and archived | Panel signs the acceptance record | Deployed build

The `phase` column (`lab` or `pilot`) is copied onto every transaction at creation, so results from the two phases can be separated in every chart and export. Test data must therefore be tagged by phase from the first day of each phase, not relabelled afterwards.

### 12.10 Test Objectives (template 2)

Each objective is measurable and names its verification method.

| # | Objective | Target | Verification | Module |
|---|---|---|---|---|
O1 | Prove that no unauthenticated or non-admin caller can read dashboard data | 100 % of negative cases return zero rows or 401/403 | PostgREST calls with the anon key and a non-admin JWT; direct `select` on `device_credentials` | 01
O2 | Prove that only an active admin can reach any dashboard route | 100 % of routes redirect when signed out; access denied for a non-admin | Route-by-route navigation while signed out and signed in as non-admin | 01
O3 | Prove the session ends after the configured inactivity period and that logout propagates across tabs | Expiry at the configured value; second tab signed out within one interval | Wait out the timeout with a hand on the clock; open two tabs and log out in one | 01
O4 | Prove that a valid device batch is stored exactly once and that a replay creates no duplicates | 0 duplicate rows after any number of replays | Row counts in `events`, `transactions`, `heartbeats`, `level_readings` before and after replay | 10
O5 | Prove that out-of-order and backfilled events do not corrupt state | `last_seen_at` never decreases; terminal transaction states never revert to non-terminal; newest level reading wins | Shuffled and backdated batches, then compare state and transactions | 10
O6 | Prove that invalid input is rejected per event, not per batch | One bad event rejected, all valid events accepted, one `ingest_errors` row per rejection | Mixed batch with a missing `reject_reason`, out-of-range level, unknown type, missing `txn_id` | 10
O7 | Prove that percentages are clamped and flagged | Values below 0 become 0, above 100 become 100, `was_clamped` is true | Send -5 and 142.5 level readings and read `level_readings` | 10
O8 | Prove that online/offline reflects reality | Offline within one 90 s threshold plus one 5 s refresh; exactly one `device_offline` alert per outage; resolved on the next heartbeat | Stop the batch source, wait, resume, inspect banner and alerts | 02, 04, 06
O9 | Prove that the Overview numbers are correct | KPI values equal an independent SQL count for today, this week, total, accepted, rejected, each reason, completed and sum of `dispensed_ml` | Side-by-side SQL result and screen values | 02
O10 | Prove that level and threshold presentation is correct | Status chip matches the reported threshold; "Estimated" always present on the bin; "Last known" whenever offline | Set levels at 19 %, 21 %, 89 %, 91 % and compare badges | 02
O11 | Prove that alerts carry truthful SMS evidence | Sent/failed/pending displayed from the stored status; offline alerts always N/A with the tooltip | `sms_result` arriving before and after its alert | 04
O12 | Prove that acknowledgement is persisted and audited | Acknowledge once, reload, see it still acknowledged; one `audit_log` row per acknowledgement | `select * from audit_log where action='alert_ack'` | 04
O13 | Prove that uptime and latency match an independent calculation | Uptime percentage identical to a hand-computed gap analysis; p50/p95 identical to an independent percentile query | SQL window query written by the tester, compared with the page | 06
O14 | Prove that ingest delay reveals backlog | Reported p50/p95 equals the computed `received_at - occurred_at` distribution | Backdated batch; compare `ingest_delay_stats` with the page | 06
O15 | Prove that exported CSVs open correctly and are safe | Opens in Excel with correct columns and row counts; BOM present; CRLF line endings; cells starting with `=`, `+`, `-`, `@` neutralised; audit row written | Open each of the seven files; hex-check the first bytes; inspect the audit table | 09
O16 | Prove that laboratory metrics match a hand calculation | Accuracy, confusion matrix, per-class precision/recall, rejection rates, false accept/reject, MAE and % error reproduce to 0.01 | Compute by hand from a 20-row labelled sample, then compare with the page | 08
O17 | Prove that the dashboard is usable and accessible | Every page keyboard-operable, focus visible, status never colour-only, no horizontal page scroll at 1024 px | Keyboard-only walkthrough and width sweep | 02, 03, 05
O18 | Prove that the product can be installed and built from scratch | Clean clone installs, type-checks and builds with no errors | Fresh directory, `npm ci`, `npm run typecheck`, `npm run build` | Build

Objectives O2, O3 (with the currently fixed 30-minute window), O9, O10, O11, O17 and O18 are achievable in demo mode today. O1, O4–O8 and O12–O14 require a live Supabase project with migrations applied and the ingest function deployed. O15 and O16 are blocked by the Export and Lab Testing pages, which are Not started (§9.2).

### 12.11 Suspension Criteria (template 3.1)

A suspension stops execution for a module (partial) or for the cycle (full). It is declared by the test lead and recorded with the criterion ID, time, environment and the affected cases.

| ID | Criterion | Threshold | Scope | Action | Resume when |
|---|---|---|---|---|---|
S1 | Migrations cannot be applied | Any migration file fails to parse or apply | Full | Stop all database-dependent testing | `0001`→`0006` apply cleanly on a fresh project
S2 | Security gate fails | Any anon or non-admin caller reads a row, or `device_credentials` is readable | Full | Stop; treat as a release blocker | Policies verified and the failing path re-tested
S3 | Authentication unusable | Sign-in fails for a valid admin, or a signed-out user reaches a dashboard page | Full | Stop | Sign-in and guard re-verified
S4 | Ingest rejects a valid batch | Valid batch returns 5xx, or a valid event appears in `rejected` | Module 10 plus all data-dependent modules | Stop those modules | Endpoint fixed and one clean batch accepted
S5 | Data corruption or loss observed | Any duplicate derived row, a reverted terminal state, or `last_seen_at` moving backwards | Full | Stop; preserve the database state for analysis | Root cause fixed; replay test repeated from a restored dump
S6 | No data can be produced at all | Event source unavailable, token invalid, or device inactive with no fallback | Full | Stop execution | A valid token and an accepted batch available
S7 | Environment unavailable | Supabase project paused, unreachable or rate-limited for more than 15 minutes | Full | Pause; keep evidence collected so far | Project awake and a health query succeeds
S8 | Failure concentration | More than 30 % of executed cases in a module fail | Module | Stop the module; raise a defect cluster review | Cluster analysed and fixes deployed
S9 | Wrong environment | Tests run against demo mode while claiming Supabase behaviour (or the reverse) | Cycle | Void the affected results | Re-run in the correct environment and record which one
S10 | Uncontrolled change | Code, schema or configuration changes during a test session | Affected module | Void the affected results | Baseline commit recorded and session restarted
S11 | Evidence lost | Screenshots, SQL outputs or exports for a session are missing | Affected cases | Mark those cases "not executed" | Evidence recreated

Preventive rule: no session starts without a recorded baseline (commit hash, migration list, device token hash, project URL) and a health check of the Supabase project.

### 12.12 Exit Criteria (template 3.2)

Testing is complete when all of the following hold. Each is checkable from artefacts, not opinion.

| ID | Criterion | Threshold | Evidence |
|---|---|---|---|
X1 | All P1 cases executed and passed | 100 % of modules 1, 2, 10 | Execution log with timestamps
X2 | All in-scope cases executed | 100 % of the 98 written cases for modules whose feature is Done in §9.2 | Test-case CSV filled with Pass/Fail/Blocked
X3 | Blocked cases accounted for | Every "Blocked" case names its §10 issue | Notes column
X4 | Defect status | 0 open critical or high; at most 2 open medium with agreed workarounds | Defect log
X5 | Row-level security proven | anon reads 0 rows on all 14 tables; non-admin reads 0 rows; `device_credentials` returns a permission error | SQL transcript attached
X6 | Ingest integrity proven | Replaying the same batch twice yields 0 new derived rows and reports duplicates; a shuffled batch yields identical final state | Row-count table before/after
X7 | Ingest error handling proven | Bad token 401; invalid envelope 422; each malformed event rejected individually with one `ingest_errors` row | Response bodies plus table query
X8 | Offline behaviour proven | Banner appears and exactly one `device_offline` alert exists per outage; both clear on the next heartbeat | Timestamped screenshots and alert query
X9 | Metrics proven | O9, O13, O14 and O16 reproduce within 0.01 of an independent calculation | Side-by-side comparison sheet
X10 | Exports proven | All seven datasets open in Excel; row counts match the source query; BOM and CRLF confirmed; injection guard demonstrated | Files archived plus hex check
X11 | Audit trail proven | One `audit_log` row per acknowledge, label, maintenance note, export, token rotation and settings change | `audit_log` extract
X12 | Build proven | Clean clone installs, type-checks and builds without errors or warnings other than the documented chunk-size warning | Build log
X13 | Usability and accessibility proven | Keyboard-only completion of the core tasks; visible focus everywhere; status never colour-only; no horizontal page scroll at 1024 px | Checklist and screenshots
X14 | Traceability closed | Every row of `DASHBOARD_SPEC.md` §15 maps to a tested feature or an accepted exclusion | Traceability matrix
X15 | Documents updated | §9 status table, defect log and summary report reflect the final build | Committed documents

Current-distance note, so the gate is not misread: X2 cannot be met today because 10 of 12 functional areas are Not started (§9.2). X5, X6, X7, X8, X11 and X14 are unreachable until migrations apply and the Edge Function is deployed. X12 and X13 are already satisfiable.

### 12.13 System Resources (template 4.1)

#### 12.13.1 Hardware

| Resource | Minimum | Recommended | Why |
|---|---|---|---|
Workstation or laptop | 4-core CPU, 8 GB RAM, 20 GB free disk | 8-core, 16 GB RAM, SSD | Node + Vite dev server, browser, SQL editor and a spreadsheet at once
Display | 1024 × 768 | 1366 × 900 or 1440 × 900 or 1920 × 1080 | The app supports ≥1024 px and is designed for 1280–1920 px
Second display or split screen | Optional | Recommended | Compare the dashboard with an independent SQL result during accuracy tests
Network | 5 Mbps, stable | 20 Mbps | Initial bundle is 811.56 kB (235.98 kB gzip); ingest batches are ≤256 KB
Mobile device | Not required | — | Layouts below 1024 px are out of scope this cycle; only the "Wider screen needed" notice is verified

#### 12.13.2 Software

| Resource | Version | Purpose |
|---|---|---|
Operating system | Windows 10/11, macOS 13+, or Linux | Development and test execution
Node.js | 20.19+ or 22.12+ (verified on 24.22.2 and 26.13.0) | Dev server, build, scripts
npm | 10+ | Dependency installation from `package-lock.json`
Browser | Current Chrome, Edge or Firefox | Application under test; also one Chromium and one non-Chromium engine for compatibility
Supabase CLI | Current release | Deploying the `ingest` function and setting secrets
PostgreSQL client or Supabase SQL Editor | — | Independent verification queries and test-profile creation
Spreadsheet application | Excel, LibreOffice Calc or Google Sheets | Opening exported CSV files (Excel is the acceptance target)
Text or JSON tool | Any | Inspecting request and response bodies
Screenshot and screen-recording tool | Any | Evidence capture
Git | Current release | Baseline commits and evidence archiving

#### 12.13.3 Accounts, credentials and access (names only, no secrets)

| Resource | Purpose | Notes |
|---|---|---|
Supabase project (test/staging) | Environment under test | Must have `pg_cron` enabled; disposable and reseeded between cycles
Supabase project owner account | Migrations, secrets, project settings | Not used during functional execution
Admin test profile (one per tester) | Normal execution | Inserted into `profiles` with `role='admin', is_active=true`
Inactive test profile | Negative case for `is_admin()` | `is_active=false`
Non-admin test profile | "Access denied" case | The role constraint allows only `admin`, so produce the state with `is_active=false`
Anon key | Negative security cases | Public by definition; proves RLS
Service-role key | Staging-only verification and test data seeding | Never placed in a `VITE_*` variable
Device token (`bb_dev_…`) and its SHA-256 hash | Ingest cases | Token shown once; hash stored in `device_credentials`
Event batch fixtures | Ingest and integrity cases | JSON files of valid, malformed, duplicated, backdated and future-dated batches

#### 12.13.4 Data resources

| Resource | Volume | Purpose |
|---|---|---|
Seed device | `BB-001`, phase `lab`, location `PUP Parañaque` | Baseline from `0005_seed.sql`
Functional dataset | 300–500 transactions, 3 000 heartbeats, 300 level readings, 20–40 alerts, 10 maintenance events | Page and chart verification
Accuracy dataset | ≥60 labelled transactions, ≥20 per outcome class, plus 10 measured volumes | Lab metrics hand-check
Alert trial set | ≥15 `lab_alert_trials` across the five alert types | Alert and SMS accuracy
Volume dataset | 10 000 and 100 000 transactions | Pagination and export performance
Export samples | Seven datasets, each ≤50 000 rows | CSV acceptance
Expected-results sheet | Independent SQL outputs for every metric | Accuracy comparison

#### 12.13.5 Services and network

| Resource | Detail |
|---|---|
Supabase Postgres | Schema, RLS, RPC and reporting functions
Supabase Auth | Email + password, sign-up disabled, minimum password length 8
Supabase Realtime | Publication on four tables; message limits apply on the free tier
Supabase Edge Functions | `ingest`, deployed with JWT verification disabled
`pg_cron` | One job per minute (`mark-offline-devices`)
HTTPS | Required for the Edge Function endpoint and the anon-key connection
Time synchronisation | Workstation, database and event source must agree within 5 minutes

#### 12.13.6 Time resources

| Resource | Detail |
|---|---|
Session length | 2–3 hours per execution session
Timeouts under test | Heartbeat 30 s, offline 90 s, inactivity 30 min, `pg_cron` 60 s, ingest future tolerance 5 min
Waiting-time budget | ~3 min per offline case; ~31 min to observe inactivity expiry once (run it in parallel with other work)

### 12.14 Human Resources (template 4.2)

**Planning assumption** — the repository contains no staffing record. Allocation assumes a four-member project team, one adviser and a three-member panel, and distributes the 61.5 person-days estimated in §12.16 plus 4 person-days of independent review.

| Role | Count | Allocation (person-days) | Skills needed | Main output |
|---|---|---|---|---|
Test lead | 1 (from the team) | 13.5 | Planning, SQL reading, report writing | Plan, gate decisions, summary report
Functional tester A | 1 | 12 | Careful UI execution, evidence capture | Modules 01, 02, 04 executed
Functional tester B | 1 | 14 | SQL, chart interpretation | Modules 03, 05, 06, 07 executed
Data and integration tester | 1 | 14 | HTTP, JSON, SQL, idempotency reasoning | Modules 09, 10 executed
Database administrator (same person as integration tester, separate hat) | 1 | 8 | PostgreSQL, Supabase, migrations, RLS | Environment ready, profiles and tokens, RLS transcripts
Adviser | 1 | 2 | Domain and method review | Plan approval, gate witness
Panel | 3 | 2 total | Independent evaluation | Acceptance record
**Total** | **7 people, 4 executing** | **65.5 person-days** | | |

Constraint to state in the plan: because there is a single application role, the four executing members must each use their own admin profile (attribution in `audit_log`) and must not share a session during security tests.

### 12.15 Test Environment (template 5)

#### 12.15.1 Environment diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TEST WORKSTATION  (Windows / macOS / Linux, >= 1366 x 900, >= 1024 px wide)  │
│                                                                              │
│  ┌──────────────────────────────┐   ┌────────────────────────────────────┐   │
│  │ BROWSER (system under test)  │   │ DEV + TEST TOOLING                 │   │
│  │ http://localhost:5173        │   │ Node 20.19+ / 22.12+, npm 10+      │   │
│  │ /login  /forgot-password     │   │ npm run dev | typecheck | build    │   │
│  │ /reset-password  /account    │   │ Supabase CLI, SQL editor, curl,    │   │
│  │ /  /transactions  /alerts    │   │ JSON fixtures, spreadsheet,        │   │
│  │ /analytics  /health          │   │ screenshot tool                    │   │
│  │ /maintenance  /lab-testing   │   └────────────────┬───────────────────┘   │
│  │ /export  /devices  /settings │                    │ service role          │
│  │ /help  (404)                 │                    │ (deploy, seed, verify)│
│  └───────────────┬──────────────┘                    │                       │
│                  │ anon key + user JWT (RLS)         │                       │
└──────────────────┼───────────────────────────────────┼───────────────────────┘
                   │ HTTPS                             │ HTTPS
                   ▼                                   ▼
     ┌─────────────────────────────────────────────────────────────────────┐
     │ SUPABASE PROJECT (test / staging)  —  one project per cycle        │
     │                                                                     │
     │  Auth          email + password, sign-up disabled, min length 8     │
     │  PostgREST     public schema, RLS is_admin() on 14 tables           │
     │  RPC           4 admin functions + 11 reporting functions           │
     │  Realtime      devices, device_state, alerts, transactions          │
     │  Edge Function ingest   verify_jwt = false, Bearer bb_dev_<token>   │
     │  pg_cron       mark_offline_devices()  every 60 s                   │
     │  Storage       not used                                             │
     └───────────────▲─────────────────────────────────────────────────────┘
                     │ HTTPS POST /functions/v1/ingest
                     │ <= 100 events, <= 256 KB, 5 min future tolerance
     ┌───────────────┴─────────────────────────────────────────────────────┐
     │ EVENT SOURCE (test fixture, no hardware)                            │
     │ curl / Postman / recorded JSON batches + device token               │
     │ valid | malformed | duplicate | shuffled | backdated | future-dated │
     └─────────────────────────────────────────────────────────────────────┘

     EVIDENCE STORE (outside the diagram)
     screenshots · SQL transcripts · exported CSV files · build logs ·
     audit_log extracts · defect log · executed test-case CSVs
```

#### 12.15.2 Environment variants

| ID | Environment | What it is | What can be tested | Limits |
|---|---|---|---|---|
E1 | Local demo mode | `npm run dev`, `VITE_DATA_MODE=mock`, browser store only, no network | UI, validation, guards, sessions, layout, charts, CSV helper behaviour | No database, no RLS, no real ingest; results cannot support security or integrity claims
E2 | Staging Supabase | Test project with migrations applied, function deployed, fixtures posted | Everything: RLS, ingest, jobs, metrics, exports, audit | Disposable; reseeded between cycles; free-tier limits apply
E3 | Production-like | Deployed SPA on Vercel/Netlify/Cloudflare Pages + Supabase | SPA rewrite, deep links, environment variables, acceptance | Requires hosting configuration that is not yet committed (§2.7)

Rule (S9): every recorded result states which environment produced it. A result from E1 may never be reported as evidence for a security, integrity or uptime claim.

#### 12.15.3 Configuration

| Setting | Value under test | Source |
|---|---|---|
Dev server port | 5173 | `vite.config.ts`
`VITE_DATA_MODE` | `mock` (E1) or `supabase` (E2/E3) | `src/lib/env.ts`
`VITE_APP_TIMEZONE` | `Asia/Manila` | `src/lib/env.ts`
`VITE_INACTIVITY_TIMEOUT_MIN` | 30 (note: currently ignored by the expiry check) | `src/lib/env.ts`, §10.2 #5
Heartbeat interval | 30 s | `app_settings.heartbeat_s`
Offline threshold | 90 s | `app_settings.offline_after_s`
Jug low threshold | 20 % | `device_state.reported_config.jug_low_pct`
Bin full threshold | 90 % | `device_state.reported_config.bin_full_pct`
Water credit | 150 mL | `device_state.reported_config.credit_ml`
Ingest batch limits | 100 events, 256 KB | `supabase/functions/ingest/index.ts`
Future tolerance | 5 minutes | Edge Function and `ingest_events`
Build output | `dist/` with SPA rewrite to `index.html` | `README.md` §9

#### 12.15.4 Environment readiness checklist

| # | Check | Pass condition |
|---|---|---|
1 | Clean install builds | `npm ci`, `npm run typecheck`, `npm run build` succeed
2 | Migrations applied in order | `0001`→`0006` report no error
3 | Objects exist | 14 tables, 16 policies, 18 functions, 2 triggers, 1 cron job
4 | Seed present | Device `BB-001` in phase `lab`, two settings rows
5 | Profiles ready | One admin per tester, one inactive profile, one non-admin case profile
6 | Token ready | Hash stored for `BB-001`; plaintext recorded by the DBA only
7 | Project awake | A trivial query returns within 2 s
8 | Realtime publication verified | Four tables listed in `pg_publication_tables`
9 | Cron verified | `cron.job` shows `mark-offline-devices`
10 | Baseline recorded | Commit hash, migration list, project URL, settings values

### 12.16 Task and Estimation (template 6.1)

**Planning assumption** — estimates are derived from the remaining-work list in §9.4 and the size of each implemented module; no effort record exists in the repository. Units are person-days for one experienced developer-tester.

| # | Task | Basis in the system | Estimate | Depends on | Owner |
|---|---|---|---|---|---|
1 | Fix `0002_rls.sql` and apply `0001`→`0006` | §10.1 #1, #2 | 1.0 | — | DBA
2 | Wire Supabase Auth (sign-in, sign-out, profile check, `onAuthStateChange`, `updateUser`, `resetPasswordForEmail`) | §10.1 #3, §2.4 | 3.0 | 1 | Frontend
3 | Data layer: `features/*/api.ts` hooks and TanStack Query keys | §6.32, §10.6 #45 | 5.0 | 1, 2 | Frontend
4 | Overview rework against Supabase + empty/error states + realtime | §5.6, §6.8–6.15 | 3.0 | 3 | Frontend
5 | Transactions page (filters, pagination, drawer, CSV) | §5.7 | 3.0 | 3 | Frontend
6 | Alerts page (counters, tabs, filters, acknowledge, CSV) | §5.8 | 2.5 | 3 | Frontend
7 | Analytics page (7 widgets) + confidence histogram SQL | §5.9 | 4.0 | 3 | Frontend + DB
8 | System Health page (uptime, outages, latency, timeline, logs) | §5.10 | 3.0 | 3 | Frontend
9 | Maintenance page (cards, timeline, notes) | §5.11 | 1.5 | 3 | Frontend
10 | Lab Testing page (label queue, metrics, trials, CSV) | §5.12 | 4.0 | 3 | Frontend + DB
11 | Export page (7 datasets, chunking, progress, audit) | §5.13 | 2.5 | 3 | Frontend
12 | Devices page + `rotate-device-token` function | §5.14 | 3.5 | 1 | Frontend + backend
13 | Phase and device selectors in the shell | §6.26, §6.27 | 1.0 | 4 | Frontend
14 | Realtime subscriptions + connection badge + polling fallback | §6.25 | 2.0 | 4 | Frontend
15 | Global error boundary, toasts, retry, empty states | §6.28 | 1.5 | 4 | Frontend
16 | Automated tests (CSV, time windows, statuses) + SQL check scripts | §9.4 #20 | 4.0 | 1 | Both
17 | Lint/format configuration and CI pipeline | §9.4 #21 | 1.5 | 16 | Both
18 | Hosting configuration and first deployment | §2.7, §9.4 #22 | 1.0 | 4 | Frontend
19 | Execute 98 cases (two passes: E1 and E2) | §12.5 | 6.0 | 1–18 | All testers
20 | Defect verification and regression passes | §12.4 | 3.0 | 19 | All testers
21 | Test documents: plan, log, summary, traceability | §12.18–12.20 | 2.5 | 19, 20 | Test lead
22 | Pilot validation support (1–2 weeks, monitoring) | §12.9 | 3.0 | 18 | Lead + DBA
| | **Total** | | **61.5** | | |

Reading the estimate: build work (tasks 1–18) is 47.0 person-days, test execution and regression (19–20) is 9.0, test documentation (21) is 2.5 and pilot support (22) is 3.0. With four team members working in parallel, the critical path runs through tasks 1 → 2 → 3 → (4…12) → 19.

### 12.17 Schedule (template 6.2)

**Planning assumption** — the repository records no dates. The schedule is expressed in weeks from the cycle start and mirrors the build order in `AGENTS.md` §7. It assumes the four blockers in §10.1 are cleared in week 1, which is the single largest schedule risk (T1–T4).

| Week | Build activity (tasks from §12.16) | Test activity | Milestone / gate | Deliverables |
|---|---|---|---|---|
W1 | 1 (migrations), 2 (auth), 3 start (data layer) | Environment readiness checklist; smoke ingest batch | **G1 — environment entry gate**: objects exist, token accepted, replay returns duplicates | Baseline record, environment checklist, first ingest transcript
W2 | 3 finish, 4 (Overview), 5 (Transactions) | Execute modules 01, 02 (E1 and E2); start 10 | **G2 — P1 functional gate**: auth + overview pass in E2 | Executed 01/02, defect log v1
W3 | 6 (Alerts), 7 (Analytics) | Finish 10 (integrity: replay, shuffle, backdate, clamp); execute 03, 04 | G3 — ingest integrity proven | Row-count comparison sheet, 03/04 results
W4 | 8 (Health), 9 (Maintenance), 10 (Lab) | Execute 05, 06, 07; begin accuracy hand-calculations for 08 | G4 — metrics reproducible | Independent SQL comparisons for KPI/uptime/latency
W5 | 11 (Export), 12 (Devices) | Execute 08 (lab metrics), 09 (export) | **G5 — results gate**: accuracy and exports verified | 20-row hand calculation, seven exported files
W6 | 13, 14, 15 (selectors, realtime, error handling); 16 (tests) | Full regression; realtime and responsive cases; accessibility pass | G6 — full-suite green | Regression log, accessibility checklist
W7 | 17 (CI), 18 (deploy) | E3 deployment verification: deep links, env vars, acceptance tasks by the panel | **G7 — acceptance gate** | Acceptance record, deployment evidence
W8 | Fixes from 19/20 | Defect verification, final regression, summary report | **G8 — exit gate** (§12.12 all met) | Test summary report, updated §9 table, archived evidence
P1–P2 weeks | Pilot monitoring (machine phase `pilot`) | Observe uptime, latency and alert evidence; export pilot datasets | Pilot evidence complete | Pilot datasets, uptime and latency report

Gates are cumulative: G5 cannot open while G3 is closed. If a gate slips by more than one week, re-baseline W6–W8 rather than compressing the regression and acceptance weeks.

### 12.18 Deliverables Before Testing (template 7.1)

| # | Deliverable | Contents | Source of content | Owner | Format |
|---|---|---|---|---|---|
D1 | Approved test plan | Sections 1–7 of the plan, this document attached | §12 | Test lead | Document, signed by adviser
D2 | Requirements traceability matrix | `DASHBOARD_SPEC.md` §15 rows → feature → test cases → result | §1.4, §5, §6, `test-cases/` | Test lead | Spreadsheet
D3 | Test-case suite | 98 cases across 10 modules, each with ID, pre-condition, procedure, expected output, result, note | `test-cases/*.csv` | Testers | CSV (already exists)
D4 | Test data plan and fixtures | Functional, accuracy, alert-trial, volume datasets; valid/malformed/duplicate/backdated/future batches | §12.13.4 | Integration tester | JSON fixtures + SQL seed scripts
D5 | Environment readiness record | Completed checklist, baseline commit, migration list, project URL, settings values | §12.15.4 | DBA | Signed checklist
D6 | Access and credential register | Test profiles, token hash references, anon key usage — names only, no secrets | §12.13.3 | DBA | Register sheet kept offline
D7 | Known-issues baseline | §10 issues and §11 risks, so pre-existing defects are not re-reported | §10, §11 | Test lead | Document
D8 | Defect template and log | ID, module, case, severity, environment, reproduction, evidence, status | — | Test lead | Spreadsheet
D9 | Suspension and exit criteria agreement | §12.11 and §12.12 signed by the adviser | §12.11, §12.12 | Test lead | Signed page
D10 | Baseline build artefact | `dist/` from a recorded commit plus the build log | §2.8 | Frontend | Archive

### 12.19 Deliverables During Testing (template 7.2)

| # | Deliverable | Contents | Cadence | Owner |
|---|---|---|---|---|
D11 | Execution log | Case ID, date, tester, environment (E1/E2/E3), result, note | Every session | Testers
D12 | Executed test-case files | The CSVs filled in, with the existing Pass/Fail/Pending counters updated | Every session | Testers
D13 | Defect reports | Severity, environment, steps, expected vs actual, screenshot or transcript, related §10 issue | Within the session | Tester who found it
D14 | Security evidence pack | Anon and non-admin query results, `device_credentials` denial, 401/422 responses, `pg_policies` listing | Per security session | DBA
D15 | Integrity evidence pack | Row counts before/after replay, shuffled-order comparison, `was_clamped` rows, `last_seen_at` timeline | Per ingest session | Integration tester
D16 | Accuracy workbooks | Independent SQL output beside the page value for every metric in Appendix B | Per metrics session | Functional tester B
D17 | Exported data samples | The seven CSV files with their row counts and the `audit_log` export rows | Per export session | Integration tester
D18 | Timestamped screenshots and recordings | Offline banner, badges, alerts, charts, error and empty states | Continuous | All testers
D19 | Daily status note | Cases executed, passed, failed, blocked; open defects; gate status | Daily | Test lead
D20 | Change and deviation log | Any code, schema or configuration change during the cycle, with its effect on results | On occurrence | Test lead

### 12.20 Deliverables After Testing (template 7.3)

| # | Deliverable | Contents | Audience | Owner |
|---|---|---|---|---|
D21 | Test summary report | Scope, environment, cases executed, pass/fail/blocked counts and percentages, defect summary by severity and module, deviations, conclusion | Adviser, panel | Test lead
D22 | Final status table | The §9 table updated to the tested build, with evidence links | Panel, thesis appendix | Test lead
D23 | Requirements coverage report | Every `DASHBOARD_SPEC.md` §15 row marked tested, excluded or not implemented | Panel | Test lead
D24 | Defect closure report | Each defect with root cause, fix, verification case and residual risk | Adviser | Test lead + developer
D25 | Metrics evidence pack | KPI, uptime, latency, lab-metric and alert-accuracy tables that go into the thesis results chapter | Thesis | Functional tester B
D26 | Archived datasets | Functional, accuracy, volume and pilot CSV exports plus a database dump of the test project | Records | DBA
D27 | Updated risk register | §11 with realised risks, updated likelihood and residual risk | Adviser | Test lead
D28 | Lessons and assumptions log | What changed in the plan, what to keep for the next cycle, rejected test ideas | Next cycle | Test lead
D29 | Acceptance record | Panel-signed statement of the tasks performed and the outcome | Panel | Panel + test lead
D30 | Updated documentation set | `README.md`, `docs/ASSUMPTIONS.md`, `SYSTEM_OVERVIEW.md` (§9/§10 refreshed) | Repository | Test lead

### 12.21 Template-to-Document Map

| Template section | This document | Notes |
|---|---|---|
Abstract (STEF) | §12.1 | Ready to paste
Introduction (STEF) | §12.2 | Ready to paste
Application Overview (STEF) | §12.3, with §1, §2, §5, §6, §7 as annexes | Ready to paste with annex references
1.1 Test Type | §12.4 | Twelve types, each tied to a module
1.2.1 Features to be Tested | §12.5 | 10 modules, 98 cases, priorities
1.2.2 Features Not to be Tested | §12.6 | Exclusions with reasons; includes this-cycle deferrals
1.3 Risk and Issues | §12.7, supported by §10 and §11 | Test-specific view plus the full registers
1.4.1 Who Will Test | §12.8 | Seven roles, four executing members
1.4.2 When Will Testing Occur | §12.9 | Tied to `lab`/`pilot` phases and build gates; no calendar dates exist in the repository
2 Test Objectives | §12.10 | Eighteen measurable objectives with verification methods
3.1 Suspension Criteria | §12.11 | Eleven criteria with scope and resume conditions
3.2 Exit Criteria | §12.12 | Fifteen criteria with thresholds and evidence
4.1 System Resource | §12.13 | Hardware, software, accounts, data, services, time
4.2 Human Resource | §12.14 | Planning assumption, 65.5 person-days across 7 people
5 Test Environment | §12.15 | Diagram, three environment variants, configuration, readiness checklist
6.1 Task and Estimation | §12.16 | 22 tasks, 61.5 person-days, critical path named
6.2 Schedule | §12.17 | Eight-week phase-relative schedule with gates G1–G8
7.1 Deliverables Before Testing | §12.18 | D1–D10
7.2 Deliverables During Testing | §12.19 | D11–D20
7.3 Deliverables After Testing | §12.20 | D21–D30

---

## Appendix A — File Inventory

| File | Lines* | Role |
|---|---|---|
`src/main.tsx` | 20 | Bootstrap: font, StrictMode, providers, router |
`src/index.css` | 169 | Tailwind layers, component classes, skeleton, scrollbars, reduced motion |
`src/vite-env.d.ts` | 15 | Typed `VITE_*` env |
`src/styles/tokens.css` | 56 | Colour, gradient and status tokens |
`src/app/router.tsx` | 73 | Route table |
`src/app/providers.tsx` | 32 | Query client + auth provider |
`src/app/AppShell.tsx` | 131 | Sidebar, top bar, clock, account menu, viewport notice |
`src/app/nav.ts` | 40 | Navigation definitions |
`src/app/NotFoundPage.tsx` | 23 | 404 |
`src/components/Logo.tsx` | 32 | SVG brand mark |
`src/components/BrandMark.tsx` | 30 | Logo + wordmark |
`src/components/ui/Card.tsx` | 40 | Card shell |
`src/components/ui/Badge.tsx` | 40 | Status pill |
`src/components/ui/Button.tsx` | 61 | Button with variants and loading |
`src/components/ui/Input.tsx` | 62 | Labelled input with hint/error/trailing |
`src/components/ui/Gauge.tsx` | 116 | Level meter with threshold |
`src/components/ui/KpiCard.tsx` | 50 | Linked KPI card |
`src/components/ui/Modal.tsx` | 93 | Accessible dialog |
`src/components/ui/Skeleton.tsx` | 28 | Shimmer skeletons |
`src/features/auth/AuthProvider.tsx` | 165 | Auth context, inactivity timer, storage sync |
`src/features/auth/authStore.ts` | 192 | Credential/session/recovery store |
`src/features/auth/RequireAuth.tsx` | 61 | Guards + access denied |
`src/features/auth/LoginPage.tsx` | 175 | Sign-in |
`src/features/auth/ForgotPasswordPage.tsx` | 115 | Recovery request |
`src/features/auth/ResetPasswordPage.tsx` | 119 | New password |
`src/features/auth/AccountPage.tsx` | 119 | Profile + change password |
`src/features/auth/AccountMenu.tsx` | 103 | Header account menu |
`src/features/overview/OverviewPage.tsx` | 198 | Overview composition |
`src/features/overview/MachineStatusCard.tsx` | 122 | Status card |
`src/features/overview/OpenAlertsCard.tsx` | 132 | Open alerts |
`src/features/overview/RecentTransactionsCard.tsx` | 94 | Recent transactions |
`src/features/overview/ActivityChart.tsx` | 79 | Hourly bar chart |
`src/features/{transactions,alerts,analytics,health,maintenance,labtest,export,devices,settings,help}/*.tsx` | 3 each | Empty page components (`return null`) |
`src/lib/env.ts` | 82 | Configuration + data mode |
`src/lib/supabase.ts` | 29 | Client singleton |
`src/lib/time.ts` | 114 | Timezone and relative time |
`src/lib/format.ts` | 91 | Number/volume formatting + labels |
`src/lib/csv.ts` | 73 | CSV serialiser |
`src/lib/queryKeys.ts` | 55 | Query key factory |
`src/lib/useNow.ts` | 13 | Clock hook |
`src/lib/mock/types.ts` | 286 | Client-side schema mirror |
`src/lib/mock/store.ts` | 192 | localStorage snapshot + retention |
`src/lib/mock/queries.ts` | 152 | Read helpers and KPIs |
`src/lib/mock/ingest.ts` | 619 | Ingest rules in TypeScript |
`src/lib/mock/actions.ts` | 21 | Acknowledge action |
`src/lib/mock/offline.ts` | 47 | Client offline detector |
`src/lib/mock/useMockDb.ts` | 13 | Store subscription hooks |
`supabase/migrations/0001_schema.sql` | 236 | Schema |
`supabase/migrations/0002_rls.sql` | 331 | RLS, triggers, grants, RPCs, publication |
`supabase/migrations/0003_functions.sql` | 584 | Reporting functions |
`supabase/migrations/0004_cron.sql` | 78 | Offline detector + schedule |
`supabase/migrations/0005_seed.sql` | 17 | Seed |
`supabase/migrations/0006_ingest_events.sql` | 485 | Ingest function |
`supabase/functions/ingest/index.ts` | 160 | Edge Function |

\* Line counts are as read during this analysis and are indicative, not authoritative.

---

## Appendix B — Metric Definitions

| Metric | Definition | Source |
|---|---|---|
Transaction | One bottle submission attempt identified by one `txn_id`, accepted or rejected | `DASHBOARD_SPEC.md` §9 |
Completed transaction | Accepted and dispensed (`final_status='completed'`) | `DASHBOARD_SPEC.md` §9 |
Today | Since 00:00 Asia/Manila | `dashboard_kpis()`, `manilaStartOfDay()` |
This week | Since Monday 00:00 Asia/Manila | `dashboard_kpis()`, `manilaStartOfWeek()` |
Total | All time for the selected phase filter | `docs/ASSUMPTIONS.md` §3 |
Rejection rate | rejected / (accepted + rejected) | `DASHBOARD_SPEC.md` §9 |
Water dispensed | Sum of `dispensed_ml` over completed transactions | `dashboard_kpis()` |
Validation latency | `validation_latency_ms`, measured on the machine from bottle insertion to decision | `DASHBOARD_SPEC.md` §9 |
Machine uptime | 100 × (1 − Σ gaps > 90 s / window), computed from heartbeat `occurred_at`; all-NULL when the window has no heartbeats | `device_uptime()` |
Dashboard connectivity | Same computation using `received_at` | `device_uptime()` |
Ingest delay | `received_at − occurred_at` for heartbeats (p50/p95/max) | `ingest_delay_stats()` |
Accuracy | correct decisions / labelled trials | `lab_metrics()` |
Confusion matrix | counts grouped by (expected outcome, actual outcome) | `lab_metrics()` |
Liquid rejection rate | liquid trials rejected / liquid trials | `lab_metrics()` |
Non-PET rejection rate | non-PET trials rejected / non-PET trials | `lab_metrics()` |
False accept | expected reject_* but actually accepted, over all reject_* trials | `lab_metrics()` |
False reject | expected accept but actually rejected, over all accept trials | `lab_metrics()` |
Dispensing precision (credit) | MAE, mean % error and standard deviation of `measured_ml − credit_ml` | `lab_metrics()` |
Dispensing precision (flow) | MAE, mean % error and standard deviation of `dispensed_ml − measured_ml` | `lab_metrics()` |
Alert accuracy | `alert_received` rate per expected alert type | `lab_metrics()` → `lab_alert_trials` |
SMS accuracy | `sms_received` rate per expected alert type | `lab_metrics()` → `lab_alert_trials` |

Every metric returns `null` rather than `0` when its denominator is empty, and the UI is expected to render `—` in that case.

---

## Appendix C — Glossary

| Term | Meaning in this system |
|---|---|
Anon key | Public Supabase key used by the browser; grants nothing by itself because RLS decides |
Service-role key | Secret key that bypasses RLS; used only inside the Edge Function |
`device_code` | Human-readable machine identifier (`BB-001`) sent in the ingest envelope |
`event_uid` | Sender-generated unique id per event; the idempotency key together with the device |
`txn_id` | Machine-generated id for one bottle submission; unique per device |
`alert_uid` | Event uid of an alert, or `srv-offline-<epoch>` for a server-created offline alert |
Phase | `lab` (bench testing) or `pilot` (field deployment); copied onto each transaction |
Lockout | Machine refusing bottles because the water jug is low or empty |
Last known | A reading taken before the machine went offline; displayed greyed out |
Estimated | Bin level derived from count/weight rather than measured directly |
Acknowledge | An administrator confirming they saw an alert; does not resolve it |
Resolve | Closing an alert automatically (heartbeat, level recovery, maintenance) or manually |
Uptime (machine) | Time the machine was actually running, from heartbeat `occurred_at` |
Uptime (connectivity) | Time the machine could reach the server, from `received_at` |
Ingest delay | How late a received event is compared to when it occurred |
Ground truth | The administrator-recorded expected outcome and measured volume used for lab metrics |
BOM | UTF-8 byte-order mark written at the start of a CSV so Excel detects UTF-8 |
CSV injection guard | Prefixing text cells that start with `=`, `+`, `-`, `@`, tab or CR with an apostrophe |

---

*End of document.*
