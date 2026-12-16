-- Projects: shared #tags in entry notes.
-- * Typing #Name in a note links the entry to project "Name" (created on first use, case-insensitive).
-- * Links live in entry_projects, kept in step with notes by a trigger; reading a link needs
--   read access to its entry, so project totals follow the existing visibility rules.
-- * project_suggestions() ranks projects for the stop sheet using aggregates only (never notes).
-- * Task types flagged project_based get project chips when a timer stops.
-- * Admins can archive projects (hidden from suggestions) and merge duplicates.

-- ---- Which tasks are project work --------------------------------------------
alter table public.task_types add column project_based boolean not null default false;

update public.task_types set project_based = true
 where name ~* '(project|construction|deployment|capacity|liquid cooling|mop review|lifecycle planning|pre-sales|installation|commissioning)';

-- ---- Projects -----------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  -- Lower-case tag text without the '#', e.g. 'syd5-fitout'.
  slug text not null unique,
  -- Spelling from first use, e.g. 'SYD5-Fitout'.
  name text not null,
  archived boolean not null default false,
  -- Set when an admin merges this project into another; tags then resolve to that one.
  merged_into uuid references public.projects (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint projects_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$' and slug ~ '[a-z]'),
  constraint projects_name_matches_slug check (lower(name) = slug),
  constraint projects_not_merged_into_self check (merged_into is null or merged_into <> id)
);

alter table public.projects enable row level security;

create policy "projects: readable by signed-in users"
  on public.projects for select to authenticated using (true);

create policy "projects: admins can update"
  on public.projects for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

revoke all on public.projects from anon, authenticated;
grant select on public.projects to authenticated;
grant update (archived) on public.projects to authenticated;

-- ---- Entry <-> project links ----------------------------------------------------
create table public.entry_projects (
  entry_id uuid not null references public.time_entries (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  primary key (entry_id, project_id)
);

create index entry_projects_project_idx on public.entry_projects (project_id);

alter table public.entry_projects enable row level security;

-- Visible exactly when the entry is (the subquery runs under time_entries' own policies).
create policy "entry_projects: read with the entry"
  on public.entry_projects for select to authenticated
  using (exists (select 1 from public.time_entries e where e.id = entry_id));

revoke all on public.entry_projects from anon, authenticated;
grant select on public.entry_projects to authenticated;

-- ---- Tag parsing ------------------------------------------------------------------
-- Distinct tags in a note, as typed (first spelling wins). A tag is '#' then letters,
-- digits and dashes, not straight after a letter or digit (so 'C#' isn't one),
-- 2–40 characters once outer dashes are trimmed, with at least one letter ('#123' is a ticket).
create or replace function private.note_tags(p_note text)
returns setof text
language sql
immutable
set search_path = ''
as $$
  select distinct on (lower(tag)) tag
    from (
      select btrim(m[1], '-') as tag, ord
        from regexp_matches(coalesce(p_note, ''), '(?:^|[^A-Za-z0-9_&#])#([A-Za-z0-9-]+)', 'g') with ordinality as r (m, ord)
    ) t
   where length(tag) between 2 and 40 and tag ~ '[A-Za-z]'
   order by lower(tag), ord;
$$;

-- The project a tag belongs to (following merges), created on first use.
create or replace function private.project_for_tag(p_tag text, p_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_next uuid;
  i int := 0;
begin
  insert into public.projects (slug, name, created_by)
  values (lower(p_tag), p_tag, p_user)
  on conflict (slug) do nothing;
  select id, merged_into into v_id, v_next from public.projects where slug = lower(p_tag);
  while v_next is not null and i < 10 loop
    v_id := v_next;
    select merged_into into v_next from public.projects where id = v_id;
    i := i + 1;
  end loop;
  return v_id;
end $$;

-- Keep an entry's links in step with its note.
create or replace function private.sync_entry_projects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.note is not distinct from old.note then
    return null;
  end if;
  delete from public.entry_projects where entry_id = new.id;
  insert into public.entry_projects (entry_id, project_id)
  select distinct new.id, private.project_for_tag(tag, new.user_id)
    from private.note_tags(new.note) as tag
  on conflict do nothing;
  return null;
end $$;

revoke all on function private.note_tags(text) from public;
revoke all on function private.project_for_tag(text, uuid) from public;
revoke all on function private.sync_entry_projects() from public;

create trigger time_entries_sync_projects
  after insert or update of note on public.time_entries
  for each row execute function private.sync_entry_projects();

-- Tags already in notes.
insert into public.entry_projects (entry_id, project_id)
select distinct e.id, private.project_for_tag(tag, e.user_id)
  from public.time_entries e, private.note_tags(e.note) as tag
 where e.note like '%#%'
on conflict do nothing;

-- ---- Suggestions for the stop sheet -------------------------------------------------
-- One row per live project anyone has used. Aggregates only: no notes, no names of people.
--   my_score     Σ 0.5^(age in days / 14) over my tagged entries (last 180 days)
--   my_last_days days since I last used it (null if never)
--   role_*       other people, entries on my role's tasks, last 15 days
--   all_*        other people, any role, last 15 days
create or replace function public.project_suggestions()
returns table (
  id uuid,
  name text,
  my_score double precision,
  my_last_days int,
  role_people int,
  role_hours double precision,
  all_people int,
  all_hours double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select auth.uid() as uid, (select role_id from public.profiles where id = auth.uid()) as role_id
  ),
  tagged as (
    select ep.project_id,
           e.user_id,
           t.role_id,
           greatest(extract(epoch from now() - e.started_at) / 86400, 0) as age_days,
           extract(epoch from coalesce(e.ended_at, now()) - e.started_at) / 3600 as hours
      from public.entry_projects ep
      join public.time_entries e on e.id = ep.entry_id
      join public.task_types t on t.id = e.task_type_id
     where e.started_at > now() - interval '180 days'
  )
  select p.id,
         p.name,
         coalesce(sum(power(0.5, x.age_days / 14)) filter (where x.user_id = me.uid), 0)::double precision,
         floor(min(x.age_days) filter (where x.user_id = me.uid))::int,
         count(distinct x.user_id) filter (where x.user_id <> me.uid and x.age_days <= 15 and x.role_id = me.role_id)::int,
         coalesce(sum(x.hours) filter (where x.user_id <> me.uid and x.age_days <= 15 and x.role_id = me.role_id), 0)::double precision,
         count(distinct x.user_id) filter (where x.user_id <> me.uid and x.age_days <= 15)::int,
         coalesce(sum(x.hours) filter (where x.user_id <> me.uid and x.age_days <= 15), 0)::double precision
    from public.projects p
    cross join me
    join tagged x on x.project_id = p.id
   where not p.archived and p.merged_into is null and me.uid is not null
   group by p.id, p.name;
$$;

revoke all on function public.project_suggestions() from public, anon;
grant execute on function public.project_suggestions() to authenticated;

-- ---- Admin: merge a duplicate into another project ------------------------------------
create or replace function public.merge_projects(p_from uuid, p_into uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can merge projects' using errcode = '42501';
  end if;
  if p_from = p_into then
    raise exception 'Pick a different project to merge into';
  end if;
  if not exists (select 1 from public.projects where id = p_into and merged_into is null) then
    raise exception 'That project no longer exists';
  end if;
  insert into public.entry_projects (entry_id, project_id)
  select entry_id, p_into from public.entry_projects where project_id = p_from
  on conflict do nothing;
  delete from public.entry_projects where project_id = p_from;
  -- Anything merged into the old one now points at the new one.
  update public.projects set merged_into = p_into where merged_into = p_from;
  update public.projects set merged_into = p_into, archived = true where id = p_from;
end $$;

revoke all on function public.merge_projects(uuid, uuid) from public, anon;
grant execute on function public.merge_projects(uuid, uuid) to authenticated;
