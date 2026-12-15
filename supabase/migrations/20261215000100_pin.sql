-- PIN sign-in: people confirm their email once (magic link), then choose a 4–6 digit PIN.
-- The PIN is checked here, server-side, with a lockout, by the `pin-login` Edge Function,
-- which then issues a normal Supabase session. PINs are stored as bcrypt hashes, in a
-- private table nobody can read through the API.

create table private.pins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table private.pins enable row level security; -- no policies: API roles get nothing

-- '1111', '1234', '987654' and the like.
create or replace function private.pin_is_weak(p_pin text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_pin ~ '^(\d)\1+$'
      or position(p_pin in '01234567890') > 0
      or position(p_pin in '09876543210') > 0;
$$;

-- Signed-in users set (or change) their own PIN.
create or replace function public.set_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^\d{4,6}$' then
    raise exception 'Your PIN needs 4 to 6 digits' using errcode = '22023';
  end if;
  if private.pin_is_weak(p_pin) then
    raise exception 'That PIN is too easy to guess. Try one without repeats or runs like 1234.' using errcode = '22023';
  end if;
  insert into private.pins (user_id, pin_hash)
  values (auth.uid(), extensions.crypt(p_pin, extensions.gen_salt('bf', 10)))
  on conflict (user_id) do update
    set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null, updated_at = now();
end;
$$;

-- Does the signed-in user have a PIN yet?
create or replace function public.has_pin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.pins where user_id = auth.uid());
$$;

-- Check an email + PIN. Only the pin-login Edge Function (service role) may call this.
-- 5 wrong in a row: locked 15 minutes. 10 wrong: PIN removed, sign in by email to set a new one.
create or replace function public.check_pin(p_email text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_email text;
  v_pin private.pins%rowtype;
  -- Hash something even when there's no account, so timing doesn't reveal who has one.
  v_dummy constant text := '$2a$10$CwTycUXWue0Thq9StjUM0uJ8DPLKXt1FYlwYpQW2G3cAwjKoh2WZu';
begin
  select u.id, u.email into v_user_id, v_email
    from auth.users u
   where lower(u.email) = lower(btrim(coalesce(p_email, '')))
   limit 1;

  if v_user_id is not null then
    select * into v_pin from private.pins where user_id = v_user_id for update;
  end if;

  if v_user_id is null or v_pin.user_id is null or coalesce(p_pin, '') !~ '^\d{4,6}$' then
    perform extensions.crypt(coalesce(p_pin, ''), v_dummy);
    return jsonb_build_object('status', 'wrong');
  end if;

  if v_pin.locked_until > now() then
    return jsonb_build_object('status', 'locked',
      'retry_after_seconds', ceil(extract(epoch from v_pin.locked_until - now())));
  end if;

  if v_pin.pin_hash = extensions.crypt(p_pin, v_pin.pin_hash) then
    update private.pins
       set failed_attempts = 0, locked_until = null, last_used_at = now()
     where user_id = v_user_id;
    return jsonb_build_object('status', 'ok', 'email', v_email);
  end if;

  if v_pin.failed_attempts + 1 >= 10 then
    delete from private.pins where user_id = v_user_id;
    return jsonb_build_object('status', 'reset');
  end if;

  update private.pins
     set failed_attempts = failed_attempts + 1,
         locked_until = case when (failed_attempts + 1) % 5 = 0 then now() + interval '15 minutes' end
   where user_id = v_user_id
  returning * into v_pin;

  if v_pin.locked_until is not null then
    return jsonb_build_object('status', 'locked', 'retry_after_seconds', 900);
  end if;
  return jsonb_build_object('status', 'wrong', 'attempts_left', 5 - (v_pin.failed_attempts % 5));
end;
$$;

revoke all on function private.pin_is_weak(text) from public, anon, authenticated;
revoke all on function public.set_pin(text) from public, anon;
revoke all on function public.has_pin() from public, anon;
revoke all on function public.check_pin(text, text) from public, anon, authenticated;
grant execute on function public.set_pin(text) to authenticated;
grant execute on function public.has_pin() to authenticated;
grant execute on function public.check_pin(text, text) to service_role;
