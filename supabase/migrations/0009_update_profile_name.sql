create or replace function public.update_profile_name(p_full_name text)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_before text;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_full_name is null or btrim(p_full_name) = '' or length(btrim(p_full_name)) > 140 then
    raise exception 'full name must be between 1 and 140 characters' using errcode = '22023';
  end if;

  select full_name into v_before from public.profiles where id = auth.uid();

  update public.profiles
     set full_name = btrim(p_full_name)
   where id = auth.uid()
  returning * into v_profile;

  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, target, meta)
  values (
    auth.uid(),
    'profile_update',
    auth.uid()::text,
    jsonb_build_object('before', v_before, 'after', v_profile.full_name)
  );

  return v_profile;
end;
$$;

revoke all on function public.update_profile_name(text) from public, anon;
grant execute on function public.update_profile_name(text) to authenticated;
