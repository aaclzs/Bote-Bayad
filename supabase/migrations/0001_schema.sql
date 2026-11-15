
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'admin' check (role = 'admin'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.profiles p
     where p.id = auth.uid()
       and p.role = 'admin'
       and p.is_active
  );
$$;

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  device_code text not null unique,
  name text not null,
  location text,
  phase text not null default 'lab' check (phase in ('lab', 'pilot')),
  firmware_version text,
  last_seen_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.device_credentials (
  device_id uuid primary key references public.devices (id) on delete cascade,
  token_hash text not null,
  created_at timestamptz not null default now(),
  rotated_at timestamptz
);

create table if not exists public.device_state (
  device_id uuid primary key references public.devices (id) on delete cascade,
  machine_state text,
  lockout_active boolean not null default false,
  bin_level_pct numeric(5, 2) check (bin_level_pct between 0 and 100),
  jug_level_pct numeric(5, 2) check (jug_level_pct between 0 and 100),
  bin_status text not null default 'unknown' check (bin_status in ('ok', 'full', 'unknown')),
  jug_status text not null default 'unknown' check (jug_status in ('ok', 'low', 'empty', 'unknown')),
  bin_bottle_count int,
  bin_weight_g numeric(10, 1),
  jug_weight_g numeric(10, 1),
  wifi_rssi_dbm int,
  gsm_rssi int,
  queue_depth int,
  uptime_s bigint,
  reported_config jsonb,
  levels_updated_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices (id) on delete cascade,
  event_uid text not null,
  type text not null check (type in (
    'boot', 'heartbeat', 'level_reading', 'bottle_validation',
    'credit_cancelled', 'temperature_selected', 'dispense_completed', 'dispense_error',
    'alert', 'sms_result', 'maintenance', 'sensor_error'
  )),
  txn_id text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  payload jsonb not null,
  unique (device_id, event_uid)
);
create index if not exists events_device_occurred_idx
  on public.events (device_id, occurred_at desc);
create index if not exists events_device_txn_idx
  on public.events (device_id, txn_id) where txn_id is not null;

create table if not exists public.heartbeats (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices (id) on delete cascade,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  uptime_s bigint,
  wifi_rssi_dbm int,
  gsm_rssi int,
  queue_depth int,
  network_latency_ms int,
  unique (device_id, occurred_at)
);

create table if not exists public.level_readings (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices (id) on delete cascade,
  occurred_at timestamptz not null,
  bin_level_pct numeric(5, 2),
  jug_level_pct numeric(5, 2),
  bin_bottle_count int,
  bin_weight_g numeric(10, 1),
  jug_weight_g numeric(10, 1),
  was_clamped boolean not null default false,
  unique (device_id, occurred_at)
);
create index if not exists level_readings_device_occurred_idx
  on public.level_readings (device_id, occurred_at desc);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  txn_id text not null,
  phase text not null check (phase in ('lab', 'pilot')),
  started_at timestamptz not null,
  validation_result text check (validation_result in ('accepted', 'rejected')),
  reject_reason text check (reject_reason in ('non_pet', 'liquid_inside', 'other')),
  detection_class text,
  detection_confidence numeric(5, 4) check (detection_confidence between 0 and 1),
  weight_g numeric(8, 2),
  validation_latency_ms int check (validation_latency_ms >= 0),
  credit_ml int,
  temperature text check (temperature in ('room', 'cold')),
  dispensed_ml numeric(8, 1),
  dispense_duration_ms int,
  final_status text not null default 'in_progress' check (final_status in (
    'in_progress', 'rejected', 'completed', 'cancelled_user',
    'cancelled_timeout', 'cancelled_other', 'dispense_error'
  )),
  completed_at timestamptz,

  expected_outcome text check (expected_outcome in (
    'accept', 'reject_non_pet', 'reject_liquid', 'reject_other'
  )),
  measured_ml numeric(8, 1),
  lab_note text,
  labelled_by uuid references auth.users (id),
  labelled_at timestamptz,

  unique (device_id, txn_id)
);
create index if not exists transactions_device_started_idx
  on public.transactions (device_id, started_at desc);
create index if not exists transactions_device_status_idx
  on public.transactions (device_id, final_status);
create index if not exists transactions_device_validation_idx
  on public.transactions (device_id, validation_result, reject_reason);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  alert_uid text not null,
  type text not null check (type in (
    'jug_low', 'jug_empty', 'bin_full', 'device_offline', 'sensor_error'
  )),
  severity text not null check (severity in ('info', 'warning', 'critical')),
  message text,
  details jsonb,
  occurred_at timestamptz not null,
  sms_status text not null default 'pending' check (sms_status in (
    'pending', 'sent', 'failed', 'not_applicable'
  )),
  sms_sent_at timestamptz,
  acknowledged_by uuid references auth.users (id),
  acknowledged_at timestamptz,
  ack_note text,
  resolved_at timestamptz,
  resolved_by text check (resolved_by in (
    'maintenance_event', 'heartbeat', 'level_recovered', 'manual'
  )),
  unique (device_id, alert_uid)
);
create unique index if not exists alerts_one_open
  on public.alerts (device_id, type, coalesce(details ->> 'sensor', ''))
  where resolved_at is null;
create index if not exists alerts_device_occurred_idx
  on public.alerts (device_id, occurred_at desc);

create table if not exists public.maintenance_events (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices (id) on delete cascade,
  event_uid text not null,
  kind text not null check (kind in ('bin_emptied', 'jug_replaced')),
  occurred_at timestamptz not null,
  level_before_pct numeric(5, 2),
  level_after_pct numeric(5, 2),
  bottle_count_before int,
  note text,
  unique (device_id, event_uid)
);

create table if not exists public.lab_alert_trials (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  trial_at timestamptz not null default now(),
  expected_alert text not null check (expected_alert in (
    'jug_low', 'jug_empty', 'bin_full', 'device_offline', 'sensor_error'
  )),
  alert_received boolean not null,
  sms_received boolean,
  note text,
  created_by uuid references auth.users (id)
);

create table if not exists public.ingest_errors (
  id bigint generated always as identity primary key,
  device_id uuid references public.devices (id) on delete set null,
  received_at timestamptz not null default now(),
  event_uid text,
  error text not null,
  raw jsonb
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references auth.users (id),
  action text not null,
  target text,
  meta jsonb
);

comment on table public.events is 'Append-only raw device event log; idempotency key is (device_id, event_uid).';
comment on table public.device_credentials is 'Device token hashes. Service role only; revoked from anon and authenticated.';
comment on column public.transactions.measured_ml is 'Ground truth volume from a graduated cylinder, entered during lab testing.';
