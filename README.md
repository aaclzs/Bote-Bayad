# Bote-Bayad Admin Dashboard

Administrator web dashboard for **Bote-Bayad**, an IoT reverse vending machine that exchanges one
validated empty PET bottle for a fixed volume of refill water. The dashboard is the remote
monitoring side of the thesis prototype: machine status, bin and water-jug levels, transactions,
alerts, analytics, uptime, maintenance, account activity and CSV export.

> Scope reminder: this repository contains the **software dashboard only**. No firmware, no
> detection model, no end-user accounts, and **no personal data about bottle depositors** — the
> machine is anonymous by design.

Specifications live next to this file: `AGENTS.md` (brief and rules), `DASHBOARD_SPEC.md` (pages),
`DATABASE_AND_API.md` (schema and ingest API), `DESIGN_SYSTEM.md` (visual language),
`docs/ASSUMPTIONS.md` (decisions taken where the specs were silent).

---

## 1. Requirements

| Tool | Version |
|---|---|
| Node.js | 20.19+ or 22.12+ (tested on 24.22.2 and 26.13.0) |
| npm | 10+ |

```powershell
node -v
npm -v
```

If `npm` fails with "running scripts is disabled on this system", run once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## 2. Run the app (mock mode, no Supabase needed)

```powershell
copy .env.example .env.local    # or keep the existing .env.local
npm install
npm run dev                     # http://localhost:5173
```

**Sign in with `admin@gmail.com` / `1234`** (set in `.env.local`). Everything runs in the browser:
the simulator generates machine data, stores it in `localStorage`, and the dashboard reads it
through the same data rules as the real ingest path. No network calls, no Supabase project.

Simulator controls: <http://localhost:5173/_simulator> (also linked in the header).

Scripts:

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Type-check (`tsc -b`) then build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Type-check only |
| `npm test` | Run the Vitest unit tests once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run sim -- <mode>` | CLI device simulator (needs a Supabase project) |

## 3. Environment variables

`.env.local` (git-ignored) is what the app actually reads.

```env
VITE_DATA_MODE=mock              # mock | supabase
VITE_APP_TIMEZONE=Asia/Manila
VITE_INACTIVITY_TIMEOUT_MIN=30

VITE_MOCK_ADMIN_EMAIL=admin@gmail.com
VITE_MOCK_ADMIN_PASSWORD=1234
VITE_MOCK_ADMIN_NAME=Administrator

# Only for VITE_DATA_MODE=supabase
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

`VITE_DATA_MODE` defaults to `mock` until both Supabase values are present. **Never** put the
service-role key in a `VITE_*` variable — it would be shipped to the browser. That key belongs only in
the Edge Function environment.

## 4. Authentication (Phase 2)

- Login at `/login`, generic error for bad credentials, no hints about which email exists.
- Session persisted under a per-tab `localStorage` key; refreshing the tab keeps you signed in.
- **Inactivity sign-out after 30 minutes** (`VITE_INACTIVITY_TIMEOUT_MIN`). The timer refreshes on
  pointer/keyboard/wheel activity and is checked every 15 s.
- Each tab has its own active session. Logging out affects the current tab; **Account → Sign out
  other sessions** invalidates the other active sessions.
- Route guard: every dashboard route requires a session and an active `admin` profile. A signed-in
  account without that profile sees "Access denied" and no data.
- Account menu top right: initials avatar, name, email, Admin role, My Account and Logout.
- Forgot/reset password pages exist and work in mock mode (a recovery token is issued in the browser
  instead of an email).

In mock mode, the demo credentials live in `.env.local` and the password override lives in
`localStorage`. That store is **not security** — it only removes the Supabase dependency for the
demo. Real sign-in uses Supabase Auth with RLS (`VITE_DATA_MODE=supabase`, Phase 4 work).

## 5. Simulator and mock data (Phase 3)

`src/lib/sim/` generates the same events the Pi will send. The browser runtime applies them with the
mock equivalent of `ingest_events()`: idempotent by `event_uid`, order-tolerant, terminal
transaction states win, alerts auto-resolve, `sms_result` may arrive before its alert, percentages
are clamped, future timestamps are repaired.

On first load it seeds **7 days** of history (keeps `localStorage` around 2–3 MB), then runs a live
feed and the offline detector every 5 s.

| Mode | What it does |
|---|---|
| `live` | Heartbeat every 30 s, a bottle every 7–14 s, ~70 % accepted, level drift, alerts + SMS results, maintenance cycles |
| `backfill` | Daily rhythm with peaks at 10:00–11:00 and 12:00–13:00 Asia/Manila, batches of 100 |
| `outage` | Stops sending, queues events, flushes them late; the offline detector raises `device_offline` |
| `chaos` | Bad token (401), duplicates, shuffled order, clamping, missing `reject_reason`, future-dated event |

`/_simulator` exposes all of them with a live-feed toggle, seed/backfill controls, outage, chaos and
a reset button.

### CLI simulator (real ingest, no deployment done yet)

```powershell
npm run sim -- live  --url https://<ref>.supabase.co --token bb_dev_xxx
npm run sim -- backfill --days 14 --url ... --token ...
npm run sim -- outage --minutes 10 ...
npm run sim -- chaos ...
```

Env fallbacks: `SUPABASE_URL`, `DEVICE_TOKEN`, `DEVICE_CODE`, `SIM_SEED`. Retries 5xx and 429 with
exponential backoff and jitter; reports `accepted / duplicates / rejected` per batch.

## 6. Supabase project setup (when you leave mock mode)

### 6.1 Migrations

Create a project at <https://supabase.com/dashboard>, then run each file in **SQL Editor** in order:

1. `0001_schema.sql` — tables, indexes, `is_admin()`
2. `0002_rls.sql` — RLS, admin RPCs, realtime publication
3. `0003_functions.sql` — reporting functions
4. `0004_cron.sql` — `pg_cron` offline detector
5. `0005_seed.sql` — settings + device `BB-001`
6. `0006_ingest_events.sql` — device ingest function used by the Edge Function
7. `0007_admin_device_rpcs.sql` — audited `update_app_settings` and `update_device` RPCs (retained but no longer exposed in the UI)
8. `0008_account_activity.sql` — nullable `last_login_at` and `password_changed_at` profile columns plus recording RPCs
9. `0009_update_profile_name.sql` — audited `update_profile_name` RPC for the account name editor

All are idempotent. `0004` needs the **pg_cron** extension (Database → Extensions). `0006` must run
before the Edge Function is deployed.

### 6.2 Auth settings

**Authentication → Sign In / Providers → Email**: disable "Enable sign ups", set minimum password
length **8**, keep email confirmation on for recovery.

### 6.3 First admin

Create the user in **Authentication → Users**, copy the UUID, then:

```sql
insert into public.profiles (id, full_name, role, is_active)
values ('<uuid>', 'Administrator', 'admin', true)
on conflict (id) do update set full_name = excluded.full_name, is_active = true;
```

### 6.4 Device token

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$token = 'bb_dev_' + [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')
$token

$sha = [System.Security.Cryptography.SHA256]::Create()
($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($token)) | ForEach-Object { $_.ToString('x2') }) -join ''
```

```sql
insert into public.device_credentials (device_id, token_hash)
values (
  (select id from public.devices where device_code = 'BB-001'),
  '<hex-hash>'
)
on conflict (device_id) do update
  set token_hash = excluded.token_hash, rotated_at = now();
```

### 6.5 Edge Functions

```powershell
supabase login
supabase link --project-ref <ref>
supabase functions deploy ingest --no-verify-jwt
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

`ingest` uses `--no-verify-jwt` because it authenticates the **device token**, not a user JWT.
`SUPABASE_URL` is provided by the runtime. Nothing has been deployed from this repository yet.
The `rotate-device-token` function remains in the repository but is not exposed by the dashboard
after the Devices section was removed.

### 6.6 Tests

```powershell
npm test
npm run typecheck
```

See `docs/VERIFICATION.md` for the RLS and ingest checks that need a hosted project.

## 7. Project layout

```
bote-bayad-dashboard/
├─ docs/ASSUMPTIONS.md            # decisions taken where the specs were silent
├─ docs/METRIC_SPOT_CHECKS.md     # SQL reference queries for every chart
├─ docs/VERIFICATION.md           # RLS, ingest and release runbook
├─ supabase/
│  ├─ migrations/                 # 0001 … 0009
│  ├─ functions/ingest/           # Deno Edge Function (device ingest)
│  └─ functions/rotate-device-token/  # retained backend, no UI
├─ tools/simulator/index.ts       # CLI device simulator
├─ vercel.json netlify.toml       # SPA fallbacks
├─ public/_redirects              # Cloudflare/Netlify fallback
├─ src/
│  ├─ app/                        # router, providers, shell, nav, error boundary
│  ├─ lib/
│  │  ├─ env.ts supabase.ts       # configuration + client
│  │  ├─ time.ts format.ts csv.ts queryKeys.ts range.ts math.ts chart.ts hash.ts
│  │  ├─ mock/                    # mock database, ingest rules, transaction/alert/
│  │  │                           #   analytics/health/export queries, offline detector
│  │  └─ sim/                     # machine model, seeded RNG, every simulator mode
│  ├─ components/                 # Logo + ui/ primitives
│  ├─ styles/tokens.css           # the only place raw colours are allowed
│  └─ features/                   # auth, simulator, overview, transactions, alerts,
│                                 #   analytics, health, maintenance, export
└─ .env.example
```

## 8. Dashboard pages and metrics (Phases 4–8)

All reads go through `features/*/api.ts`, which wraps the mock query layer today and can be
replaced by Supabase queries without changing the pages. Filter state lives in the URL, so a
filtered view can be bookmarked or shared.

### 8.1 Transactions (`/transactions`)

- Paginated log (25 / 50 / 100 rows) with the columns in `DASHBOARD_SPEC.md` §5.
- Filters for date range (Today, 7 days, 30 days, custom), result, reject reason, temperature,
  final status and phase. Filters combine with AND; active filters are shown as removable chips.
- A transaction that stays `in_progress` for more than 10 minutes is displayed as **Incomplete**
  without changing the stored status.
- An event more than 5 minutes ahead of the browser clock is flagged with a **Clock skew** warning.
- Clicking a row opens a 480 px drawer with the raw `events` timeline for that `txn_id`. Missing
  expected steps are drawn as outlined pending steps. Esc closes the drawer and returns focus.
- **Export CSV** writes exactly the current filter (not just the visible page) and records an
  `export` entry in `audit_log`.

### 8.2 Alerts (`/alerts`)

- Summary cards: unresolved alerts, acknowledged alerts, SMS sent rate and failed SMS.
- Tabs: **Open** (unresolved and unacknowledged, i.e. actionable) and **All**.
- Filters: type, status, SMS status and date range. The Open tab keeps its filters when switched.
- Columns show time, type, severity, message, SMS status/time, status, acknowledgment details and
  resolution reason/time. Device-offline alerts show **SMS N/A** with an explanation tooltip,
  because a machine that cannot be reached cannot send an SMS.
- **Acknowledge** accepts an optional note. Acknowledgment does not resolve the alert; resolution
  remains automatic (maintenance event, heartbeat, level recovery or manual rule). The action
  persists and writes an `alert_ack` entry to `audit_log`.
- **Export CSV** of the current filter, also audited.

### 8.3 Analytics (`/analytics`)

The selected range and phase apply to every widget. Each chart has a **Table** toggle and an empty
state. Widgets:

1. Accepted vs rejected over time, daily or hourly.
2. Rejection reasons with counts and share of rejections.
3. Room vs cold selections with counts and share.
4. Peak usage hours 0–23 Asia/Manila; the three busiest hours are highlighted.
5. Water dispensed per day plus the cumulative total.
6. Validation latency p50/p95 over time and a latency histogram.
7. Detection confidence distribution split by accepted/rejected.

### 8.4 System Health (`/health`)

Periods: 24 hours, 7 days, 30 days or custom.

- **Machine uptime** uses heartbeat `occurred_at`, so backfilled heartbeats count and a Wi-Fi
  outage with a running machine does not become machine downtime.
- **Dashboard connectivity** uses heartbeat `received_at`, so a store-and-forward backlog is
  visible. Both uptime figures are `—` when the range contains no heartbeat, never 0 % or 100 %.
- Outage list for gaps longer than `offline_after_s`, with start, end and duration.
- Heartbeat timeline (received vs missing marks), network latency p50/p95/max, ingest delay
  (`received_at - occurred_at`), Wi-Fi/GSM signal over time, sensor errors grouped by sensor,
  ingest rejections/repairs from `ingest_errors`, and SMS reliability.

### 8.5 Metric definitions

| Term | Definition |
|---|---|
| Transaction | One bottle submission attempt (`txn_id`), accepted or rejected. |
| Completed transaction | Accepted and dispensed. |
| Today | Since 00:00 Asia/Manila. |
| This week | Since Monday 00:00 Asia/Manila. |
| Total | All time for the selected phase. |
| Rejection rate | Rejected ÷ (accepted + rejected). |
| Water dispensed | Sum of `dispensed_ml` for completed transactions (flow sensor). |
| Validation latency | `validation_latency_ms`, measured on the machine from bottle-inserted to decision. |
| Machine uptime | 1 − heartbeat gaps > `offline_after_s`, using `occurred_at`. |
| Connectivity | The same calculation using `received_at`. |
| SMS sent rate | Sent ÷ (sent + failed). Pending and not-applicable are excluded. |

`docs/METRIC_SPOT_CHECKS.md` contains the SQL reference query for each chart and for the
maintenance summary so the displayed numbers can be checked against the database.

### 8.6 CSV rules

Exports are generated in the browser from the filtered query results. Files are UTF-8 with a BOM,
CRLF line endings, quoted/escaped fields and an injection guard on text cells. Timestamps appear
twice: ISO UTC and Asia/Manila text. Every export is recorded in `audit_log`.

### 8.7 Maintenance (`/maintenance`)

Read-only timeline of `bin_emptied` and `jug_replaced` events, newest first, with level before/after,
bottle count and note. Summary cards show the last bin emptied, last jug replaced, average bin
interval, bottles per cycle and completed transactions per jug. The note is the only editable field
and is saved through `add_maintenance_note` (audited as `maintenance_note`).

### 8.8 Export (`/export`)

Six datasets: transactions, alerts, level readings, heartbeats, maintenance events and daily
summary. Each card has its own range and phase filter (phase is disabled where the dataset has no
phase column), processes rows in chunks of 1,000 with a progress bar, and supports cancel before
download. Every successful export is audited.

### 8.9 My Account (`/account`)

- Full-width profile header with a large circular avatar, initials fallback and camera upload with
  a circular crop window (drag to reposition, zoom slider, Cancel/Save), PNG/JPG/WebP validation
  and a 512 KB limit. The photo is saved as a square only after Save.
- Name, email and one **Administrator** role badge.
- Account activity: last login, password last changed, and active sessions. The current session is
  marked; **Sign out other sessions** invalidates the other active sessions.
- Change password enforces the 8-character minimum and updates the password-changed time.

### 8.10 Tests and release

```powershell
npm test            # 45 Vitest unit tests
npm run typecheck
npm run build
```

`docs/VERIFICATION.md` contains the RLS and deployed-ingest runbook. `vercel.json`, `netlify.toml`
and `public/_redirects` provide the SPA fallback for the supported hosts.

## 9. Status

| Phase | Scope | State |
|---|---|---|
| 0 | Scaffold, tokens, router, env handling | done |
| 1 | Migrations 0001–0009 | done |
| 2 | Auth: login, guards, session, inactivity, account menu | done (mock) |
| 3 | Mock data + simulator, Edge Functions + `ingest_events` files | done (not deployed) |
| 4 | Overview: status, gauges, KPIs, activity, alerts, transactions | done |
| 5 | Transactions, Alerts | done (mock) |
| 6 | Analytics, System Health | done (mock) |
| 7 | Maintenance, Export | done (mock) |
| 8 | Tests, deploy, polish | done except hosted deployment (no credentials supplied) |

Lab Testing and Devices were removed from the dashboard by a later request. Their tables, columns,
mock data and backend functions remain intact; see `docs/ASSUMPTIONS.md` for the unused inventory.
Settings and Help remain routed placeholders per `docs/ASSUMPTIONS.md` §38. Nothing is faked: every
number on the built pages comes from simulator data.

## 10. Deploy

Static SPA; any host works if unknown paths rewrite to `index.html`. The repository now includes the
fallbacks, so no manual rewrite is required:

- **Vercel**: `vercel.json` rewrites `/(.*)` → `/index.html`; build `npm run build`, output `dist`.
- **Netlify**: `netlify.toml` publishes `dist` with `/* /index.html 200`.
- **Cloudflare Pages**: `public/_redirects` is copied to `dist`; build `npm run build`.

Set the env vars in the host dashboard and deploy the ingest Edge Function as described in §6.5.
Nothing has been deployed from this workstation. Free-tier caveat: Supabase free projects pause
after inactivity and have realtime/request limits — heartbeats keep it awake during the pilot, but
check before a demo.

## 11. Troubleshooting

| Symptom | Fix |
|---|---|
| Login says "Incorrect email or password" | Check `.env.local`; restart `npm run dev` after editing env |
| Overview is empty | Open `/_simulator` and press "Start live feed" |
| "Wider screen needed" | v1 is desktop-only (≥1024 px), by design |
| Machine never goes offline in mock | Stop the live feed; the threshold is 90 s without a heartbeat |
| Offline alert never appears (Supabase) | Check `pg_cron` and `cron.job` for `mark-offline-devices` |
| Profile photo is rejected | Use PNG, JPG or WebP at 512 KB or smaller |
| Signed out from another active session | Another session used **Sign out other sessions**; sign in again |
| `npm` blocked by execution policy | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
