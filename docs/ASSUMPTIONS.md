# Assumptions and decisions

Every entry here is a place where the four specification documents were silent, ambiguous, or in
conflict, and a default had to be chosen to keep building. Anything the specs do state is not
repeated here.

**Precedence used:** `DESIGN_SYSTEM.md` for look, layout and responsiveness → `AGENTS.md` for hard
rules and build order → `DASHBOARD_SPEC.md` for behaviour → `DATABASE_AND_API.md` for data.

---

## 1. Responsive scope

`AGENTS.md` asks for usability at 360 px with a bottom tab bar; `DESIGN_SYSTEM.md` §2 defers mobile
and tablet to v2 and supports **1024–1920 px**, showing a friendly notice below 1024 px.

**Decision:** desktop-first v1. The sidebar is 248 px, collapsing to a 72 px icon rail below 1280 px;
below 1024 px the app shows "Wider screen needed" instead of a crushed layout. The AGENTS mobile
requirement is deferred with the rest of v2.

## 2. Device selector and phase filter

`DASHBOARD_SPEC.md` §3 places a device selector, phase filter and connection badge in the header.
They need a device list and phase switching that the current scope does not use (one machine, phase
seeded by the database; the Devices editor was later removed).

**Decision:** they are not in the top bar. The header shows the page title, the live clock and the
Simulator link; the connection state is shown on the Overview status card and in the offline banner.
No placeholder device name or fake "Live" badge is displayed, because inventing status is forbidden.

## 3. KPI totals ignore the date range

The reference SQL for `dashboard_kpis` takes only `p_device` and `p_phase`, while the function table
says other functions take `p_from`/`p_to`.

**Decision:** keep the reference signature. "Today" and "this week" are computed server-side from
`now()`, and "total" means all time for the phase. The Analytics page's date range therefore does not
filter the KPI cards, and the UI label says "Total (all time, this phase)".

## 4. CSV injection guard applies to text only

`DASHBOARD_SPEC.md` §12 says to prefix cells starting with `=`, `+`, `-`, `@` with an apostrophe.
Applied literally, every negative number would become text in Excel.

**Decision:** the guard runs on string cells; numeric cells are emitted as numbers. A negative
measurement stays numeric, while text such as `=cmd` is neutralised. Header labels are guarded too.

## 5. Missing values are never zero

Wherever a rate has a zero denominator (rejection rate, lab accuracy, uptime with no heartbeats) the
SQL returns `NULL`, and the UI renders `—`. An empty state is never drawn as `0` or `0 %`.

Concretely: `device_uptime` returns all-NULL when the device has no heartbeat inside the requested
window, instead of reporting 0 % or 100 %.

## 6. Response time in lab metrics uses labelled rows

`DATABASE_AND_API.md` §3.2 does not say whether latency is computed over all transactions or only
labelled ones, while `DASHBOARD_SPEC.md` §11 says the page's metrics use labelled rows.

**Decision:** latency statistics in `lab_metrics` use labelled rows, so every number on the page
refers to the same sample. The System Health page reports latency over all transactions separately.

## 7. Aggregation lives in functions, not views

`DATABASE_AND_API.md` §2 requires `security_invoker = true` on views. v1 defines **no views**; all
aggregation is in `security invoker` functions, which get the same RLS behaviour.

**Decision:** if a view is ever added, it must be created `with (security_invoker = true)`. This is
noted at the top of `0003_functions.sql`.

## 8. Device edits are column-limited by a trigger

The spec allows admins to update `devices`, restricted to `name, location, phase, is_active`, and
suggests "a column-limited RPC or a trigger".

**Decision:** trigger `devices_guard_admin_update` rejects changes to any other column **unless the
caller has no end-user JWT** (service role), so ingest can still maintain `firmware_version` and
`last_seen_at`. Admins therefore edit the registry directly with `update`, and the attempt to change
another column fails loudly.

## 9. Table grants

Supabase grants `ALL` on new public tables to `anon`/`authenticated` by default and relies on RLS.
On top of RLS, this project removes write grants from clients on every device-written table and
revokes all access to `device_credentials`. `devices` and `app_settings` keep their `UPDATE` grant
because their RLS policies require it; `lab_alert_trials` keeps `INSERT` for the same reason.

## 10. Token rotation endpoint is Phase 7

`DASHBOARD_SPEC.md` §13 wants rotation through an admin-only Edge Function. Phase 1 has no Edge
Functions, so the README documents rotation with a SQL snippet.

**Decision:** the Edge Function (`rotate-device-token`) was built in Phase 7 together with the
Devices page. The Devices page was later removed; the function and `device_credentials.rotated_at`
remain as unused backend code. See §62.

## 11. `ingest_events` is Phase 3

`DATABASE_AND_API.md` §7 calls `rpc('ingest_events', …)` from the Edge Function, but the catalogue of
migrations in `AGENTS.md` (0001–0005) does not include it and Phase 3 owns the ingest work.

**Decision:** `ingest_events`, the Edge Function and the simulator are written in Phase 3. No Phase 1
object references them.

## 12. `app_settings` values are JSON scalars

`app_settings.value` is `jsonb`, so numeric settings are stored as JSON numbers (`90`, `30`) and read
with `#>> '{}'`. The offline detector falls back to 90 s if the row is missing or malformed.

## 13. Offline alert timestamp and duplicates

`0004_cron.sql` timestamps the `device_offline` alert at `last_seen_at + offline_after_s` (when the
machine actually went offline), not at the moment the job ran. Duplicates are prevented twice over:
the `alerts_one_open` partial unique index and an explicit `not exists` predicate.

Devices that have never been seen (`last_seen_at is null`) do not produce offline alerts — there is
no evidence they were ever online.

## 14. Realtime publication is added defensively

`alter publication ... add table` fails if the table is already published, which makes re-running
`0002_rls.sql` error out. The migration therefore checks `pg_publication_tables` first.

## 15. Lab alert trials are inserted directly

`DATABASE_AND_API.md` §2 grants admins `insert` on `lab_alert_trials` (no RPC is listed).

**Decision:** follow the spec — direct insert with an RLS `with check (is_admin())` policy. These rows
are small manual test notes, and the audit-log requirement in the spec does not list them.

## 16. Locale and formatting

Numbers use `en-PH` thousands separators. Relative time (`formatRelative`) shows `just now`, `N min`,
`N h`, `N d`, `N wk`, then falls back to an absolute date after ~5 weeks. A future `occurred_at` is
shown as "in the future", never as "just now", matching the clock-skew rule.

## 17. Sample device details

`0005_seed.sql` creates `BB-001` named "Bote-Bayad prototype" at "PUP Parañaque" (the institution
named in `AGENTS.md`). Name and location were editable from the Devices page before that page was
removed; the stored values remain unchanged. See §62.

## 18. Node toolchain on this machine

Node.js was not installed on the workstation. A portable Node 24.22.2 LTS was unpacked to
`%LOCALAPPDATA%\Programs\nodejs` and used for `npm install`, `npm run build` and `npm run dev`, because
the `winget` installer could not complete without an interactive elevation prompt. `@types/node` was
added as a dev dependency so the Vite config can use `node:url` for the `@/` path alias.

## 19. Routes are intentionally unguarded until Phase 2

Every dashboard route is reachable today. This is the Phase 2 scope; nothing in the UI pretends a
user is signed in, and no data can be read before auth exists because there is no Supabase project
configured yet. When Phase 2 lands, the guard wraps the `AppShell` route and checks `profiles`.

## 20. Timezone handling on the client

`VITE_APP_TIMEZONE` defaults to `Asia/Manila` and is only used for display and for computing
"today/this week" on the client (e.g. date-range presets). Server-side aggregation always uses
`Asia/Manila` explicitly, independent of the client setting.

---

# Phase 2 and 3 decisions

## 21. Mock authentication instead of Supabase Auth

There is still no Supabase project, so Phase 2 runs against a mock credential store
(`src/features/auth/authStore.ts`): credentials come from `.env.local`, a session lives in
`localStorage`, and password changes only affect this browser.

**Decision:** keep the same UI and guard behaviour for both modes so switching to
`VITE_DATA_MODE=supabase` later only replaces the provider, not the pages. The mock store is clearly
labelled as demo-only in code comments; it is not a security boundary. RLS remains the real gate
once Supabase is connected.

## 22. Demo credentials and password policy

Mock login is `admin@gmail.com` / `1234` (`.env.local`, overridable). The real policy (8+
characters) is enforced where new passwords are *set* — reset and change-password — not on the
existing demo password, because it is a fixture, not a user-chosen secret.

## 23. Inactivity timing

The 30-minute timer is measured from the last interaction, refreshed at most every 15 s, and checked
every 15 s. The timestamp is stored with the session, so closing the browser and returning after the
timeout also signs the user out. The sign-out reason is kept in `localStorage` and shown once on the
login page.

## 24. Mock data shape and retention

Mock rows mirror `DATABASE_AND_API.md` §1 in camelCase, including fields the current pages do not
use yet, so Phases 4–7 only add presentation. `localStorage` caps the snapshot
(~5 MB budget): 6,000 heartbeats, 1,500 raw events, 800 level readings, 3,000 transactions.

The browser seeds **7 days** of history instead of 14. Fourteen days produced a ~5 MB snapshot,
which sits on the storage limit; the CLI simulator still defaults to `--days 14` for real ingests.

## 25. Simulator cadence

The browser simulator sends heartbeats every 30 s (the real value) but a bottle every 7–14 s, so the
dashboard visibly moves without distorting `last_seen_at` or the 90 s offline threshold. Backfill
uses 60 s heartbeats inside 07:00–19:00 Asia/Manila; the machine is "off" at night, which the uptime
view correctly reads as downtime.

## 26. `ingest_events` is migration 0006

`AGENTS.md` lists migrations 0001–0005, but Phase 3 requires the SQL function the Edge Function
calls. It is delivered as `0006_ingest_events.sql` so the earlier files stay exactly as specified.
Run it before deploying the function.

## 27. Edge Function is written but not deployed

`supabase/functions/ingest/index.ts` and `0006_ingest_events.sql` are complete files, reviewed for
the documented behaviour (token check, envelope validation, per-event results, no token logging).
They have not been deployed or executed against a database, per instruction. The Edge Function
requires `--no-verify-jwt` because device tokens are not Supabase JWTs.

## 28. Lab "auto-label" is a demo shortcut

The simulator page could label recent transactions automatically so the Lab Testing page had data.
Those labels were a convenience for demos, not measurements. The control and the Lab Testing page
were later removed; existing labels in stored data are untouched. See §62.

## 29. CLI simulator runner

`tools/simulator` is TypeScript executed through `tsx` (`npm run sim -- …`). It imports the shared
generator in `src/lib/sim/` so browser and CLI produce identical data. `tools/` is outside the
TypeScript project, so `tsc -b` does not type-check it; the shared library it imports is checked.

---

# Phase 4 revisions

## 30. Shell layout

The top bar carries only the page title, the live Asia/Manila clock and the Simulator link. The
account menu lives at the bottom of the sidebar as a chip (initials + name + email) and opens upward
with My Account, Change password and Logout. Below 1280 px the sidebar collapses to the icon rail and
the chip shows the avatar only. The device selector and phase filter from `DASHBOARD_SPEC.md` §3 are
still deferred: there is one device and no phase switching UI is specified.

## 31. No comments in source

Every source file (`src/`, `supabase/`, `tools/`, build configs) is comment-free, as required. The
one exception is documentation: `README.md`, `docs/` and the specification files. TypeScript's
`vite/client` reference moved from a triple-slash comment into `tsconfig.app.json` (`types`) so no
comment is needed for the CSS import to resolve.

## 32. Blank empty states

Cards, lists and pages without data render nothing: no illustration, no "no data" sentence. Loading
uses skeletons, which disappear as soon as the simulator has data.

## 33. Online/offline and the banner

`isOnline` is computed client-side from `last_seen_at` versus `settings.offline_after_s` (90 s),
re-evaluated every 5 s through a shared `useNow` hook. When offline, the Overview shows a warning
banner with the moment the machine went offline, and every reading is labelled "Last known".

## 34. Gauge thresholds

Gauge markers use the thresholds the machine reports (`device_state.reportedConfig`): jug low 20 %,
bin full 90 %. The bin is always labelled "Estimated" because its level is derived from bottle count
and weight, never measured directly.

## 35. Mock mode is single-writer

Each browser tab runs its own simulator and writes the same `localStorage` snapshot. Two dashboard
tabs therefore race and can double the data. Use one tab for demos; the Supabase path has no such
issue.

---

# Header, gauges and density revisions

## 36. Header geometry

The top bar and the sidebar brand area are both exactly 72 px with a bottom hairline, so the two
lines read as one continuous rule. The page title starts 19 px from the top with a 34 px line box,
which puts its centre at 36 px — the same centre as the 44 px logo and the wordmark. The brand's left
padding is 24 px, matching the icon edge of a nav item (12 px container + 12 px item padding).

## 37. Flat level bars

The tank gauges were replaced by flat progress bars (`--neutral-bg` track, solid fill, 400 ms width
transition). Colour follows status: blue when OK, amber when low or nearing full, red when empty or
full, grey when the reading is last known. `DESIGN_SYSTEM.md` §7.3 now documents this component.

## 38. Settings and Help

Both are routed (`/settings`, `/help`) and reachable from the sidebar footer. Per the finished-product
rule they render only the page title and clock with an empty content area; they are placeholders for
future settings and documentation, not broken pages.

## 39. Density

Cards use 20 px padding, grids 20 px gaps, the activity chart is 220 px tall, and no card has a fixed
height. Cards in a row stretch to a shared height, with content-sized rows above and below.

---

# Phase 5 and 6 decisions

## 40. Mock pagination is still paginated

`DASHBOARD_SPEC.md` §5 asks for server-side pagination. Mock mode has no server, so
`src/features/transactions/api.ts` and `src/features/alerts/api.ts` filter and paginate the
in-memory snapshot before returning rows. The page never renders more than the selected page size,
and the footer reports the full filtered count. The same UI can call Supabase with `range()` later.

## 41. Alert tab and counter semantics

The Alerts page has three display statuses: **Open** (neither acknowledged nor resolved),
**Acknowledged** (acknowledged but unresolved) and **Resolved**. The **Open** tab lists only
unacknowledged, unresolved alerts (the actionable queue), while the **Open alerts** summary card
counts all unresolved alerts, including acknowledged ones. This keeps `TC44` and `TC46` both true:
acknowledging removes an alert from the actionable tab but does not change the unresolved count
until it resolves.

## 42. SMS sent rate

SMS sent rate is `sent ÷ (sent + failed)` over the selected range. Pending results have no outcome
yet and not-applicable alerts (device offline) cannot send an SMS, so both are excluded from the
denominator. The counts of sent, failed and pending are always shown next to the rate.

## 43. Date presets

- **Today**: 00:00 Asia/Manila to now.
- **7 days**: today plus the previous six calendar days, starting at 00:00 Asia/Manila.
- **30 days**: 30 calendar days, starting at 00:00 Asia/Manila.
- **24 hours** (System Health only): a rolling 24-hour window.
- **Custom**: inclusive local days, 00:00 on the first day to 23:59:59.999 on the last day.

The selected range and phase are stored in the URL, so a filtered view can be reopened or shared.

## 44. Analytics bucketing

- Daily buckets are Asia/Manila calendar days and include empty days so the line/bar series keeps a
  continuous axis.
- The accepted/rejected chart can switch between daily and hourly. Hourly buckets are real
  consecutive hours across the selected range, not hour-of-day totals; the peak-hours chart is the
  separate 0–23 distribution.
- Latency uses day buckets for ranges longer than two days and hour buckets for shorter ranges.
  Buckets with no measured latency are `null`, so the chart leaves a gap instead of drawing a zero.
- Confidence bins are 0.0–0.1 … 0.9–1.0. A confidence of exactly 1.0 falls into the last bin.

## 45. Heartbeat timeline resolution

One mark per expected `heartbeat_s` interval is drawn when it fits. For long ranges the timeline is
aggregated to at most 1,440 marks and the caption states the effective resolution (for example
"Each mark covers about 7 m"). Received marks are blue, missing marks are red, and outage bands are
drawn behind the strip. The exact outage start/end timestamps remain in the outage table.

## 46. Uptime window and nulls

Uptime follows `device_uptime()`: every gap longer than `offline_after_s` is downtime and a range
with no heartbeat returns `—` for both uptime and downtime rather than 0 % or 100 %. Machine uptime
uses `occurred_at` and clamps the window start to the first heartbeat, so the period before the
machine first booted is not charged as downtime. Connectivity uses `received_at` over the full
window. A one-time backfill therefore appears as connectivity downtime for the period before the
dashboard received it, which is the intended interpretation of the metric. The outage list still
uses the full range as sentinels, matching `outages()`.

## 47. CSV columns for the new pages

Transaction exports include the table columns plus UTC and Asia/Manila timestamps, completed time,
lab ground truth and lab note. Alert exports include acknowledgment and resolution details, SMS
times, alert UID and the JSON details. Exporting writes an `export` entry to `audit_log` with the
dataset, range and row count. The mock audit actor is the signed-in mock admin.

## 48. Incomplete and clock-skew display

A transaction with stored `final_status = 'in_progress'` older than ten minutes is displayed as
**Incomplete**; the stored row is never mutated. A row whose `started_at` or `completed_at` is more
than five minutes ahead of the browser clock shows a **Clock skew** warning instead of a relative
time. Ingest already clamps events more than five minutes in the future, so this is a defensive UI
check for older or imported data.

## 49. Empty states on the new pages

The Phase 4 choice of rendering nothing for empty cards (§32) is replaced on Phases 5–6 by the
explicit empty state in `DESIGN_SYSTEM.md` §7.8 and `AGENTS.md` rule 8: "No data yet" or
"No data for this range", with a one-line explanation. The data itself is never invented or shown
as zero when it is missing.

## 50. Chart colour tokens

Semantic chart colours live in `src/styles/tokens.css` as `--chart-*` variables and are referenced
through `src/lib/chart.ts`. This keeps raw hex values out of components and leaves the Recharts
palette consistent across Analytics and System Health.

## 51. Error boundary

`src/app/ErrorBoundary.tsx` wraps the routed content inside the app shell. A render error shows a
card with the message and a **Try again** button; the shell, navigation and session remain usable.
Mock queries have no network error path, so a query-level error state is not reachable in this mode.

## 52. Mock event retention and the timeline

The mock store keeps the newest 1,500 raw events (§24). After seven days of backfill, the oldest
transactions no longer have their raw events, so their drawer timeline can be empty even though the
transaction row exists. This is a demo-storage limit only; the Supabase `events` table is
append-only and keeps the full timeline. Recent transactions always have a complete timeline.

---

# Phase 7 and 8 decisions

## 53. Maintenance summary definitions

The maintenance cards are derived, not stored:

- **Average bin interval**: mean time between consecutive `bin_emptied` events; `—` with fewer than
  two events.
- **Bottles per cycle**: mean `bin_bottle_count` recorded immediately before a `bin_emptied` event,
  with its own n.
- **Transactions per jug**: completed transactions ÷ `jug_replaced` events; `—` when there are no
  jug replacements.

The timeline is read-only. The only editable field is the note, saved through
`add_maintenance_note` in Supabase and the equivalent mock action, and audited as
`maintenance_note`.

## 54. Lab metrics ratios

`buildLabMetrics` mirrors `public.lab_metrics()` and returns rates as fractions (`0.85`), not
percentages. The UI and CSV format them as percentages. A zero denominator returns `null` and
renders `—`, never `0%`. Only rows with `expected_outcome` and a derivable actual outcome count as
labelled. The label queue shows at most 20 recent unlabelled transactions in the selected range and
phase; labelling is a `label_transaction` RPC (mock action) and writes `txn_label` to the audit log.

## 55. Alert trial log

`lab_alert_trials` is inserted directly by admins, as specified in `DATABASE_AND_API.md` §2. No
audit entry is written for these small manual trial notes; the audit list in the spec does not
include them. The summary rates treat a missing `sms_received` as not received, matching the SQL
`avg(case when sms_received then 1.0 else 0 end)`.

## 56. Export page

Each of the seven datasets has its own range and phase controls, as the test plan requires. The
phase control is disabled for datasets that have no phase column. Mock exports process rows in
chunks of 1,000 and yield to the browser so the progress bar updates; Cancel stops before any file
is created. The real implementation must fetch 1,000-row pages from Supabase in the same loop.

The lab metrics summary exports percentages (the internal ratios × 100) and includes `n` and the
formula for every row. Every successful export writes an `export` audit entry with dataset, range
and row count.

## 57. Device token rotation in mock mode

The browser cannot store a plaintext token safely and the simulator needs a token to keep working.
Mock rotation therefore:

- generates a new `bb_dev_…` token;
- computes its SHA-256 hash and stores only `{tokenHash, rotatedAt}` in the mock snapshot;
- keeps the plaintext only in module memory so the running simulator continues to ingest;
- shows the token once in a modal and never persists it.

Reloading the browser resets the mock ingest token to the built-in simulator token; this is a demo
shortcut, not the security model. In Supabase mode the admin-only `rotate-device-token` Edge
Function writes only the hash, and the old token stops working immediately.

## 58. Device and settings RPCs

`0007_admin_device_rpcs.sql` adds `update_app_settings` and `update_device`, both `security definer`
with an admin check, validation and an audit entry. The mock actions implement the same validation
and audit shape. `offline_after_s` must be at least twice `heartbeat_s`; machine-owned timers and
thresholds remain read-only.

## 59. Tests and verification

Phase 8 adds Vitest (`npm test`) with 45 tests for CSV, Manila windows, status derivation, ingest,
analytics, maintenance and account sessions. `docs/VERIFICATION.md` is the runbook for RLS and
ingest checks against a hosted project. `docs/METRIC_SPOT_CHECKS.md` contains the SQL for every
chart and for the KPI, uptime and maintenance checks. No hosted database existed in this
environment, so the RLS and deployed-function checks are documented rather than executed.

## 60. Deployment

`vercel.json`, `netlify.toml` and `public/_redirects` contain the SPA fallback for the three hosts
named in `AGENTS.md`. No deployment was performed from this workstation because no hosting or
Supabase credentials were supplied. The build output is a static `dist/` folder.

---

# Admin revision: navigation and account

## 61. Sidebar categories

The sidebar is grouped into **Main** (Overview), **Management** (Transactions, Alerts,
Maintenance), **Insights** (Analytics, System Health, Export) and **System** (Settings, Help).
Category labels are uppercase, muted and hidden in the 72 px icon rail; thin dividers separate the
groups. The existing responsive collapse (248 px at xl, 72 px below xl) and active state are
unchanged. No notification badges existed in the original navigation, so none were removed.

## 62. Devices and Lab Testing removed

The Devices and Lab Testing pages, routes, navigation entries, components, simulator buttons and
lab metrics export dataset were removed. No simulated or stored records were deleted. The following
remain unused so they can be kept or removed deliberately:

- **Database objects**: `device_credentials`, `lab_alert_trials`, the lab columns on
  `transactions` (`expected_outcome`, `measured_ml`, `lab_note`, `labelled_by`, `labelled_at`),
  `public.lab_metrics()`, the `0007` settings/device RPCs and `rotate-device-token` Edge Function.
- **Mock data**: `deviceCredentials`, `labAlertTrials` and the lab columns on mock transactions stay
  in the persisted snapshot; the mock event log still records the same raw event types.
- **Audit actions**: `token_rotate`, `settings_update`, `device_update` and `txn_label` remain in the
  type union because backend functions can still write them; no dashboard page triggers them now.
- **Device/app settings**: `app_settings.offline_after_s` and `heartbeat_s` are still used by the
  offline detector and simulator; only the editor was removed with Devices.

`docs/METRIC_SPOT_CHECKS.md` no longer presents lab metrics as a dashboard feature. The SQL
objects themselves were not dropped.

## 63. Account activity and profile picture tracking

Mock mode now records:

- `lastLoginAt` and `passwordChangedAt` in `bb.auth.credentials.v1` and the current session;
- up to 10 active sessions in `bb.auth.sessions.v1`, each with a session id, device label, created
  time and last activity; sessions older than the 30-minute inactivity window are pruned;
- the current session is stored under a per-tab `localStorage` key whose tab id lives in
  `sessionStorage`, so two tabs can hold different sessions and refresh keeps each tab signed in;
- the current session is marked and **Sign out other sessions** removes the others, which signs
  those tabs out with an "expired" notice;
- the profile photo as a data URL in `bb.auth.credentials.v1` and the session, limited to PNG/JPG/
  WebP and 512 KB; the upload opens a circular crop dialog with drag and zoom, exports a square
  512 px WebP (or a smaller square if the browser cannot encode WebP under the limit), and is only
  written after Save; only the current browser receives it.

Migration `0008_account_activity.sql` adds nullable `profiles.last_login_at` and
`profiles.password_changed_at` plus `record_login()` and `record_password_change()` for the future
Supabase auth path. Supabase Auth itself owns active sessions (`auth.sessions`); no duplicate
session table was added. The account page currently uses the mock store because the whole dashboard
runs in `VITE_DATA_MODE=mock`.



