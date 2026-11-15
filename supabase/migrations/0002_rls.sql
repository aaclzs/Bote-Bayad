
alter table public.profiles           enable row level security;
alter table public.app_settings       enable row level security;
alter table public.devices            enable row level security;
alter table public.device_credentials enable row level security;
alter table public.device_state       enable row level security;
alter table public.events             enable row level security;
alter table public.heartbeats         enable row level security;
alter table public.level_readings     enable row level security;
alter table public.transactions       enable row level security;
alter table public.alerts             enable row level security;
alter table public.maintenance_events enable row level security;
alter table public.lab_alert_trials   enable row level security;
alter table public.ingest_errors      enable row level security;
alter table public.audit_log          enable row level security;

drop policy if exists "admins can read profiles" on public.profiles;
create policy "admins can read profiles"
  on public.profiles for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read app settings" on public.app_settings;
create policy "admins can read app settings"
  on public.app_settings for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read devices" on public.devices;
create policy "admins can read devices"
  on public.devices for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read device state" on public.device_state;
create policy "admins can read device state"
  on public.device_state for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read events" on public.events;
create policy "admins can read events"
  on public.events for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read heartbeats" on public.heartbeats;
create policy "admins can read heartbeats"
  on public.heartbeats for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read level readings" on public.level_readings;
create policy "admins can read level readings"
  on public.level_readings for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read transactions" on public.transactions;
create policy "admins can read transactions"
  on public.transactions for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read alerts" on public.alerts;
create policy "admins can read alerts"
  on public.alerts for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read maintenance events" on public.maintenance_events;
create policy "admins can read maintenance events"
  on public.maintenance_events for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read lab alert trials" on public.lab_alert_trials;
create policy "admins can read lab alert trials"
  on public.lab_alert_trials for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can insert lab alert trials" on public.lab_alert_trials;
create policy "admins can insert lab alert trials"
  on public.lab_alert_trials for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins can read ingest errors" on public.ingest_errors;
create policy "admins can read ingest errors"
  on public.ingest_errors for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can read audit log" on public.audit_log;
create policy "admins can read audit log"
  on public.audit_log for select to authenticated
  using (public.is_admin());

drop policy if exists "admins can update app settings" on public.app_settings;
create policy "admins can update app settings"
  on public.app_settings for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins can update devices" on public.devices;
create policy "admins can update devices"
  on public.devices for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

 * Reject any change to a device row other than the four dashboard-editable
 * columns. service_role (no end-user JWT) is exempt so ingest can maintain
 * firmware_version / last_seen_at.
create or replace function public.devices_guard_admin_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.id <> old.id
     or new.device_code is distinct from old.device_code
     or new.firmware_version is distinct from old.firmware_version
     or new.last_seen_at is distinct from old.last_seen_at
     or new.created_at is distinct from old.created_at then
    raise exception 'Only name, location, phase and is_active can be changed from the dashboard'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists devices_guard_admin_update on public.devices;
create trigger devices_guard_admin_update
  before update on public.devices
  for each row execute function public.devices_guard_admin_update();

create or replace function public.app_settings_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists app_settings_touch_updated_at on public.app_settings;
create trigger app_settings_touch_updated_at
  before update on public.app_settings
  for each row execute function public.app_settings_touch_updated_at();

revoke all on table public.device_credentials from anon, authenticated;

revoke insert, update, delete on table
  public.events,
  public.heartbeats,
  public.level_readings,
  public.transactions,
  public.alerts,
  public.maintenance_events,
  public.device_state,
  public.lab_alert_trials,
  public.ingest_errors,
  public.audit_log,
  public.profiles
from anon, authenticated;

grant insert on table public.lab_alert_trials to authenticated;

create or replace function public.acknowledge_alert(p_alert uuid, p_note text default null)
returns public.alerts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alert public.alerts;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.alerts
     set acknowledged_by = auth.uid(),
         acknowledged_at = now(),
         ack_note = coalesce(nullif(btrim(p_note), ''), ack_note)
   where id = p_alert
  returning * into v_alert;

  if not found then
    raise exception 'alert not found' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, target, meta)
  values (auth.uid(), 'alert_ack', p_alert::text, jsonb_build_object('note', p_note));

  return v_alert;
end;
$$;

create or replace function public.label_transaction(
  p_txn uuid,
  p_expected text,
  p_measured_ml numeric default null,
  p_note text default null
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_txn public.transactions;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_expected is null
     or p_expected not in ('accept', 'reject_non_pet', 'reject_liquid', 'reject_other') then
    raise exception 'invalid expected outcome: %', p_expected using errcode = '22023';
  end if;

  if p_measured_ml is not null and p_measured_ml < 0 then
    raise exception 'measured volume cannot be negative' using errcode = '22023';
  end if;

  update public.transactions
     set expected_outcome = p_expected,
         measured_ml = p_measured_ml,
         lab_note = p_note,
         labelled_by = auth.uid(),
         labelled_at = now()
   where id = p_txn
  returning * into v_txn;

  if not found then
    raise exception 'transaction not found' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, target, meta)
  values (
    auth.uid(),
    'txn_label',
    p_txn::text,
    jsonb_build_object('expected_outcome', p_expected, 'measured_ml', p_measured_ml, 'note', p_note)
  );

  return v_txn;
end;
$$;

create or replace function public.add_maintenance_note(p_id bigint, p_note text)
returns public.maintenance_events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.maintenance_events;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.maintenance_events
     set note = p_note
   where id = p_id
  returning * into v_event;

  if not found then
    raise exception 'maintenance event not found' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, target, meta)
  values (auth.uid(), 'maintenance_note', p_id::text, jsonb_build_object('note', p_note));

  return v_event;
end;
$$;

create or replace function public.log_export(
  p_dataset text,
  p_from timestamptz,
  p_to timestamptz,
  p_rows int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.audit_log (actor, action, target, meta)
  values (
    auth.uid(),
    'export',
    p_dataset,
    jsonb_build_object('from', p_from, 'to', p_to, 'rows', p_rows)
  );
end;
$$;

revoke all on function public.acknowledge_alert(uuid, text) from public, anon;
revoke all on function public.label_transaction(uuid, text, numeric, text) from public, anon;
revoke all on function public.add_maintenance_note(bigint, text) from public, anon;
revoke all on function public.log_export(text, timestamptz, timestamptz, int) from public, anon;

grant execute on function public.acknowledge_alert(uuid, text) to authenticated;
grant execute on function public.label_transaction(uuid, text, numeric, text) to authenticated;
grant execute on function public.add_maintenance_note(bigint, text) to authenticated;
grant execute on function public.log_export(text, timestamptz, timestamptz, int) to authenticated;

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['devices', 'device_state', 'alerts', 'transactions'] loop
      if not exists (
        select 1
          from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;

