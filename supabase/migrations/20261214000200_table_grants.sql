-- Newer Supabase projects don't auto-grant table privileges to the API roles.
-- Grant exactly what the app needs to signed-in users; RLS still decides which rows.
-- `anon` (not signed in) gets nothing.

revoke all on public.profiles, public.task_types, public.time_entries, public.timesheets from anon, authenticated;

grant select on public.task_types to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.time_entries to authenticated;
grant select on public.timesheets to authenticated;
