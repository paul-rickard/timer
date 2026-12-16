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

-- ---- Supervisors: dave -> erin -> frank (frank sees dave + erin; erin sees dave) ----
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'Dave@example.com'),
  ('00000000-0000-0000-0000-0000000000e1', 'erin@example.com'),
  ('00000000-0000-0000-0000-0000000000f1', 'frank@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
update public.profiles set supervisor_email = 'erin@example.com' where id = auth.uid();
select public.switch_task((select id from public.task_types where name = 'Meeting' limit 1), '2026-12-14');
select public.stop_task();
select pg_temp.expect_error($q$ update public.profiles set supervisor_email = 'dave@example.com' $q$, 'supervisor = self');
select pg_temp.expect_error($q$ update public.profiles set supervisor_email = 'Erin@Example.com' $q$, 'supervisor email must be lower-case');
select pg_temp.expect_error($q$ update public.profiles set supervisor_email = 'not-an-email' $q$, 'supervisor email format');
-- dave can't attach other people to anyone
update public.profiles set supervisor_email = 'dave@example.com' where id = '00000000-0000-0000-0000-0000000000f1';
do $$ begin
  assert (select count(*) from public.profiles) = 1, 'dave sees only himself';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
update public.profiles set supervisor_email = 'frank@example.com' where id = auth.uid();
select public.switch_task((select id from public.task_types where name = 'Meeting' limit 1), '2026-12-14');
select public.stop_task();
do $$ begin
  assert (select count(*) from public.profiles) = 2, 'erin sees herself + dave';
  assert (select count(*) from public.time_entries) = 2, 'erin sees dave''s entry + her own';
  assert (select count(*) from public.time_entries where user_id = '00000000-0000-0000-0000-0000000000d1') = 1, 'erin sees dave';
end $$;
-- supervisors can read but not change reports' time
update public.time_entries set note = 'boss edit' where user_id = '00000000-0000-0000-0000-0000000000d1';
delete from public.time_entries where user_id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set display_name = 'hacked' where id = '00000000-0000-0000-0000-0000000000d1';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
do $$ begin
  assert (select supervisor_email from public.profiles where id = auth.uid()) is null, 'dave could not set frank''s supervisor';
  assert (select count(*) from public.profiles) = 3, 'frank sees dave + erin + himself';
  assert (select count(*) from public.time_entries) = 2, 'frank sees both reports'' entries';
  assert (select count(*) from public.time_entries where note = 'boss edit') = 0, 'erin could not edit dave';
  assert (select count(*) from public.profiles where display_name = 'hacked') = 0, 'erin could not rename dave';
  assert (select count(*) from public.profiles where id in ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b')) = 0, 'frank sees nobody outside his tree';
end $$;

-- A loop (frank -> dave) must not hang; everyone in the loop sees the others
update public.profiles set supervisor_email = 'dave@example.com' where id = auth.uid();
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
do $$ begin
  assert (select count(*) from public.profiles) = 3, 'loop resolves';
end $$;

-- Alice/Bob still can't see the new people
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  assert (select count(*) from public.profiles) = 1, 'alice still sees only herself';
end $$;
-- ---- Feedback: send own, admins read all and triage ----------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.feedback (kind, message, context) values ('idea', 'Dark mode please', 'web');
select pg_temp.expect_error($q$ insert into public.feedback (user_id, kind, message) values ('00000000-0000-0000-0000-00000000000b', 'bug', 'spoof') $q$, 'feedback as someone else');
select pg_temp.expect_error($q$ insert into public.feedback (kind, message, status) values ('bug', 'x', 'done') $q$, 'feedback pre-closed');
select pg_temp.expect_error($q$ insert into public.feedback (kind, message) values ('rant', 'x') $q$, 'feedback bad kind');
select pg_temp.expect_error($q$ insert into public.feedback (kind, message) values ('bug', '   ') $q$, 'feedback blank');
update public.feedback set status = 'done';
delete from public.feedback;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into public.feedback (kind, message) values ('bug', 'Timer froze');
do $$ begin
  assert (select count(*) from public.feedback) = 1, 'bob sees only his own feedback';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  assert (select count(*) from public.feedback) = 1, 'alice sees only hers';
  assert (select status from public.feedback) = 'new', 'alice could not close her own';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin
  assert (select count(*) from public.feedback) = 2, 'admin sees all feedback';
end $$;
update public.feedback set status = 'done' where kind = 'bug';
select pg_temp.expect_error($q$ update public.feedback set message = 'edited' $q$, 'admin cannot rewrite feedback');
do $$ begin
  assert (select count(*) from public.feedback where status = 'done') = 1, 'admin closed the bug';
end $$;
delete from public.feedback where kind = 'bug';
do $$ begin
  assert (select count(*) from public.feedback) = 1, 'admin deleted the bug';
end $$;
-- ---- PIN: set own, weak/invalid refused, no way to read hashes ------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin assert not public.has_pin(), 'no pin yet'; end $$;
select pg_temp.expect_error($q$ select public.set_pin('123') $q$, 'pin too short');
select pg_temp.expect_error($q$ select public.set_pin('1234567') $q$, 'pin too long');
select pg_temp.expect_error($q$ select public.set_pin('12a4') $q$, 'pin not digits');
select pg_temp.expect_error($q$ select public.set_pin('1111') $q$, 'pin repeats');
select pg_temp.expect_error($q$ select public.set_pin('3456') $q$, 'pin ascending run');
select pg_temp.expect_error($q$ select public.set_pin('654321') $q$, 'pin descending run');
select public.set_pin('2580');
do $$ begin assert public.has_pin(), 'alice has a pin'; end $$;
select pg_temp.expect_error($q$ select * from private.pins $q$, 'read pin hashes');
select pg_temp.expect_error($q$ select public.check_pin('alice@example.com', '2580') $q$, 'users cannot call check_pin');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin assert not public.has_pin(), 'bob has no pin (alice''s is hers)'; end $$;
reset role;
\echo 'AUTHENTICATED TESTS PASSED'

-- ---- Anonymous callers can't use RPCs or helpers -------------------------
set role anon;
select pg_temp.expect_error($q$ select public.heartbeat() $q$, 'anon heartbeat');
select pg_temp.expect_error($q$ select public.stop_task() $q$, 'anon stop');
select pg_temp.expect_error($q$ select public.handle_new_user() $q$, 'anon trigger fn');
select pg_temp.expect_error($q$ select private.is_admin() $q$, 'anon helper');
select pg_temp.expect_error($q$ select private.my_reports() $q$, 'anon reports helper');
select pg_temp.expect_error($q$ select public.set_pin('2580') $q$, 'anon set_pin');
select pg_temp.expect_error($q$ select public.check_pin('alice@example.com', '2580') $q$, 'anon check_pin');
select pg_temp.expect_error($q$ insert into public.feedback (kind, message) values ('bug', 'anon') $q$, 'anon feedback');
select pg_temp.expect_error($q$ select * from public.feedback $q$, 'anon read feedback');
reset role;
\echo 'ANON TESTS PASSED'

-- ---- check_pin (as the Edge Function's service role) ----------------------
set role service_role;
do $$
declare r jsonb; i int;
begin
  r := public.check_pin('ALICE@example.com ', '2580');
  assert r->>'status' = 'ok' and r->>'email' = 'alice@example.com', 'right pin, any case: ' || r;
  r := public.check_pin('nobody@example.com', '2580');
  assert r->>'status' = 'wrong', 'unknown email looks like a wrong pin';
  r := public.check_pin('bob@example.com', '2580');
  assert r->>'status' = 'wrong', 'no pin set looks like a wrong pin';
  for i in 1..4 loop
    r := public.check_pin('alice@example.com', '9999');
    assert r->>'status' = 'wrong' and (r->>'attempts_left')::int = 5 - i, 'counting down: ' || r;
  end loop;
  r := public.check_pin('alice@example.com', '9999');
  assert r->>'status' = 'locked', '5th wrong locks: ' || r;
  r := public.check_pin('alice@example.com', '2580');
  assert r->>'status' = 'locked', 'even the right pin waits while locked';
end $$;
reset role;
update private.pins set locked_until = now() - interval '1 second';  -- 15 minutes pass
set role service_role;
do $$
declare r jsonb; i int;
begin
  r := public.check_pin('alice@example.com', '2580');
  assert r->>'status' = 'ok', 'unlocked after the wait';
  for i in 1..9 loop perform public.check_pin('alice@example.com', '9999'); end loop;
  -- 9th wrong locks again (attempts 5..9 after reset → locks at 5)
end $$;
reset role;
update private.pins set locked_until = null, failed_attempts = 9;
set role service_role;
do $$
declare r jsonb;
begin
  r := public.check_pin('alice@example.com', '9999');
  assert r->>'status' = 'reset', '10th wrong removes the pin: ' || r;
  r := public.check_pin('alice@example.com', '2580');
  assert r->>'status' = 'wrong', 'old pin no longer works';
end $$;
reset role;
do $$ begin assert (select count(*) from private.pins) = 0, 'pin removed'; end $$;
\echo 'PIN TESTS PASSED'

-- ---- Projects (#tags in notes) ---------------------------------------------------
do $$ begin
  assert (select array_agg(t order by lower(t)) from private.note_tags('Walk #SYD5-Fitout, #syd5-fitout C# #123 #a x#y #-Max-Roll- (#Lab)') as t) = array['Lab','Max-Roll','SYD5-Fitout']::text[], 'tag parsing';
  assert (select count(*) from private.note_tags(null)) = 0, 'null note';
  assert (select count(*) from public.task_types where project_based) > 0, 'some tasks are project work';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.time_entries (task_type_id, work_date, started_at, ended_at, note)
  values ((select id from public.task_types where name = 'Meeting' limit 1), current_date, now() - interval '2 hours', now() - interval '1 hour',
          'Walk #SYD5-Fitout then #syd5-fitout again, plus #Maximo-Rollout');
do $$ begin
  assert (select count(*) from public.projects) = 2, 'projects created on first use';
  assert (select name from public.projects where slug = 'syd5-fitout') = 'SYD5-Fitout', 'first spelling kept';
  assert (select count(*) from public.entry_projects) = 2, 'entry linked once per project';
end $$;
update public.time_entries set note = 'Now just #Other-Job' where note like 'Walk #SYD5%';
do $$ begin
  assert (select count(*) from public.entry_projects) = 1, 'links follow note edits';
  assert (select p.slug from public.entry_projects ep join public.projects p on p.id = ep.project_id) = 'other-job', 'relinked';
  assert (select my_score > 0.9 and my_last_days = 0 from public.project_suggestions() where name = 'Other-Job'), 'my score';
  assert (select coalesce(sum(my_score), 0) from public.project_suggestions() where name = 'SYD5-Fitout') = 0, 'untagged: no score';
end $$;
select pg_temp.expect_error($q$ insert into public.projects (slug, name) values ('x1', 'x1') $q$, 'users cannot create projects directly');
select pg_temp.expect_error($q$ insert into public.entry_projects select id, (select id from public.projects limit 1) from public.time_entries limit 1 $q$, 'users cannot link directly');
select pg_temp.expect_error($q$ select public.merge_projects((select id from public.projects where slug = 'other-job'), (select id from public.projects where slug = 'syd5-fitout')) $q$, 'users cannot merge');
update public.projects set archived = true;
do $$ begin assert (select count(*) from public.projects where archived) = 0, 'users cannot archive'; end $$;

-- Bob sees the project list and aggregate popularity, never Alice's entries or links
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from public.projects) = 3, 'bob sees projects';
  assert (select count(*) from public.entry_projects) = 0, 'bob cannot see alice''s links';
  assert (select all_people = 1 and all_hours between 0.99 and 1.01 and my_score = 0 from public.project_suggestions() where name = 'Other-Job'), 'popular with others';
end $$;
insert into public.time_entries (task_type_id, work_date, started_at, ended_at, note)
  values ((select id from public.task_types where name = 'Meeting' limit 1), current_date, now() - interval '3 hours', now() - interval '150 minutes', 'Kickoff #other-job');
do $$ begin
  assert (select count(*) from public.entry_projects) = 1, 'bob sees his own link';
  assert (select my_score > 0 and all_people = 1 from public.project_suggestions() where name = 'Other-Job'), 'bob uses it too';
end $$;

-- Admin merges a duplicate and archives
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin assert (select count(*) from public.entry_projects) = 2, 'admin sees all links'; end $$;
select public.merge_projects((select id from public.projects where slug = 'other-job'), (select id from public.projects where slug = 'syd5-fitout'));
do $$ begin
  assert (select count(*) from public.entry_projects ep join public.projects p on p.id = ep.project_id where p.slug = 'syd5-fitout') = 2, 'links moved';
  assert (select archived and merged_into is not null from public.projects where slug = 'other-job'), 'old one archived + merged';
  assert (select count(*) from public.project_suggestions() where name = 'Other-Job') = 0, 'merged hidden from suggestions';
end $$;
update public.projects set archived = true where slug = 'maximo-rollout';
do $$ begin assert (select archived from public.projects where slug = 'maximo-rollout'), 'admin archives'; end $$;
select pg_temp.expect_error($q$ update public.projects set name = 'Hacked' $q$, 'only archived is editable');

-- After the merge, the old tag lands on the new project
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
update public.time_entries set note = 'More #OTHER-JOB' where note = 'Kickoff #other-job';
do $$ begin
  assert (select p.slug from public.entry_projects ep join public.projects p on p.id = ep.project_id) = 'syd5-fitout', 'old tag follows merge';
end $$;
delete from public.time_entries where note like 'More #%';
do $$ begin assert (select count(*) from public.entry_projects) = 0, 'links go with the entry'; end $$;
reset role;

set role anon;
select pg_temp.expect_error($q$ select * from public.projects $q$, 'anon projects');
select pg_temp.expect_error($q$ select * from public.project_suggestions() $q$, 'anon suggestions');
select pg_temp.expect_error($q$ select private.note_tags('#x1') $q$, 'anon tag helper');
reset role;
\echo 'PROJECT TESTS PASSED'
