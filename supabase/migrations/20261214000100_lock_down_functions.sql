-- Security advisor fixes:
-- * Move RLS helper functions into a `private` schema that PostgREST does not expose,
--   so they can't be called via /rest/v1/rpc (is_day_locked leaked other users' submit status).
-- * Functions are executable by PUBLIC by default: revoke that, then grant only what's needed.

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function private.is_day_locked(p_user uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.timesheets t where t.user_id = p_user and t.work_date = p_date
  );
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.is_day_locked(uuid, date) from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_day_locked(uuid, date) to authenticated;

-- Re-point policies at the private helpers.
drop policy "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin"
  on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin());

drop policy "timesheets: read own or admin" on public.timesheets;
create policy "timesheets: read own or admin"
  on public.timesheets for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

drop policy "time_entries: read own or admin" on public.time_entries;
create policy "time_entries: read own or admin"
  on public.time_entries for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

drop policy "time_entries: insert own, unlocked day" on public.time_entries;
create policy "time_entries: insert own, unlocked day"
  on public.time_entries for insert to authenticated
  with check (user_id = auth.uid() and not private.is_day_locked(user_id, work_date));

drop policy "time_entries: update own, unlocked day" on public.time_entries;
create policy "time_entries: update own, unlocked day"
  on public.time_entries for update to authenticated
  using (user_id = auth.uid() and not private.is_day_locked(user_id, work_date))
  with check (user_id = auth.uid() and not private.is_day_locked(user_id, work_date));

drop policy "time_entries: delete own, unlocked day" on public.time_entries;
create policy "time_entries: delete own, unlocked day"
  on public.time_entries for delete to authenticated
  using (user_id = auth.uid() and not private.is_day_locked(user_id, work_date));

drop function public.is_admin();
drop function public.is_day_locked(uuid, date);

-- Trigger function: never callable via the API.
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- App RPCs: signed-in users only.
revoke all on function public.switch_task(uuid, date) from public, anon;
revoke all on function public.stop_task() from public, anon;
revoke all on function public.submit_timesheet(date) from public, anon;
grant execute on function public.switch_task(uuid, date) to authenticated;
grant execute on function public.stop_task() to authenticated;
grant execute on function public.submit_timesheet(date) to authenticated;
