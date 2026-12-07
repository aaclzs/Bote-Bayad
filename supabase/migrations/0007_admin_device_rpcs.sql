create or replace function public.update_app_settings(
  p_offline_after_s int,
  p_heartbeat_s int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_offline int;
  v_old_heartbeat int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_offline_after_s is null or p_heartbeat_s is null
     or p_offline_after_s <= 0 or p_heartbeat_s <= 0 then
    raise exception 'settings must be positive integers' using errcode = '22023';
  end if;

  if p_offline_after_s < 2 * p_heartbeat_s then
    raise exception 'offline_after_s must be at least twice heartbeat_s' using errcode = '22023';
  end if;

  select coalesce(
    (select (value #>> '{}')::int from public.app_settings where key = 'offline_after_s'),
    90
  ) into v_old_offline;
  select coalesce(
    (select (value #>> '{}')::int from public.app_settings where key = 'heartbeat_s'),
    30
  ) into v_old_heartbeat;

  insert into public.app_settings (key, value)
  values ('offline_after_s', to_jsonb(p_offline_after_s)),
         ('heartbeat_s', to_jsonb(p_heartbeat_s))
  on conflict (key) do update set value = excluded.value;

  insert into public.audit_log (actor, action, target, meta)
  values (
    auth.uid(),
    'settings_update',
    'app_settings',
    jsonb_build_object(
      'before', jsonb_build_object('offline_after_s', v_old_offline, 'heartbeat_s', v_old_heartbeat),
      'after', jsonb_build_object('offline_after_s', p_offline_after_s, 'heartbeat_s', p_heartbeat_s)
    )
  );
end;
$$;

create or replace function public.update_device(
  p_device uuid,
  p_name text,
  p_location text,
  p_phase text,
  p_is_active boolean
)
returns public.devices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device public.devices;
  v_before jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_name is null or btrim(p_name) = '' then
    raise exception 'device name is required' using errcode = '22023';
  end if;

  if p_phase is null or p_phase not in ('lab', 'pilot') then
    raise exception 'invalid phase: %', p_phase using errcode = '22023';
  end if;

  select to_jsonb(d) into v_before from public.devices d where d.id = p_device;
  if v_before is null then
    raise exception 'device not found' using errcode = 'P0002';
  end if;

  update public.devices
     set name = btrim(p_name),
         location = nullif(btrim(coalesce(p_location, '')), ''),
         phase = p_phase,
         is_active = p_is_active
   where id = p_device
  returning * into v_device;

  insert into public.audit_log (actor, action, target, meta)
  values (
    auth.uid(),
    'device_update',
    p_device::text,
    jsonb_build_object(
      'before', jsonb_build_object(
        'name', v_before->>'name',
        'location', v_before->>'location',
        'phase', v_before->>'phase',
        'is_active', (v_before->>'is_active')::boolean
      ),
      'after', jsonb_build_object(
        'name', v_device.name,
        'location', v_device.location,
        'phase', v_device.phase,
        'is_active', v_device.is_active
      )
    )
  );

  return v_device;
end;
$$;

revoke all on function public.update_app_settings(int, int) from public, anon;
revoke all on function public.update_device(uuid, text, text, text, boolean) from public, anon;

grant execute on function public.update_app_settings(int, int) to authenticated;
grant execute on function public.update_device(uuid, text, text, text, boolean) to authenticated;
