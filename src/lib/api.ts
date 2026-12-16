import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/providers/auth';

import { supabase } from './supabase';
import { addDays, toDateKey } from './time';
import type { Feedback, FeedbackKind, Profile, Project, ProjectStats, Role, TaskType, TimeEntry } from './types';

// Note: admins can read everyone's rows, so "my" queries always filter by user_id.

const keys = {
  roles: ['roles'] as const,
  tasks: ['task_types'] as const,
  profile: (uid: string) => ['profile', uid] as const,
  day: (uid: string, date: string) => ['entries', uid, date] as const,
  running: (uid: string) => ['entries', uid, 'running'] as const,
  recent: (uid: string) => ['entries', uid, 'recent'] as const,
  team: (from: string, to: string) => ['team', from, to] as const,
  myFeedback: (uid: string) => ['feedback', 'mine', uid] as const,
  inbox: ['feedback', 'inbox'] as const,
  hasPin: (uid: string) => ['pin', uid] as const,
  projects: ['projects'] as const,
};

/** Cache key of my running entry (the timer guardian reads it between renders). */
export const runningEntryKey = keys.running;

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export function useRoles() {
  return useQuery({
    queryKey: keys.roles,
    queryFn: async () => unwrap<Role[]>(await supabase.from('roles').select('*').eq('active', true).order('sort_order')),
    staleTime: 10 * 60_000,
  });
}

/** Active task types for the signed-in user's role. */
export function useTaskTypes() {
  const profile = useProfile();
  const roleId = profile.data?.role_id ?? null;
  const query = useQuery({
    queryKey: [...keys.tasks, 'role', roleId],
    enabled: Boolean(roleId),
    queryFn: async () =>
      unwrap<TaskType[]>(
        await supabase.from('task_types').select('*').eq('role_id', roleId!).eq('active', true).order('sort_order'),
      ),
    staleTime: 5 * 60_000,
  });
  // Without a role there is nothing to load: report "not loading" so screens don't spin forever.
  return { ...query, isLoading: profile.isLoading || (Boolean(roleId) && query.isLoading) };
}

/** All task types incl. inactive (for labelling old entries). */
export function useAllTaskTypes() {
  return useQuery({
    queryKey: [...keys.tasks, 'all'],
    queryFn: async () => unwrap<TaskType[]>(await supabase.from('task_types').select('*').order('sort_order')),
    staleTime: 5 * 60_000,
  });
}

export function useProfile() {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.profile(uid),
    queryFn: async () => unwrap<Profile>(await supabase.from('profiles').select('*').eq('id', uid).single()),
  });
}

export function useDayEntries(date: string) {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.day(uid, date),
    queryFn: async () =>
      unwrap<TimeEntry[]>(
        await supabase.from('time_entries').select('*').eq('user_id', uid).eq('work_date', date).order('started_at'),
      ),
  });
}

/** Fetch my own entries between two dates (inclusive), e.g. for a CSV download. */
export function useFetchMyEntries() {
  const uid = useUserId();
  const qc = useQueryClient();
  return (from: string, to: string) =>
    qc.fetchQuery({
      queryKey: ['mine', uid, from, to],
      staleTime: 0,
      queryFn: async () =>
        unwrap<TimeEntry[]>(
          await supabase
            .from('time_entries')
            .select('*')
            .eq('user_id', uid) // admins can read every row: keep this to mine
            .gte('work_date', from)
            .lte('work_date', to)
            .order('started_at'),
        ),
    });
}

export function useRunningEntry() {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.running(uid),
    queryFn: async () =>
      unwrap<TimeEntry | null>(
        await supabase.from('time_entries').select('*').eq('user_id', uid).is('ended_at', null).maybeSingle(),
      ),
  });
}

/** My entries for the last 60 days (history list). */
export function useRecentEntries() {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.recent(uid),
    queryFn: async () =>
      unwrap<TimeEntry[]>(
        await supabase
          .from('time_entries')
          .select('*')
          .eq('user_id', uid)
          .gte('work_date', addDays(toDateKey(), -60))
          .order('started_at', { ascending: false }),
      ),
  });
}

export function useSetRole() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (roleId: string) =>
      unwrap<Profile>(await supabase.from('profiles').update({ role_id: roleId }).eq('id', uid).select().single()),
    onSuccess: (profile) => qc.setQueryData(keys.profile(uid), profile),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  });
}

/** Set (or clear, with null) who I report to. */
export function useSetSupervisor() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (email: string | null) =>
      unwrap<Profile>(
        await supabase.from('profiles').update({ supervisor_email: email }).eq('id', uid).select().single(),
      ),
    onSuccess: (profile) => qc.setQueryData(keys.profile(uid), profile),
    onSettled: () => qc.invalidateQueries({ queryKey: ['team'] }),
  });
}

/** True if I can see anyone else (my reports, or everyone if I'm an admin). */
export function useHasReports() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['team', 'has-reports', uid],
    queryFn: async () => {
      const rows = unwrap<{ id: string }[]>(await supabase.from('profiles').select('id').neq('id', uid).limit(1));
      return rows.length > 0;
    },
    staleTime: 60_000,
  });
}

function useInvalidateMine() {
  const qc = useQueryClient();
  const uid = useUserId();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['entries', uid] }),
      qc.invalidateQueries({ queryKey: ['team'] }),
      // Notes carry #project tags.
      qc.invalidateQueries({ queryKey: keys.projects }),
    ]);
}

export function useSwitchTask() {
  const invalidate = useInvalidateMine();
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (taskTypeId: string) =>
      unwrap<TimeEntry>(await supabase.rpc('switch_task', { p_task_type_id: taskTypeId, p_work_date: toDateKey() })),
    // Optimistically show the new running timer so the tap feels instant.
    onMutate: async (taskTypeId) => {
      await qc.cancelQueries({ queryKey: keys.running(uid) });
      const prev = qc.getQueryData<TimeEntry | null>(keys.running(uid));
      qc.setQueryData<TimeEntry>(keys.running(uid), {
        id: 'optimistic',
        user_id: uid,
        task_type_id: taskTypeId,
        work_date: toDateKey(),
        started_at: new Date().toISOString(),
        ended_at: null,
        note: null,
        last_seen_at: new Date().toISOString(),
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(keys.running(uid), ctx?.prev ?? null),
    // Swap in the real row at once, so an immediate stop knows which entry it was.
    onSuccess: (entry) => qc.setQueryData(keys.running(uid), entry),
    onSettled: invalidate,
  });
}

/** Stop the running timer now, or at `at` (ISO) e.g. midnight or "when I actually stopped". */
export function useStopTask() {
  const invalidate = useInvalidateMine();
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (at?: string) => unwrap(await supabase.rpc('stop_task', at ? { p_at: at } : {})),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: keys.running(uid) });
      const prev = qc.getQueryData<TimeEntry | null>(keys.running(uid));
      qc.setQueryData(keys.running(uid), null);
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(keys.running(uid), ctx?.prev ?? null),
    onSettled: invalidate,
  });
}

export type EntryInput = {
  id?: string;
  task_type_id: string;
  work_date: string;
  /** Leave out on an update to keep the stored time (seconds and all). */
  started_at?: string;
  ended_at?: string | null;
  note: string | null;
};

export function useSaveEntry() {
  const invalidate = useInvalidateMine();
  return useMutation({
    mutationFn: async ({ id, ...input }: EntryInput) => {
      if (id) return unwrap(await supabase.from('time_entries').update(input).eq('id', id).select().single());
      return unwrap(await supabase.from('time_entries').insert(input).select().single());
    },
    onSettled: invalidate,
  });
}

/** Set (or clear) just the note on an entry, e.g. from the "what was it?" sheet after stopping. */
export function useSetNote() {
  const invalidate = useInvalidateMine();
  return useMutation({
    mutationFn: async ({ id, note }: { id: string; note: string | null }) =>
      unwrap(await supabase.from('time_entries').update({ note }).eq('id', id).select().single()),
    onSettled: invalidate,
  });
}

export function useDeleteEntry() {
  const invalidate = useInvalidateMine();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('time_entries').delete().eq('id', id)),
    onSettled: invalidate,
  });
}

/** Tell the server an open app is still watching the running timer. */
export function useHeartbeat() {
  const qc = useQueryClient();
  const uid = useUserId();
  return async () => {
    const { data, error } = await supabase.rpc('heartbeat');
    if (error) throw new Error(error.message);
    const entry = (data as TimeEntry | null) ?? null;
    // An empty result means nothing is running any more (stopped elsewhere).
    if (!entry?.id) qc.setQueryData(keys.running(uid), null);
    else qc.setQueryData(keys.running(uid), entry);
    return entry;
  };
}

export function useEntry(id: string | undefined) {
  return useQuery({
    queryKey: ['entry', id],
    enabled: Boolean(id),
    queryFn: async () => unwrap<TimeEntry>(await supabase.from('time_entries').select('*').eq('id', id!).single()),
  });
}

// ---- Admin --------------------------------------------------------------

export type TeamData = { profiles: Profile[]; entries: TimeEntry[] };

export function useTeam(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.team(from, to),
    enabled,
    queryFn: async (): Promise<TeamData> => {
      const [profiles, entries] = await Promise.all([
        supabase.from('profiles').select('*').order('display_name'),
        supabase.from('time_entries').select('*').gte('work_date', from).lte('work_date', to).order('started_at'),
      ]);
      return { profiles: unwrap<Profile[]>(profiles), entries: unwrap<TimeEntry[]>(entries) };
    },
  });
}

// ---- Feedback -----------------------------------------------------------

/** Send an idea or bug report. */
export function useSendFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { kind: FeedbackKind; message: string; context: string }) =>
      unwrap(await supabase.from('feedback').insert(input)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

/** Feedback I've sent, newest first. */
export function useMyFeedback() {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.myFeedback(uid),
    queryFn: async () =>
      unwrap<Feedback[]>(
        await supabase
          .from('feedback')
          .select('*')
          .eq('user_id', uid) // admins can read every row: keep this to mine
          .order('created_at', { ascending: false })
          .limit(20),
      ),
  });
}

/** Admins: everyone's feedback, newest first, with the sender. */
export function useFeedbackInbox(enabled: boolean) {
  return useQuery({
    queryKey: keys.inbox,
    enabled,
    queryFn: async () =>
      unwrap<Feedback[]>(
        await supabase
          .from('feedback')
          .select('*, profile:profiles(display_name, email)')
          .order('created_at', { ascending: false })
          .limit(500),
      ),
  });
}

/** Admins: mark feedback done (or reopen it). */
export function useSetFeedbackStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Feedback['status'] }) =>
      unwrap(await supabase.from('feedback').update({ status }).eq('id', id)),
    onMutate: ({ id, status }) => {
      qc.setQueryData<Feedback[]>(keys.inbox, (list) => list?.map((f) => (f.id === id ? { ...f, status } : f)));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

/** Admins: delete feedback (spam, duplicates). */
export function useDeleteFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('feedback').delete().eq('id', id)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

// ---- PIN ----------------------------------------------------------------

export function useHasPin() {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.hasPin(uid),
    queryFn: async () => unwrap<boolean>(await supabase.rpc('has_pin')),
    staleTime: 5 * 60_000,
  });
}

/** Set or change my PIN (checked again on the server). */
export function useSetPin() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (pin: string) => unwrap(await supabase.rpc('set_pin', { p_pin: pin })),
    onSuccess: () => qc.setQueryData(keys.hasPin(uid), true),
  });
}

// ---- Projects -----------------------------------------------------------

/** Every project (incl. archived and merged, so old tags still resolve to a name). */
export function useProjects() {
  return useQuery({
    queryKey: [...keys.projects, 'list'],
    queryFn: async () =>
      unwrap<Project[]>(
        await supabase.from('projects').select('id, slug, name, archived, merged_into, created_at').order('name'),
      ),
    staleTime: 60_000,
  });
}

/** Ranking inputs for the stop sheet and # autocomplete (aggregates only). */
export function useProjectSuggestions(enabled = true) {
  const uid = useUserId();
  return useQuery({
    queryKey: [...keys.projects, 'suggestions', uid],
    enabled,
    queryFn: async () => unwrap<ProjectStats[]>(await supabase.rpc('project_suggestions')),
    staleTime: 60_000,
  });
}

export type ProjectLink = {
  project_id: string;
  entry: Pick<TimeEntry, 'id' | 'user_id' | 'task_type_id' | 'work_date' | 'started_at' | 'ended_at'>;
};

/** Tagged entries between two dates that I can see (mine, my reports', or everyone's for admins). */
export function useProjectLinks(from: string, to: string) {
  const uid = useUserId();
  return useQuery({
    queryKey: [...keys.projects, 'links', uid, from, to],
    queryFn: async () =>
      unwrap<ProjectLink[]>(
        (await supabase
          .from('entry_projects')
          .select('project_id, entry:time_entries!inner(id, user_id, task_type_id, work_date, started_at, ended_at)')
          .gte('entry.work_date', from)
          .lte('entry.work_date', to)) as unknown as { data: ProjectLink[] | null; error: { message: string } | null },
      ),
  });
}

/** Admins: hide a project from suggestions (or bring it back). */
export function useSetProjectArchived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) =>
      unwrap(await supabase.from('projects').update({ archived }).eq('id', id).select('id').single()),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.projects }),
  });
}

/** Admins: fold a duplicate project into another; its tags then count towards that one. */
export function useMergeProjects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ from, into }: { from: string; into: string }) =>
      unwrap(await supabase.rpc('merge_projects', { p_from: from, p_into: into })),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.projects }),
  });
}
