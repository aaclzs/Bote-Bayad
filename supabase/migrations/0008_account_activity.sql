alter table public.profiles
  add column if not exists last_login_at timestamptz;

alter table public.profiles
  add column if not exists password_changed_at timestamptz;

create or replace function public.record_login()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.profiles
     set last_login_at = now()
   where id = auth.uid()
  returning last_login_at into v_at;

  return v_at;
end;
$$;

create or replace function public.record_password_change()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.profiles
     set password_changed_at = now()
   where id = auth.uid()
  returning password_changed_at into v_at;

  return v_at;
end;
$$;

revoke all on function public.record_login() from public, anon;
revoke all on function public.record_password_change() from public, anon;

grant execute on function public.record_login() to authenticated;
grant execute on function public.record_password_change() to authenticated;
