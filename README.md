# Bote-Bayad Admin Dashboard

Administrator web dashboard for **Bote-Bayad**, an IoT reverse vending machine that exchanges one
validated empty PET bottle for a fixed volume of refill water. The dashboard is the remote
monitoring side of the thesis prototype: machine status, bin and water-jug levels, transactions,
alerts, analytics, uptime, lab-testing metrics and CSV export.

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
- Session persisted in `localStorage`; refreshing keeps you signed in.
- **Inactivity sign-out after 30 minutes** (`VITE_INACTIVITY_TIMEOUT_MIN`). The timer refreshes on
  pointer/keyboard/wheel activity and is checked every 15 s.
- Signing out in one tab signs out the others (storage events).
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
| `lab` | Trials with ground truth for the Lab Testing page (a few deliberately misclassified) |

`/_simulator` exposes all of them, plus "Auto-label for demo" (writes demo ground truth; it is not a
measured trial and says so in the lab note).

### CLI simulator (real ingest, no deployment done yet)

```powershell
npm run sim -- live  --url https://<ref>.supabase.co --token bb_dev_xxx
npm run sim -- backfill --days 14 --url ... --token ...
npm run sim -- outage --minutes 10 ...
npm run sim -- chaos ...
npm run sim -- lab --count 24 ...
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

All are idempotent. `0004` needs the **pg_cron** extension (Database → Extensions). `0006` must run
before the Edge Function is deployed.

### 6.2 Auth settings

**Authentication → Sign In / Providers → Email**: disable "Enable sign ups", set minimum password
length **12**, keep email confirmation on for recovery.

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

### 6.5 Edge Function

```powershell
supabase login
supabase link --project-ref <ref>
supabase functions deploy ingest --no-verify-jwt
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

`--no-verify-jwt` is required: the endpoint authenticates the **device token**, not a user JWT.
`SUPABASE_URL` is provided by the runtime. Nothing has been deployed from this repository yet.

## 7. Project layout

```
bote-bayad-dashboard/
├─ docs/ASSUMPTIONS.md            # decisions taken where the specs were silent
├─ supabase/
│  ├─ migrations/                 # 0001 … 0006
│  └─ functions/ingest/index.ts   # Deno Edge Function (device ingest)
├─ tools/simulator/index.ts       # CLI device simulator
├─ src/
│  ├─ app/                        # router, providers, shell, nav
│  ├─ lib/
│  │  ├─ env.ts supabase.ts       # configuration + client
│  │  ├─ time.ts format.ts csv.ts queryKeys.ts
│  │  ├─ mock/                    # mock database, ingest rules, queries, offline detector
│  │  └─ sim/                     # machine model, seeded RNG, every simulator mode
│  ├─ components/                 # Logo + ui/ primitives
│  ├─ styles/tokens.css           # the only place raw colours are allowed
│  └─ features/                   # auth, simulator, overview, transactions, alerts,
│                                 #   analytics, health, maintenance, labtest, export, devices
└─ .env.example
```

## 8. Status

| Phase | Scope | State |
|---|---|---|
| 0 | Scaffold, tokens, router, env handling | done |
| 1 | Migrations 0001–0005 | done |
| 2 | Auth: login, guards, session, inactivity, account menu | done (mock) |
| 3 | Mock data + simulator, Edge Function + `ingest_events` files | done (not deployed) |
| 4 | Overview: status, gauges, KPIs, activity, alerts, transactions | done |
| 5 | Transactions, Alerts | next |
| 6 | Analytics, System Health | todo |
| 7 | Lab Testing, Maintenance, Export, Devices | todo |
| 8 | Tests, deploy, polish | todo |

Pages that are not built yet render only the page title and the live clock, with an empty content
area. Nothing is faked: every number on the Overview comes from the simulator.

## 9. Deploy

Static SPA; any host works if unknown paths rewrite to `index.html`.

- **Vercel**: preset Vite, build `npm run build`, output `dist`, rewrite `/(.*)` → `/index.html`.
- **Netlify**: `/* /index.html 200`, publish `dist`.
- **Cloudflare Pages**: build `npm run build`, output `dist`, SPA fallback on.

Set the env vars in the host dashboard. Free-tier caveat: Supabase free projects pause after
inactivity and have realtime/request limits — heartbeats keep it awake during the pilot, but check
before a demo.

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| Login says "Incorrect email or password" | Check `.env.local`; restart `npm run dev` after editing env |
| Overview is empty | Open `/_simulator` and press "Start live feed" |
| "Wider screen needed" | v1 is desktop-only (≥1024 px), by design |
| Machine never goes offline in mock | Stop the live feed; the threshold is 90 s without a heartbeat |
| Offline alert never appears (Supabase) | Check `pg_cron` and `cron.job` for `mark-offline-devices` |
| `npm` blocked by execution policy | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
