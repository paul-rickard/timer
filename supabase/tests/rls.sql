-- RLS / RPC behaviour tests. Run with:  ./supabase/tests/run.sh
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'boss@example.com');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000c';

create or replace function pg_temp.expect_error(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FAIL (expected error): %', label;
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok: % -> %', label, sqlerrm;
end $$;

-- ---- Alice works ---------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select public.switch_task((select id from public.task_types where name = 'Meeting' limit 1), '2026-12-14');
select public.switch_task((select id from public.task_types where name = 'Ticket Management' limit 1), '2026-12-14');
do $$ begin
  assert (select count(*) from public.time_entries) = 2, 'alice has 2 entries';
  assert (select count(*) from public.time_entries where ended_at is null) = 1, 'one running';
end $$;

-- Heartbeat touches the running entry only
update public.time_entries set last_seen_at = now() - interval '2 hours';
select public.heartbeat();
do $$ begin
  assert (select last_seen_at > now() - interval '1 minute' from public.time_entries where ended_at is null), 'heartbeat refreshed running';
  assert (select count(*) from public.time_entries where last_seen_at < now() - interval '1 hour') = 1, 'finished entry untouched';
end $$;

-- stop_task(p_at): stop at a past time, clamped to start+1s and to now
update public.time_entries set started_at = now() - interval '3 hours' where ended_at is null;
select public.stop_task(now() - interval '1 hour');
do $$ begin
  assert (select count(*) from public.time_entries where ended_at is null) = 0, 'stopped';
  assert (select ended_at < now() - interval '59 minutes' from public.time_entries where started_at < now() - interval '2 hours'), 'stopped at requested time';
end $$;
select public.switch_task((select id from public.task_types where name = 'Meeting' limit 1), '2026-12-14');
update public.time_entries set note = 'tmp' where ended_at is null;
select public.stop_task(now() + interval '5 hours');
do $$ begin
  assert (select max(ended_at) <= now() + interval '2 seconds' from public.time_entries), 'future stop clamped to now';
end $$;
select public.switch_task((select id from public.task_types where name = 'Meeting' limit 1), '2026-12-14');
update public.time_entries set note = 'tmp' where ended_at is null;
select public.stop_task(now() - interval '10 days');
do $$ begin
  assert (select count(*) from public.time_entries where ended_at <= started_at) = 0, 'stop before start clamped';
end $$;
select public.stop_task();
delete from public.time_entries where note = 'tmp';

-- No submitting any more: past days stay editable
insert into public.time_entries (task_type_id, work_date, started_at, ended_at)
  values ((select id from public.task_types limit 1), '2026-12-01', '2026-12-01T09:00:00Z', '2026-12-01T10:00:00Z');
update public.time_entries set note = 'fixed later' where work_date = '2026-12-01';
do $$ begin
  assert (select note from public.time_entries where work_date = '2026-12-01') = 'fixed later', 'past day editable';
end $$;
delete from public.time_entries where work_date = '2026-12-01';
do $$ begin
  assert (select count(*) from public.time_entries) = 2, 'past day deletable';
end $$;
select pg_temp.expect_error($q$ update public.profiles set is_admin = true $q$, 'self-promote to admin');
select pg_temp.expect_error($q$ insert into public.timesheets (user_id, work_date) values (auth.uid(), '2026-12-15') $q$, 'direct timesheet insert');

-- Roles: users pick their own role; can't touch admin flag
do $$ begin
  assert (select count(*) from public.roles) = 12, '12 roles seeded';
  assert (select count(*) from public.task_types t join public.roles r on r.id = t.role_id where r.name = 'Compliance') = 23, 'compliance tasks';
end $$;
update public.profiles set role_id = (select id from public.roles where name = 'Compliance') where id = auth.uid();
do $$ begin
  assert (select r.name from public.profiles p join public.roles r on r.id = p.role_id where p.id = auth.uid()) = 'Compliance', 'role set';
end $$;
update public.profiles set role_id = (select id from public.roles where name = 'Ops Support') where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.expect_error($q$ insert into public.roles (name) values ('Hacker') $q$, 'insert role');

-- ---- Bob cannot see Alice -------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from public.time_entries) = 0, 'bob sees no entries';
  assert (select count(*) from public.profiles) = 1, 'bob sees only own profile';
  assert (select role_id from public.profiles) is null, 'alice could not change bob''s role';
end $$;
select public.heartbeat();
select public.stop_task();
update public.time_entries set note = 'bob was here';
delete from public.time_entries;
select pg_temp.expect_error($q$ insert into public.time_entries (user_id, task_type_id, work_date)
  values ('00000000-0000-0000-0000-00000000000a', (select id from public.task_types limit 1), '2026-12-15') $q$, 'insert as other user');

-- ---- Admin sees all --------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin
  assert (select count(*) from public.time_entries) = 2, 'admin sees entries';
  assert (select count(*) from public.time_entries where note = 'bob was here') = 0, 'bob could not edit alice';
  assert (select count(*) from public.time_entries where ended_at is not null) = 2, 'bob could not stop alice';
  assert (select count(*) from public.profiles) = 3, 'admin sees profiles';
end $$;
reset role;
\echo 'AUTHENTICATED TESTS PASSED'

-- ---- Anonymous callers can't use RPCs or helpers -------------------------
set role anon;
select pg_temp.expect_error($q$ select public.heartbeat() $q$, 'anon heartbeat');
select pg_temp.expect_error($q$ select public.stop_task() $q$, 'anon stop');
select pg_temp.expect_error($q$ select public.handle_new_user() $q$, 'anon trigger fn');
select pg_temp.expect_error($q$ select private.is_admin() $q$, 'anon helper');
reset role;
\echo 'ANON TESTS PASSED'
