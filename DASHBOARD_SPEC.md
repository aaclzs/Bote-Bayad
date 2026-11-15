# Dashboard Specification (Frontend + Behavior)

Source of truth: the Bote-Bayad thesis manuscript (Scope and Limitations) and the prototype rules. The dashboard serves **administrators** (environmental management / maintenance staff, university management) and the **researchers**, who need data for evaluation.

## 1. Users and access

- Single role: **admin**. Admins are created manually in Supabase Auth, then added to `profiles`. There is no self-signup UI.
- No end-user (depositor) accounts or identification exist anywhere. Transactions are anonymous.
- Roles for future use (e.g. read-only) are out of scope.

## 2. Authentication and session (required)

- **Login page** (`/login`): email + password, show/hide password, inline errors, generic error message for bad credentials ("Incorrect email or password"), disabled button while submitting.
- **Forgot password** (`/forgot-password`) and **set new password** (`/reset-password`) using Supabase email flow.
- **Route guard**: every route except the three above requires a session **and** an active admin profile. Check `profiles` after sign-in; if missing/inactive, sign out and show "Your account does not have dashboard access."
- **Session**: persisted; auto-refresh token; **sign out after 30 min of inactivity** (configurable constant); manual **Logout** in the header; sign-out in one tab signs out others (`onAuthStateChange`).
- **Account menu**: shows email, change password, logout.
- Never put the service-role key in the client. Never trust client-side role checks alone; RLS enforces access.
- Brute-force protection relies on Supabase Auth rate limits. Do not leak whether an email exists.

## 3. Global layout

- Header: app name "Bote-Bayad Admin", **device selector** (default: the only device), **phase filter** (All / Lab / Pilot), **connection badge** (Live / Reconnecting / Polling), account menu.
- Sidebar (bottom tab bar on mobile): Overview, Transactions, Alerts, Analytics, System Health, Maintenance, Lab Testing, Export, Devices.
- Global banner when the selected device is **Offline** ("Machine offline since <time>. Levels shown are last known.") and when the browser is offline.
- All timestamps shown as `Asia/Manila` with relative time on hover/tooltips ("3 min ago"). Provide a consistent `formatDateTime` helper.

## 4. Overview page (`/`): the must-haves

Top to bottom:

1. **Machine status card**
   - Online / Offline badge (icon + text), **last seen** (absolute + relative).
   - Online is computed client-side: `now - last_seen_at < offline_after_s` (so it flips without waiting for the server job). Re-evaluate every 5 s.
   - Also show: machine state (idle, validating, awaiting choice, dispensing, locked: low jug, error), firmware version, Wi-Fi and GSM signal if reported, pending queue depth on the Pi if reported, uptime since boot.
   - Show **Lockout active** chip when the machine is refusing bottles due to a low jug.
2. **Level gauges** (two): **Collection bin level (%)** with a visible "Estimated" tag, and **Water jug level (%)**.
   - Each shows a status chip: Bin → `OK` / `FULL`; Jug → `OK` / `LOW` / `EMPTY`. Use the status reported by the device; if absent derive from the reported thresholds.
   - Show "as of <time>" and grey out as "last known" when the machine is offline.
   - Tooltip details: bottle count and weight for the bin; jug weight.
3. **KPI cards**
   - Transactions: **today / this week / total** (see §9 for the definition).
   - **Accepted vs rejected** (counts and % rejected).
   - **Rejection reasons**: non-PET, liquid inside, other (counts).
   - **Total water dispensed (mL)** (also in litres).
4. **Open alerts** list (latest 5, with "View all"): type, time, SMS status, acknowledge button.
5. **Recent transactions** (last 10): time, result, reject reason, temperature, dispensed mL, status.
6. **Today's activity** mini bar chart by hour.

## 5. Transactions page (`/transactions`)

- Server-side paginated table (25/50/100). Columns: Time, Transaction ID, Result (accepted/rejected), Reject reason, Detection class, Confidence, Weight (g), Temperature, Credit (mL), Dispensed (mL), Validation latency (ms), Final status, Phase.
- Filters: date range (presets: Today, 7 days, 30 days, custom), result, reject reason, temperature, final status, phase. Filters are reflected in the URL query string.
- Row click opens a drawer with the full event timeline of that transaction (from `events`).
- **Export CSV** of the current filter.

## 6. Alerts page (`/alerts`)

- Alert log with: Time, Type (Jug low, Jug empty, Bin full, Device offline, Sensor error), Severity, Message, **SMS status** (Sent / Failed / Pending / N/A), SMS time, Status (Open / Acknowledged / Resolved), Resolved at and reason.
- "Device offline" alerts show **SMS: N/A**, because a powered-off or unreachable machine cannot send SMS. Show an info tooltip explaining this.
- Filters: type, status, SMS status, date range. Tabs: Open, All.
- **Acknowledge** action (admin), optional note. Acknowledging does not resolve; resolution is automatic (see `DATABASE_AND_API.md` §6).
- Counters on top: open alerts, SMS sent rate, failed SMS count.
- Export CSV.

## 7. Analytics page (`/analytics`)

Date range + phase filter apply to all widgets. Charts (Recharts) each with a "table view" toggle and an empty state:

1. Accepted vs rejected over time (stacked bar, daily or hourly).
2. Rejection reasons (bar or donut with counts and %).
3. **Room vs cold** selection counts (and share).
4. **Peak usage hours**: transactions per hour of day 0 to 23 (Asia/Manila), highlight the top 3 hours.
5. Water dispensed per day (mL) and cumulative.
6. Latency: validation latency p50/p95 over time, and a histogram.
7. Detection confidence distribution (histogram) split by accepted/rejected.

## 8. System Health page (`/health`): feeds the Response Time and Reliability metrics

- **Uptime %** for a selectable period (24 h, 7 d, 30 d, custom): `machine uptime` computed from heartbeats by `occurred_at` (includes backfilled heartbeats, so a Wi-Fi outage with a running machine does not count as machine downtime) and `dashboard connectivity` computed by `received_at`. Show both, with definitions in a tooltip.
- Outage list: start, end, duration (gaps greater than `offline_after_s`).
- **IoT communication latency**: `network_latency_ms` reported by the Pi in heartbeats (p50/p95/max) and **ingest delay** (`received_at - occurred_at`) to reveal store-and-forward backlog.
- Heartbeat timeline (dots per expected interval, gaps highlighted).
- Signal strength over time (Wi-Fi RSSI, GSM).
- Sensor error log (from alerts of type `sensor_error`, grouped by sensor).
- Ingest rejections (from `ingest_errors`) with reasons, to debug the device integration.
- SMS reliability: sent vs failed vs pending.

## 9. Metric definitions (must be written into the UI as tooltips and into the README)

- **Transaction** = one bottle submission attempt (one `txn_id`), accepted or rejected. "Completed transaction" = accepted and dispensed. The KPI card shows both numbers. *(Assumption to confirm with the group; recorded in `docs/ASSUMPTIONS.md`.)*
- **Today** = since 00:00 Asia/Manila. **This week** = since Monday 00:00 Asia/Manila. **Total** = all time for the selected phase filter.
- **Rejection rate** = rejected / (accepted + rejected).
- **Water dispensed** = sum of `dispensed_ml` for completed transactions (measured by the flow sensor).
- **Latency** = `validation_latency_ms` (time from bottle-inserted to accept/reject decision, measured on the machine).

## 10. Maintenance page (`/maintenance`)

- Timeline and counts of **bin-emptied** events and **jug-replaced** events (time, level before and after).
- Cards: last bin emptied, last jug replaced, average time between bin-emptied events, bottles collected per emptying cycle (from `bin_bottle_count` before emptying), transactions per jug.
- Read-only. The events come from the machine (load-cell jump detection); admins can add a manual note to an event.

## 11. Lab Testing page (`/lab-testing`): computes the thesis metrics

Used during laboratory and pilot testing. Needed because accuracy requires **ground truth** that the machine cannot know.

- **Label queue**: list of recent unlabelled transactions with a quick form: **expected outcome** (`accept`, `reject_non_pet`, `reject_liquid`, `reject_other`), **measured volume (mL)** typed from a graduated cylinder, and a note. Keyboard-friendly (labelling many trials quickly). Saved through the `label_transaction` RPC.
- **Computed metrics** (only labelled rows, filter by date range and phase), each showing the formula and `n`:
  - Validation (object classification) accuracy = correct decisions / labelled trials; confusion matrix (expected vs actual outcome); per-class precision and recall.
  - **Liquid contamination rejection rate** = liquid trials rejected / liquid trials.
  - **Non-PET rejection rate** = non-PET trials rejected / non-PET trials.
  - **False accept** and **false reject** rates.
  - **Metered dispensing precision**: mean absolute error (mL), mean % error, standard deviation, comparing `measured_ml` vs `credit_ml`, and also `dispensed_ml` (flow sensor) vs `measured_ml` (calibration check).
  - **Level accuracy and alert accuracy** are entered as manual trial logs: simple table `trial, expected alert, alert received (y/n), SMS received (y/n)`. Store in `alerts` joined to a note, or in a small `lab_alert_trials` table (see DB spec).
  - **Response time**: mean, p50, p95 of `validation_latency_ms`.
- **Export metrics summary** CSV and a printable summary view.

## 12. Export page (`/export`) and CSV rules

Datasets: `transactions`, `alerts`, `level_readings`, `heartbeats`, `maintenance_events`, `lab_metrics_summary`, `daily_summary`. Each with date range and phase filters.

- Generated **client-side** from query results. Fetch all pages in chunks of 1,000 with a progress indicator, and cancel support.
- UTF-8 **with BOM** so Excel reads it correctly. CRLF line endings. Quote and escape fields properly.
- **CSV injection guard**: prefix cells starting with `=`, `+`, `-`, `@` with `'`.
- Timestamps in two columns: ISO UTC and local Asia/Manila text. Filename: `bote-bayad_<dataset>_<from>_<to>_<yyyyMMdd-HHmm>.csv`.
- Record each export in `audit_log` through an RPC.

## 13. Devices page (`/devices`)

- Device registry: code, name, location, phase (lab/pilot, editable), firmware, last seen, active toggle.
- **Rotate device token**: calls an admin-only Edge Function, shows the new token **once** with a copy button and a warning, then stores only its SHA-256 hash.
- Show the ingest URL and a copy-paste `curl` test snippet.
- Settings section: `offline_after_s`, `heartbeat_s` (validated: offline_after_s ≥ 2 × heartbeat_s).

## 14. Cross-cutting behavior

- **Realtime**: subscribe to `devices`, `device_state`, `alerts`, `transactions`. On disconnect, show "Reconnecting…" and fall back to polling every 10 s. Invalidate relevant TanStack Query keys on change events.
- **Staleness**: if `last_seen_at` is older than `offline_after_s`, mark the data as stale everywhere it is shown.
- **Time skew and ordering**: sort by `occurred_at`. Never display a future `occurred_at` as "just now"; if more than 5 min ahead of server time, show a "clock skew" icon.
- **Data quality flags**: show a small warning on rows where the server clamped or fixed a value (e.g. level over 100 %).
- **Large data**: paginate server-side, never load full tables in the browser except during export.
- **Errors**: toast + inline retry; a global error boundary.
- **Audit**: acknowledging an alert, labelling a transaction, rotating a token, changing settings, and exporting are written to `audit_log`.
- **Privacy**: no personal data is collected. The dashboard shows only machine and transaction data.
- **Free-tier caveat to document in README**: free Supabase projects may pause after inactivity and have realtime and request limits; steady heartbeats from the machine keep the project active during the pilot.

## 15. Traceability: manuscript and prototype items → dashboard features

| Manuscript / prototype item | Dashboard feature |
|---|---|
| Bin level (%), jug level (%), low or full status | Overview gauges + status chips |
| Machine status: online/offline, last seen | Overview status card, global banner |
| Alert log: jug low/empty, bin full, offline, sensor errors, with time and whether SMS was sent | Alerts page, Overview open alerts |
| Transactions today / this week / total | Overview KPI cards |
| Bottles accepted vs rejected, with reasons (non-PET, liquid, other) | KPI cards, Analytics, Transactions |
| Total water dispensed (mL) | KPI card, Analytics |
| Bin-emptied and jug-replaced events | Maintenance page |
| Room-temperature vs cold selection counts | Analytics |
| Peak usage hours | Analytics |
| Latency and uptime (evaluation metrics) | System Health page |
| Admin login | Auth (section 2) |
| CSV export for thesis results | Export page and per-table export |
| Object classification performance, liquid rejection rate, non-PET rejection rate | Lab Testing page |
| Metered dispensing precision | Lab Testing page |
| Jug and bin level accuracy and alert accuracy, SMS alert accuracy | Lab Testing alert trials + Alerts SMS stats |
| Uptime and reliability | System Health page |
| Lab testing then 1 to 2 week pilot | `phase` field and filter everywhere |
| SMS works with or without Wi-Fi; result arrives later via Pi queue | `sms_result` event updates alert SMS status later; show "Pending" until then |
| Powered-off machine cannot send alerts | Server-side offline alert with SMS "N/A" |
| Bin fullness is estimated (bottle count + weight) | "Estimated" tag, bin count/weight in tooltip |
| Dashboard requires internet; store-and-forward queue on Pi | Backfill handling, ingest delay and queue depth metrics |
| No user identification | No personal data anywhere |
