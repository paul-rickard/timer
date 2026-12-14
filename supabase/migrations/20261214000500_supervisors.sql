-- Supervisors: each user can name their supervisor by email.
-- A supervisor can read the profiles and time entries of everyone below them
-- (A reports to B, B reports to C: C sees A and B; B sees A). Read-only.
-- Matching is by email, so the supervisor needn't have signed up yet.
-- Only the person reporting sets the link, so nobody can claim reports for themselves.

alter table public.profiles
  add column supervisor_email text,
  add constraint profiles_supervisor_email_format
    check (supervisor_email is null or supervisor_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add constraint profiles_supervisor_email_lower
    check (supervisor_email = lower(btrim(supervisor_email))),
  add constraint profiles_supervisor_not_self
    check (supervisor_email is null or email is null or supervisor_email <> lower(email));

create index profiles_supervisor_email_idx on public.profiles (supervisor_email);
create index profiles_email_lower_idx on public.profiles (lower(email));

-- Everyone below the signed-in user in the hierarchy (excluding themselves).
-- Depth-limited so a loop (A -> B -> A) can't run forever.
create or replace function private.my_reports()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with recursive tree (id, email, depth) as (
    select p.id, lower(p.email), 1
      from public.profiles p
      join public.profiles me on me.id = auth.uid()
     where me.email is not null
       and p.supervisor_email = lower(me.email)
    union
    select p.id, lower(p.email), t.depth + 1
      from tree t
      join public.profiles p on p.supervisor_email = t.email
     where t.depth < 25 and t.email is not null
  )
  select distinct id from tree where id <> auth.uid();
$$;

revoke all on function private.my_reports() from public;
grant execute on function private.my_reports() to authenticated;

drop policy "profiles: read own or admin" on public.profiles;
create policy "profiles: read own, reports or admin"
  on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin() or id in (select private.my_reports()));

drop policy "time_entries: read own or admin" on public.time_entries;
create policy "time_entries: read own, reports or admin"
  on public.time_entries for select to authenticated
  using (user_id = auth.uid() or private.is_admin() or user_id in (select private.my_reports()));

-- Users may set their own name, role and supervisor (never is_admin or email).
revoke update on public.profiles from authenticated;
grant update (display_name, role_id, supervisor_email) on public.profiles to authenticated;
