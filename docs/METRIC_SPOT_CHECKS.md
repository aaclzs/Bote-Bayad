# Metric spot checks

Every chart on Analytics and every metric on System Health has a SQL query here that returns the
same number the UI shows. The mock-mode query functions in `src/lib/mock/analyticsQueries.ts`,
`src/lib/mock/healthQueries.ts`, `src/lib/mock/transactionQueries.ts` and
`src/lib/mock/alertQueries.ts` implement the same rules, so the checks work in both modes.

Replace the placeholders before running a query:

| Placeholder | Value |
|---|---|
| `:device` | `select id from public.devices where device_code = 'BB-001';` |
| `:from` / `:to` | The selected range boundaries as `timestamptz` (UTC). "Today" starts at 00:00 Asia/Manila. |
| `:phase` | `null` for All, `'lab'` or `'pilot'`. |
| `:result` | `null`, `'accepted'` or `'rejected'`. |
| `:reason` | `null`, `'non_pet'`, `'liquid_inside'` or `'other'`. |
| `:temperature` | `null`, `'room'` or `'cold'`. |
| `:status` | `null` or a `transactions.final_status` value. |
| `:gap_s` | `select (value #>> '{}')::int from public.app_settings where key = 'offline_after_s';` |
| `:heartbeat_s` | `select (value #>> '{}')::int from public.app_settings where key = 'heartbeat_s';` |

## 1. Transactions page

The table row count must equal the UI footer for the same filter combination.

```sql
select count(*)::int
from public.transactions t
where t.device_id = :device
  and t.started_at >= :from
  and t.started_at <= :to
  and (:phase is null or t.phase = :phase)
  and (:result is null or t.validation_result = :result)
  and (:reason is null or t.reject_reason = :reason)
  and (:temperature is null or t.temperature = :temperature)
  and (:status is null or t.final_status = :status);
```

The paginated rows use the same predicates with:

```sql
order by t.started_at desc
limit :page_size offset (:page - 1) * :page_size;
```

The timeline drawer is:

```sql
select e.type, e.occurred_at, e.payload
from public.events e
where e.device_id = :device
  and e.txn_id = :txn_id
order by e.occurred_at, e.id;
```

## 2. Alerts page

Counters (the range applies to `occurred_at`; the table's type/status/SMS filters do not change
these summary cards):

```sql
select
  count(*) filter (where a.resolved_at is null)::int as open_alerts,
  count(*) filter (where a.acknowledged_at is not null and a.resolved_at is null)::int as acknowledged,
  count(*) filter (where a.resolved_at is not null)::int as resolved,
  count(*) filter (where a.sms_status = 'sent')::int as sms_sent,
  count(*) filter (where a.sms_status = 'failed')::int as sms_failed,
  count(*) filter (where a.sms_status = 'pending')::int as sms_pending,
  count(*) filter (where a.sms_status = 'not_applicable')::int as sms_na,
  round(
    100.0 * count(*) filter (where a.sms_status = 'sent')
    / nullif(count(*) filter (where a.sms_status in ('sent','failed')), 0),
    1
  ) as sms_sent_rate
from public.alerts a
where a.device_id = :device
  and a.occurred_at >= :from
  and a.occurred_at <= :to;
```

The Open tab excludes acknowledged and resolved rows:

```sql
select *
from public.alerts a
where a.device_id = :device
  and a.occurred_at >= :from
  and a.occurred_at <= :to
  and a.resolved_at is null
  and a.acknowledged_at is null
order by a.occurred_at desc;
```

Acknowledgment must produce one audit row:

```sql
select action, target, meta, at
from public.audit_log
where action = 'alert_ack'
order by at desc
limit 1;
```

## 3. Analytics

### 3.1 Accepted vs rejected over time (daily)

```sql
select day, accepted, rejected, tx_count
from public.daily_summary(:device, :from, :to, :phase)
order by day;
```

The daily chart’s total per day is `tx_count`.

### 3.2 Accepted vs rejected over time (hourly)

```sql
select
  date_trunc('hour', t.started_at at time zone 'Asia/Manila') at time zone 'Asia/Manila' as bucket_start,
  count(*) filter (where t.validation_result = 'accepted')::int as accepted,
  count(*) filter (where t.validation_result = 'rejected')::int as rejected,
  count(*)::int as total
from public.transactions t
where t.device_id = :device
  and t.started_at >= :from
  and t.started_at < :to
  and (:phase is null or t.phase = :phase)
group by 1
order by 1;
```

### 3.3 Rejection reasons

```sql
select reason, reason_count, share
from public.rejection_reasons(:device, :from, :to, :phase)
order by case reason
  when 'non_pet' then 1
  when 'liquid_inside' then 2
  else 3
end;
```

Shares are percentages of rejected transactions and add up to 100 when at least one rejection
exists.

### 3.4 Room vs cold

```sql
select room, cold
from public.temperature_counts(:device, :from, :to, :phase);
```

The UI share is `room / (room + cold)` and `cold / (room + cold)`.

### 3.5 Peak usage hours

```sql
select hour, tx_count
from public.hourly_distribution(:device, :from, :to, :phase)
order by hour;
```

The three largest `tx_count` values (hours with at least one transaction) are the highlighted bars.

### 3.6 Water dispensed and cumulative

```sql
select
  day,
  dispensed_ml,
  sum(dispensed_ml) over (order by day) as cumulative_ml
from public.daily_summary(:device, :from, :to, :phase)
order by day;
```

`dispensed_ml` comes from completed transactions only.

### 3.7 Validation latency

Overall:

```sql
select * from public.latency_overall(:device, :from, :to, :phase);
```

Series (the UI uses `day` for ranges longer than two days and `hour` otherwise):

```sql
select *
from public.latency_series(:device, :from, :to, :phase, 'day')
order by bucket_start;
```

Histogram (the UI bins are `<600`, `600–799`, `800–999`, `1000–1199`, `1200–1499`, `>=1500` ms):

```sql
with buckets as (
  select case
    when t.validation_latency_ms < 600 then '< 600 ms'
    when t.validation_latency_ms < 800 then '600–799 ms'
    when t.validation_latency_ms < 1000 then '800–999 ms'
    when t.validation_latency_ms < 1200 then '1,000–1,199 ms'
    when t.validation_latency_ms < 1500 then '1,200–1,499 ms'
    else '≥ 1,500 ms'
  end as bucket,
  t.validation_latency_ms
  from public.transactions t
  where t.device_id = :device
    and t.started_at >= :from
    and t.started_at < :to
    and (:phase is null or t.phase = :phase)
    and t.validation_latency_ms is not null
)
select bucket, count(*)::int as count
from buckets
group by bucket
order by min(validation_latency_ms);
```

### 3.8 Detection confidence

The UI bins are `0.0–0.1` through `0.9–1.0`; a confidence of exactly `1.0` falls into the last
bin.

```sql
select
  width_bucket(t.detection_confidence, 0, 1, 10) as bin,
  count(*) filter (where t.validation_result = 'accepted')::int as accepted,
  count(*) filter (where t.validation_result = 'rejected')::int as rejected,
  count(*)::int as total
from public.transactions t
where t.device_id = :device
  and t.started_at >= :from
  and t.started_at < :to
  and (:phase is null or t.phase = :phase)
  and t.detection_confidence is not null
group by 1
order by 1;
```

`width_bucket(1.0, 0, 1, 10)` returns 11; the UI clamps that row into bin 10.

## 4. System Health

### 4.1 Uptime and outage counts

```sql
select *
from public.device_uptime(:device, :from, :to, :gap_s);
```

Machine uptime uses `occurred_at` and clamps the window start to the first heartbeat; connectivity
uses `received_at` and the full window. Both are `null` when the range has no heartbeat.

### 4.2 Outage list

```sql
select started_at, ended_at, duration_s
from public.outages(:device, :from, :to, :gap_s)
order by started_at;
```

### 4.3 Network latency

```sql
select
  round(avg(h.network_latency_ms)::numeric, 1) as avg_ms,
  round((percentile_cont(0.5) within group (order by h.network_latency_ms))::numeric, 1) as p50_ms,
  round((percentile_cont(0.95) within group (order by h.network_latency_ms))::numeric, 1) as p95_ms,
  max(h.network_latency_ms)::int as max_ms,
  count(*)::int as n
from public.heartbeats h
where h.device_id = :device
  and h.occurred_at >= :from
  and h.occurred_at <= :to
  and h.network_latency_ms is not null;
```

### 4.4 Ingest delay

```sql
select *
from public.ingest_delay_stats(:device, :from, :to);
```

The function returns seconds; the UI prints milliseconds below one second and seconds/minutes/hours
above it.

### 4.5 Signal strength

The UI buckets heartbeats so the chart stays readable; the averages must match.

```sql
select
  date_trunc('hour', h.occurred_at at time zone 'Asia/Manila') at time zone 'Asia/Manila' as bucket_start,
  round(avg(h.wifi_rssi_dbm)::numeric, 1) as wifi_avg,
  round(avg(h.gsm_rssi)::numeric, 1) as gsm_avg,
  count(*)::int as n
from public.heartbeats h
where h.device_id = :device
  and h.occurred_at >= :from
  and h.occurred_at <= :to
group by 1
order by 1;
```

### 4.6 Sensor errors

```sql
select
  coalesce(a.details->>'sensor', 'unknown') as sensor,
  count(*)::int as count,
  max(a.occurred_at) as latest_at,
  (array_agg(a.details->>'code' order by a.occurred_at desc))[1] as latest_code
from public.alerts a
where a.device_id = :device
  and a.type = 'sensor_error'
  and a.occurred_at >= :from
  and a.occurred_at <= :to
group by 1
order by latest_at desc;
```

### 4.7 Ingest rejections and repairs

```sql
select id, received_at, event_uid, error
from public.ingest_errors
where (device_id = :device or device_id is null)
  and received_at >= :from
  and received_at <= :to
order by received_at desc
limit 100;
```

### 4.8 SMS reliability

```sql
select
  count(*) filter (where a.sms_status = 'sent')::int as sent,
  count(*) filter (where a.sms_status = 'failed')::int as failed,
  count(*) filter (where a.sms_status = 'pending')::int as pending,
  count(*) filter (where a.sms_status = 'not_applicable')::int as not_applicable,
  round(
    100.0 * count(*) filter (where a.sms_status = 'sent')
    / nullif(count(*) filter (where a.sms_status in ('sent','failed')), 0),
    1
  ) as success_rate
from public.alerts a
where a.device_id = :device
  and a.occurred_at >= :from
  and a.occurred_at <= :to;
```

The Alerts page uses the same formula for its **SMS sent rate** card, so the two pages agree.

## 5. Maintenance summary

The maintenance cards are read-only derivations; these queries return the same inputs.

```sql
-- Last bin and jug events
select kind, max(occurred_at) as last_at
from public.maintenance_events
where device_id = :device
group by kind;

-- Average interval between bin-emptied events
select round(avg(gap_s)::numeric, 0) as average_interval_s
from (
  select extract(epoch from occurred_at - lag(occurred_at) over (order by occurred_at)) as gap_s
  from public.maintenance_events
  where device_id = :device and kind = 'bin_emptied'
) gaps
where gap_s is not null;

-- Bottles per emptying cycle
select round(avg(bottle_count_before)::numeric, 1) as average_bottles,
       count(bottle_count_before)::int as cycles_with_count
from public.maintenance_events
where device_id = :device
  and kind = 'bin_emptied'
  and bottle_count_before is not null;

-- Completed transactions per jug replacement
select
  (count(t.id) filter (where t.final_status = 'completed'))::numeric
    / nullif((select count(*) from public.maintenance_events where device_id = :device and kind = 'jug_replaced'), 0)
    as completed_per_jug
from public.transactions t
where t.device_id = :device;
```
