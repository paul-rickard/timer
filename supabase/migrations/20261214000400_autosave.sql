-- No more "submit day": time saves itself and every day stays editable.
-- * Drop the day lock from time_entries policies, plus submit_timesheet and its helper.
--   The timesheets table is kept (read-only, unused by the app) so no existing rows are lost.
-- * Running timers send a heartbeat (last_seen_at). If the app was closed or signed out
--   while a timer ran, the app sees the gap and asks the user what really happened.
-- * stop_task can stop at a given time (used for midnight and "I stopped at 5:30").

drop policy "time_entries: insert own, unlocked day" on public.time_entries;
drop policy "time_entries: update own, unlocked day" on public.time_entries;
drop policy "time_entries: delete own, unlocked day" on public.time_entries;

create policy "time_entries: insert own"
  on public.time_entries for insert to authenticated
  with check (user_id = auth.uid());

create policy "time_entries: update own"
  on public.time_entries for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "time_entries: delete own"
  on public.time_entries for delete to authenticated
  using (user_id = auth.uid());

drop function public.submit_timesheet(date);
drop function private.is_day_locked(uuid, date);

-- Heartbeat -----------------------------------------------------------------
alter table public.time_entries
  add column last_seen_at timestamptz not null default now();

-- The running timer is still being watched by an open app.
create or replace function public.heartbeat()
returns public.time_entries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entry public.time_entries;
begin
  update public.time_entries
     set last_seen_at = now()
   where user_id = auth.uid() and ended_at is null
  returning * into v_entry;
  return v_entry;
end;
$$;

-- stop_task(p_at): stop the running timer at p_at (default now).
-- Clamped so it can't end in the future or before it started.
drop function public.stop_task();
create or replace function public.stop_task(p_at timestamptz default null)
returns public.time_entries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entry public.time_entries;
begin
  update public.time_entries
     set ended_at = greatest(least(coalesce(p_at, now()), now()), started_at + interval '1 second')
   where user_id = auth.uid() and ended_at is null
  returning * into v_entry;
  return v_entry;
end;
$$;

revoke all on function public.heartbeat() from public, anon;
revoke all on function public.stop_task(timestamptz) from public, anon;
grant execute on function public.heartbeat() to authenticated;
grant execute on function public.stop_task(timestamptz) to authenticated;
