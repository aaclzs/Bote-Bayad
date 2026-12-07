# Verification runbook

The project has no hosted Supabase project or deployment credentials in this repository, so the
database and Edge Function checks below are run once a project exists. The mock-mode checks are
automated and run today with `npm test`.

## 1. Automated checks

```powershell
npm run typecheck   # tsc -b over the app, configs and tests
npm test            # 45 Vitest tests: CSV, date windows, status, ingest, analytics, maintenance, account sessions, avatar crop, password policy
npm run build       # production bundle
```

The tests cover:

- CSV escaping, BOM, CRLF and formula-injection guard.
- Asia/Manila day and Monday-week boundaries, date presets and custom inclusive ranges.
- Online/offline, incomplete-transaction, clock-skew and alert-status derivation.
- Ingest bad token, duplicates, per-event rejection, future clamp, level clamp, backfill last-seen
  and SMS-before-alert replay.
- Analytics KPIs, rejection shares, water, latency percentiles, hourly continuity and uptime gaps.
- Maintenance interval, bottles-per-cycle and transactions-per-jug summaries.
- Account last login, password-change time, avatar persistence and other-session sign-out.

## 2. RLS verification (Supabase SQL Editor)

Run each block in a transaction and roll back. A clean project should have one active admin in
`profiles` and one device `BB-001`.

### 2.1 Anonymous reads return nothing

```sql
begin;
set local role anon;
select count(*) as transactions from public.transactions; -- expect 0
select count(*) as alerts from public.alerts;             -- expect 0
select count(*) as heartbeats from public.heartbeats;     -- expect 0
rollback;
```

### 2.2 Anonymous and non-admin cannot read device credentials

```sql
begin;
set local role anon;
select * from public.device_credentials; -- expect permission denied
rollback;
```

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<non-admin-user-uuid>","role":"authenticated"}', true);
select count(*) as transactions from public.transactions; -- expect 0
select count(*) as profiles from public.profiles;         -- expect 0
rollback;
```

A signed-in user without an active `profiles` row, or with `is_active = false`, sees the same zero
rows. The UI shows the **Access denied** page before any page query runs.

### 2.3 Admin reads and writes

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<admin-user-uuid>","role":"authenticated"}', true);
select count(*) as transactions from public.transactions; -- expect > 0
select count(*) as devices from public.devices;           -- expect 1
select public.update_app_settings(90, 30);                -- expect success
rollback;
```

`device_credentials` remains unreadable even to an admin: only the service role can read it, and the
rotation function writes it.

### 2.4 Write denial

```sql
begin;
set local role anon;
insert into public.transactions (device_id, txn_id, phase, started_at)
values ('<device-uuid>', 'RLS-TEST', 'lab', now()); -- expect permission denied
rollback;
```

Direct inserts/updates on device-written tables are revoked from `anon` and `authenticated` in
`0002_rls.sql`; admin writes go through the audited RPCs in `0002` and `0007`.

## 3. Ingest verification

Deploy the function with `--no-verify-jwt` because the device token is not a Supabase JWT:

```powershell
supabase functions deploy ingest --no-verify-jwt
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

Replace `$URL` and `$TOKEN` below.

### 3.1 Bad token → 401

```powershell
curl -i -X POST "$URL/functions/v1/ingest" `
  -H "Authorization: Bearer bb_dev_invalid" `
  -H "Content-Type: application/json" `
  -d '{"device_code":"BB-001","events":[{"event_uid":"rls-1","type":"heartbeat","occurred_at":"2026-11-29T12:00:00Z","data":{}}]}'
# expect HTTP 401 and no stored event
```

### 3.2 Valid heartbeat and duplicate replay

```powershell
$body = '{"device_code":"BB-001","events":[{"event_uid":"verify-1","type":"heartbeat","occurred_at":"2026-11-29T12:00:00Z","data":{"uptime_s":100,"machine_state":"idle","lockout_active":false}}]}'
curl -X POST "$URL/functions/v1/ingest" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d $body
curl -X POST "$URL/functions/v1/ingest" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d $body
```

The first response lists `verify-1` in `accepted`; the second lists it in `duplicates`, and
`events` has one row for the device and uid.

### 3.3 Malformed event inside a valid batch

```powershell
curl -X POST "$URL/functions/v1/ingest" `
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" `
  -d '{"device_code":"BB-001","events":[{"event_uid":"verify-2","type":"heartbeat","occurred_at":"2026-11-29T12:00:30Z","data":{}},{"event_uid":"verify-3","type":"bottle_validation","occurred_at":"2026-11-29T12:00:31Z","txn_id":"RLS-T1","data":{"result":"rejected"}}]}'
```

The response is `200`; `verify-2` is accepted, `verify-3` is rejected with the missing
`reject_reason`, and `ingest_errors` has the raw event.

### 3.4 Backfill does not move last seen backwards

```powershell
curl -X POST "$URL/functions/v1/ingest" `
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" `
  -d '{"device_code":"BB-001","events":[{"event_uid":"verify-4","type":"heartbeat","occurred_at":"2026-11-20T12:00:00Z","data":{}}]}'
```

The event keeps its old `occurred_at`, but `devices.last_seen_at` moves to the request's receive
time and never backwards.

### 3.5 Level clamp and future timestamp

Send `bin_level_pct = 128.5`, `jug_level_pct = -4` and an `occurred_at` ten minutes ahead of the
server clock. The level row stores 100/0 with `was_clamped = true`; the event's `occurred_at` is
clamped to the received time and `ingest_errors` contains a warning.

## 4. Retained device token rotation backend

The Devices page was removed, so this function is no longer exposed in the dashboard. It remains in
the repository as unused backend code:

```powershell
supabase functions deploy rotate-device-token
```

The function verifies the caller's JWT, requires an active admin profile, writes the new SHA-256
hash to `device_credentials`, and inserts a `token_rotate` audit entry. It returns the plaintext
token once; it is never stored or logged.

## 5. Definition-of-done checklist

| Item | State |
|---|---|
| Traceability rows implemented and demonstrable with simulator data | Done in mock mode |
| RLS: anon/non-admin read and write denial | Runbook above; execute against the hosted project |
| Ingest: bad token, malformed events, duplicates, backfill | Automated in mock tests; runbook for deployed function |
| CSV escaping, time windows, status tests | `npm test` passes |
| SQL/documented checks for KPIs, uptime, maintenance | `docs/METRIC_SPOT_CHECKS.md` |
| README: project setup, first admin, env, deploy, simulator, account | Updated |
| No console.error noise, no unused env vars, no secrets committed | Checked |
| Deployment | Config files committed; not executed from this workstation |
