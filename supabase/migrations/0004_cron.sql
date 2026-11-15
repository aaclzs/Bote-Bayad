
create extension if not exists pg_cron;

create or replace function public.mark_offline_devices()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offline_after int := 90;
  v_count int := 0;
begin
  select coalesce((s.value #>> '{}')::int, 90)
    into v_offline_after
    from public.app_settings s
   where s.key = 'offline_after_s';

  v_offline_after := coalesce(v_offline_after, 90);

  insert into public.alerts (
    device_id, alert_uid, type, severity, message, details, occurred_at, sms_status
  )
  select
    d.id,
    'srv-offline-' || extract(epoch from (d.last_seen_at + make_interval(secs => v_offline_after)))::bigint::text,
    'device_offline',
    'critical',
    'No heartbeat since ' || to_char(
      (d.last_seen_at + make_interval(secs => v_offline_after)) at time zone 'Asia/Manila',
      'Mon DD, YYYY HH12:MI AM'
    ) || ' (Asia/Manila).',
    jsonb_build_object(
      'last_seen_at', d.last_seen_at,
      'offline_after_s', v_offline_after
    ),
    d.last_seen_at + make_interval(secs => v_offline_after),
    'not_applicable'
  from public.devices d
  where d.is_active
    and d.last_seen_at is not null
    and d.last_seen_at < now() - make_interval(secs => v_offline_after)
    and not exists (
      select 1
        from public.alerts a
       where a.device_id = d.id
         and a.type = 'device_offline'
         and a.resolved_at is null
    )
  on conflict do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.mark_offline_devices() is
  'Scheduled once a minute: raise one device_offline alert per offline device.';

revoke all on function public.mark_offline_devices() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'mark-offline-devices') then
      perform cron.unschedule('mark-offline-devices');
    end if;
    perform cron.schedule(
      'mark-offline-devices',
      '* * * * *',
      'select public.mark_offline_devices();'
    );
  else
    raise notice 'pg_cron is not available; run mark_offline_devices() from an external scheduler instead.';
  end if;
end;
$$;

