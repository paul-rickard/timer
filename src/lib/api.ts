import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/providers/auth';

import { supabase } from './supabase';
import { addDays, toDateKey } from './time';
import type { Profile, Role, TaskType, TimeEntry, Timesheet } from './types';

// Note: admins can read everyone's rows, so "my" queries always filter by user_id.

const keys = {
  roles: ['roles'] as const,
  tasks: ['task_types'] as const,
  profile: (uid: string) => ['profile', uid] as const,
  day: (uid: string, date: string) => ['entries', uid, date] as const,
  running: (uid: string) => ['entries', uid, 'running'] as const,
  recent: (uid: string) => ['entries', uid, 'recent'] as const,
  timesheets: (uid: string) => ['timesheets', uid] as const,
  team: (from: string, to: string) => ['team', from, to] as const,
};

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

export function useMyTimesheets() {
  const uid = useUserId();
  return useQuery({
    queryKey: keys.timesheets(uid),
    queryFn: async () =>
      unwrap<Timesheet[]>(
        await supabase.from('timesheets').select('*').eq('user_id', uid).order('work_date', { ascending: false }).limit(400),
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

function useInvalidateMine() {
  const qc = useQueryClient();
  const uid = useUserId();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['entries', uid] }),
      qc.invalidateQueries({ queryKey: keys.timesheets(uid) }),
      qc.invalidateQueries({ queryKey: ['team'] }),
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
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(keys.running(uid), ctx?.prev ?? null),
    onSettled: invalidate,
  });
}

export function useStopTask() {
  const invalidate = useInvalidateMine();
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('stop_task')),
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
  started_at: string;
  ended_at: string | null;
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

export function useDeleteEntry() {
  const invalidate = useInvalidateMine();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('time_entries').delete().eq('id', id)),
    onSettled: invalidate,
  });
}

export function useSubmitDay() {
  const invalidate = useInvalidateMine();
  return useMutation({
    mutationFn: async (date: string) => unwrap<Timesheet>(await supabase.rpc('submit_timesheet', { p_work_date: date })),
    onSettled: invalidate,
  });
}

export function useEntry(id: string | undefined) {
  return useQuery({
    queryKey: ['entry', id],
    enabled: Boolean(id),
    queryFn: async () => unwrap<TimeEntry>(await supabase.from('time_entries').select('*').eq('id', id!).single()),
  });
}

// ---- Admin --------------------------------------------------------------

export type TeamData = { profiles: Profile[]; entries: TimeEntry[]; timesheets: Timesheet[] };

export function useTeam(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.team(from, to),
    enabled,
    queryFn: async (): Promise<TeamData> => {
      const [profiles, entries, timesheets] = await Promise.all([
        supabase.from('profiles').select('*').order('display_name'),
        supabase.from('time_entries').select('*').gte('work_date', from).lte('work_date', to).order('started_at'),
        supabase.from('timesheets').select('*').gte('work_date', from).lte('work_date', to),
      ]);
      return {
        profiles: unwrap<Profile[]>(profiles),
        entries: unwrap<TimeEntry[]>(entries),
        timesheets: unwrap<Timesheet[]>(timesheets),
      };
    },
  });
}
