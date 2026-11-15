# Bote-Bayad Admin Dashboard: Agent Brief

> OpenCode: read this file first, then `DASHBOARD_SPEC.md`, then `DATABASE_AND_API.md`. Follow them literally. If something is ambiguous, pick the default stated here, note the assumption in `docs/ASSUMPTIONS.md`, and keep going.

## 1. What you are building

**Bote-Bayad** is a thesis prototype (PUP Parañaque, BSCpE): an IoT reverse vending machine that exchanges one validated empty PET bottle for a fixed volume of refill water, with **remote bin and water-jug monitoring and SMS alerts**.

You are building **only the software side of the administrator web dashboard**, plus the backend it needs (database, auth, device ingest endpoint) and a **device simulator**, because the real hardware does not exist yet.

**In scope**
- Admin web dashboard (React) and admin login
- Supabase database, Row Level Security, realtime
- HTTPS ingest endpoint that the Raspberry Pi gateway will call later
- A simulator that fakes the machine so the dashboard can be built and tested now
- CSV export for thesis results, and a Lab Testing page that computes the thesis metrics

**Out of scope (do not build or mention in code)**
- Any hardware, wiring, or firmware logic (ESP32 state machine, GSM, load cells, valves, camera)
- The detection model and the Pi's display page
- End-user (student) accounts, identification, payments, or points. The machine is anonymous by design. **The dashboard must never store or display personal data about bottle depositors.**
- User acceptance surveys (done in an external form; only their results are written in the thesis)

## 2. Hard rules

1. **Admin-only.** Every table is protected by RLS. Only users present in `profiles` with `role='admin'` and `is_active` can read anything. Public signup is disabled.
2. **No secrets in the browser.** The frontend uses only the Supabase URL and the anon key. The service-role key exists only inside the Edge Function / server environment.
3. **The Pi never holds admin or database keys.** It holds one per-device token (stored hashed in the database).
4. **Thresholds and timers are configuration, never hard-coded.** The group has not finalized the values (see section 5).
5. **Store UTC, display `Asia/Manila`.** Define "today" and "this week" in Asia/Manila (week starts Monday).
6. **Ingest must be idempotent and tolerate out-of-order and backfilled events.** The Pi uses a store-and-forward queue and will resend.
7. **Never fake certainty.** Bin level is an *estimate* (label it). Levels from an offline machine are *last known* (label it with the time).
8. **Do not invent data in the UI.** Empty states say "No data yet". Demo data comes only from the simulator.

## 3. Stack (fixed)

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS + Recharts |
| Routing / data | React Router, TanStack Query, `@supabase/supabase-js` |
| Validation | Zod (forms and ingest payload) |
| Dates | `date-fns` + `date-fns-tz` (Asia/Manila) |
| Database | Supabase PostgreSQL (SQL views/functions do the aggregation) |
| Auth | Supabase Auth, email + password, admin role via `profiles` |
| Live updates | Supabase Realtime, with 10 s polling fallback |
| Ingest | Supabase Edge Function `ingest` (Deno/TypeScript) calling a SQL function |
| Hosting | Vercel, Netlify, or Cloudflare Pages (static SPA with fallback to `index.html`) |
| Simulator | Node (TypeScript) script in `tools/simulator` |

Keep dependencies minimal. No UI kit is required. Build small Tailwind components in `src/components/ui`.

## 4. Repository layout

```
bote-bayad-dashboard/
├─ AGENTS.md, DASHBOARD_SPEC.md, DATABASE_AND_API.md
├─ docs/ASSUMPTIONS.md          # you maintain this
├─ supabase/
│  ├─ migrations/               # 0001_schema, 0002_rls, 0003_functions, 0004_cron, 0005_seed
│  └─ functions/ingest/index.ts
├─ tools/simulator/             # fake machine (see DATABASE_AND_API.md §10)
├─ src/
│  ├─ app/                      # router, providers, route guards
│  ├─ lib/                      # supabase client, time, format, csv, queryKeys
│  ├─ components/ui/            # Card, Badge, Gauge, DataTable, DateRange, EmptyState…
│  └─ features/{auth,overview,transactions,alerts,analytics,maintenance,health,labtest,export,devices}/
├─ .env.example
└─ README.md                    # setup, create first admin, deploy, simulator usage
```

## 5. Open group decisions: implement as configuration with these defaults

| Item | Default | Where it lives |
|---|---|---|
| Water credit per bottle | 150 mL | `device_state.reported_config` (reported by machine); shown read-only |
| Idle timer to choose | 15 s | same |
| "Still there?" prompt | 10 s | same |
| Time to place container | 20 s | same |
| Low-jug lockout / alert threshold | 20 % | same |
| Bin-full threshold | 90 % | same |
| Heartbeat interval | 30 s | `app_settings.heartbeat_s` |
| Offline after no heartbeat | 90 s | `app_settings.offline_after_s` |
| Printed-instruction languages | English | not a dashboard concern |
| Dashboard hosting | Vercel + Supabase | README |

The machine is the source of truth for its own timers and thresholds; the dashboard displays what the machine reports. Only `offline_after_s`, `heartbeat_s` and display preferences are editable in the dashboard.

## 6. Conventions

- TypeScript strict mode. Generate DB types with `supabase gen types typescript` and commit them.
- All server reads go through TanStack Query hooks in `features/*/api.ts`. No data fetching inside presentational components.
- Aggregations are done in SQL (views / RPC), not in React.
- Every page needs loading, empty, error (with retry), and stale-data states.
- Responsive: usable at 360 px width (admins will check it on a phone) and on desktop.
- Accessibility: status is never conveyed by color alone (icon + text), keyboard-navigable, labelled form fields, sufficient contrast.
- Small focused commits; each build phase ends with a runnable app.

## 7. Build order (each phase must meet its acceptance criteria before the next)

| Phase | Work | Acceptance |
|---|---|---|
| 0 | Scaffold Vite+TS+Tailwind, router, env handling, `.env.example`, README skeleton | `npm run dev` shows a login placeholder |
| 1 | Migrations: schema, RLS, functions, seed (one device `BB-001`) | A non-admin or anonymous query returns nothing; an admin query returns rows |
| 2 | Auth: login, logout, session, route guards, password reset, inactivity sign-out | Unauthenticated users are always redirected to `/login`; a signed-in non-admin sees "Access denied" and no data |
| 3 | Ingest Edge Function + SQL `ingest_events` + simulator | Simulator run populates every table; replaying the same events creates no duplicates |
| 4 | Overview page (status, gauges, KPIs, open alerts, recent transactions), realtime | Changing simulator output updates the page without refresh; stopping the simulator flips to Offline within ~90 s |
| 5 | Transactions and Alerts pages (filters, pagination, acknowledge) | Filters combine correctly; acknowledging persists and is audited |
| 6 | Analytics and System Health pages | All charts match SQL spot-checks against simulator data |
| 7 | Lab Testing page, Maintenance page, Export page | Exported CSVs open correctly in Excel; Lab metrics match a hand calculation |
| 8 | Polish, tests, deploy, README | Definition of done (below) passes |

## 8. Definition of done

- Every row of the traceability table in `DASHBOARD_SPEC.md` §12 is implemented and demonstrable with simulator data.
- RLS verified: anon and non-admin cannot read or write any table, and cannot read `device_credentials`.
- Ingest: bad token returns 401; malformed events are reported per event; duplicates are ignored; backfilled old events do not move "last seen" backwards.
- Unit tests for CSV escaping, time-window helpers (Asia/Manila day/week boundaries), and status derivation; SQL tests (or documented queries) for KPIs, uptime, and lab metrics.
- `README.md` explains: create Supabase project, run migrations, create the first admin (SQL snippet), set env vars, deploy, run simulator, rotate a device token.
- No `console.error` noise, no unused env vars, no secrets committed.
