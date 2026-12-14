-- Timer app: initial schema
-- Tables: profiles, task_types, time_entries, timesheets
-- All access is governed by Row Level Security.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Create a profile automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, split_part(coalesce(new.email, ''), '@', 1))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper used by policies. SECURITY DEFINER avoids recursive RLS on profiles.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create policy "profiles: read own or admin"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Users may only change their display name (never is_admin).
revoke update on public.profiles from authenticated, anon;
grant update (display_name) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- task_types (managed in the Supabase dashboard)
-- ---------------------------------------------------------------------------
create table public.task_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '⏱️',
  color text not null default '#6C5CE7',
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.task_types enable row level security;

create policy "task_types: readable by signed-in users"
  on public.task_types for select to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- timesheets (a row = that user's day is submitted and locked)
-- ---------------------------------------------------------------------------
create table public.timesheets (
  user_id uuid not null references auth.users (id) on delete cascade,
  work_date date not null,
  submitted_at timestamptz not null default now(),
  total_seconds int not null default 0,
  primary key (user_id, work_date)
);

alter table public.timesheets enable row level security;

create policy "timesheets: read own or admin"
  on public.timesheets for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- No insert/update/delete policies: rows are written only by submit_timesheet().

-- ---------------------------------------------------------------------------
-- time_entries
-- ---------------------------------------------------------------------------
create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_type_id uuid not null references public.task_types (id),
  work_date date not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint time_entries_end_after_start check (ended_at is null or ended_at > started_at)
);

create index time_entries_user_date_idx on public.time_entries (user_id, work_date);
-- At most one running timer per user.
create unique index time_entries_one_running_idx
  on public.time_entries (user_id) where ended_at is null;

alter table public.time_entries enable row level security;

create or replace function public.is_day_locked(p_user uuid, p_date date)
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

create policy "time_entries: read own or admin"
  on public.time_entries for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "time_entries: insert own, unlocked day"
  on public.time_entries for insert to authenticated
  with check (user_id = auth.uid() and not public.is_day_locked(user_id, work_date));

create policy "time_entries: update own, unlocked day"
  on public.time_entries for update to authenticated
  using (user_id = auth.uid() and not public.is_day_locked(user_id, work_date))
  with check (user_id = auth.uid() and not public.is_day_locked(user_id, work_date));

create policy "time_entries: delete own, unlocked day"
  on public.time_entries for delete to authenticated
  using (user_id = auth.uid() and not public.is_day_locked(user_id, work_date));

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger time_entries_touch
  before update on public.time_entries
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Stop whatever is running and start p_task_type_id, atomically.
-- p_work_date is the user's local calendar date (the client knows the timezone).
create or replace function public.switch_task(p_task_type_id uuid, p_work_date date)
returns public.time_entries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_entry public.time_entries;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  update public.time_entries
     set ended_at = greatest(v_now, started_at + interval '1 second')
   where user_id = auth.uid() and ended_at is null;

  insert into public.time_entries (user_id, task_type_id, work_date, started_at)
  values (auth.uid(), p_task_type_id, p_work_date, v_now)
  returning * into v_entry;

  return v_entry;
end;
$$;

create or replace function public.stop_task()
returns public.time_entries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entry public.time_entries;
begin
  update public.time_entries
     set ended_at = greatest(now(), started_at + interval '1 second')
   where user_id = auth.uid() and ended_at is null
  returning * into v_entry;
  return v_entry;
end;
$$;

-- Lock a day. Fails if a timer for that day is still running or the day is empty.
create or replace function public.submit_timesheet(p_work_date date)
returns public.timesheets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_total int;
  v_row public.timesheets;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  if exists (
    select 1 from public.time_entries
     where user_id = v_uid and work_date = p_work_date and ended_at is null
  ) then
    raise exception 'Stop your running timer before submitting';
  end if;

  select coalesce(sum(extract(epoch from (ended_at - started_at)))::int, 0)
    into v_total
    from public.time_entries
   where user_id = v_uid and work_date = p_work_date;

  if v_total = 0 then
    raise exception 'Nothing to submit for this day';
  end if;

  insert into public.timesheets (user_id, work_date, total_seconds)
  values (v_uid, p_work_date, v_total)
  returning * into v_row;

  return v_row;
exception
  when unique_violation then
    raise exception 'This day has already been submitted';
end;
$$;

revoke execute on function public.submit_timesheet(date) from anon;
revoke execute on function public.switch_task(uuid, date) from anon;
revoke execute on function public.stop_task() from anon;

-- ---------------------------------------------------------------------------
-- Seed task types (edit freely in the dashboard)
-- ---------------------------------------------------------------------------
insert into public.task_types (name, emoji, color, sort_order) values
  ('Deep work',    '🧠', '#6C5CE7', 10),
  ('Meetings',     '💬', '#FF7675', 20),
  ('Client work',  '🤝', '#00B894', 30),
  ('Admin',        '📋', '#FDCB6E', 40),
  ('Email',        '📨', '#74B9FF', 50),
  ('Learning',     '📚', '#E17055', 60),
  ('Travel',       '🚗', '#A29BFE', 70),
  ('Break',        '☕', '#55EFC4', 80);
