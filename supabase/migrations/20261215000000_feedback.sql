-- Feedback: anyone signed in can send an idea or a bug report.
-- Senders see their own; admins see everything and can mark items done.

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('idea', 'bug')),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  context text check (char_length(context) <= 300),   -- platform / app version / screen
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);

create index feedback_user_id_idx on public.feedback (user_id);
create index feedback_created_at_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;

create policy "feedback: insert own"
  on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'new');

create policy "feedback: read own or admin"
  on public.feedback for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "feedback: admin updates"
  on public.feedback for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "feedback: admin deletes"
  on public.feedback for delete to authenticated
  using ((select private.is_admin()));

grant select, insert, delete on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;
