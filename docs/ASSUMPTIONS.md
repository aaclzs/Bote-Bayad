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
edited from Devices).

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

**Decision:** the Edge Function (`rotate-device-token`) is built in Phase 7 together with the Devices
page. The database shape already supports it (`device_credentials.rotated_at`).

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
named in `AGENTS.md`). Name and location are editable from the Devices page.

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

Mock login is `admin@gmail.com` / `1234` (`.env.local`, overridable). The real policy (12+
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

The simulator page can label recent transactions automatically so the Lab Testing page has data.
Those labels are a convenience for demos, not measurements; each row is marked
"Demo auto-label (simulator), not a measured trial" in `labNote`.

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



