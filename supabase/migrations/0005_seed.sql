
insert into public.app_settings (key, value)
values
  ('offline_after_s', '90'::jsonb),
  ('heartbeat_s', '30'::jsonb)
on conflict (key) do nothing;

insert into public.devices (device_code, name, location, phase)
values ('BB-001', 'Bote-Bayad prototype', 'PUP Parañaque', 'lab')
on conflict (device_code) do nothing;

insert into public.device_state (device_id)
select d.id
  from public.devices d
 where d.device_code = 'BB-001'
on conflict (device_id) do nothing;

