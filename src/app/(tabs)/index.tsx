import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackToToday, DayBody } from '@/components/day-panel';
import { DayNav } from '@/components/day-nav';
import { EntrySheet, type EntryRequest } from '@/components/entry-sheet';
import { PastDayHero } from '@/components/past-day-hero';
import { TaskInfoSheet } from '@/components/task-info-sheet';
import { TaskTile } from '@/components/task-tile';
import { TimerHero } from '@/components/timer-hero';
import { ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { setTabBarSpooky, SpookyContext, useTheme } from '@/hooks/use-theme';
import {
  useAllTaskTypes,
  useDayEntries,
  useProfile,
  useRecentEntries,
  useRoles,
  useRunningEntry,
  useStopTask,
  useSwitchTask,
  useTaskTypes,
} from '@/lib/api';
import { notify } from '@/lib/confirm';
import { light, tap, warn } from '@/lib/haptics';
import { addDays, fromDateKey, loggedStreak, newEntryTimes, secondsByTask, toDateKey } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

/** Wall-clock time of a tap (event handlers only). */
const tapTime = () => Date.now();

const isDateKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Today by default; `/?date=YYYY-MM-DD` shows (and edits) a past day in spooky mode. */
export default function TodayRoute() {
  const params = useLocalSearchParams<{ date?: string }>();
  const now = useNow(true);
  const today = toDateKey(new Date(now));
  const date = isDateKey(params.date) && params.date < today ? params.date : today;
  const past = date !== today;

  useFocusEffect(
    useCallback(() => {
      setTabBarSpooky(past);
      return () => setTabBarSpooky(false);
    }, [past]),
  );

  const goTo = (key: string) => {
    light();
    router.setParams({ date: key >= today ? undefined : key });
  };

  return (
    <SpookyContext value={past}>
      <DayScreen date={date} today={today} now={now} past={past} goTo={goTo} />
    </SpookyContext>
  );
}

function DayScreen({
  date,
  today,
  now,
  past,
  goTo,
}: {
  date: string;
  today: string;
  now: number;
  past: boolean;
  goTo: (key: string) => void;
}) {
  const t = useTheme();
  const tasks = useTaskTypes();
  const allTasks = useAllTaskTypes();
  const running = useRunningEntry();
  const profile = useProfile();
  const roles = useRoles();
  const recent = useRecentEntries();
  const entries = useDayEntries(date);
  const [info, setInfo] = useState<{ title: string; tasks: TaskType[] } | null>(null);
  const [sheet, setSheet] = useState<EntryRequest | null>(null);

  const switchTask = useSwitchTask();
  const stopTask = useStopTask();
  // A start that hasn't reached the server yet: a quick stop must wait for it (and learn its entry id).
  const pendingStart = useRef<Promise<TimeEntry | null> | null>(null);

  if (tasks.isLoading || entries.isLoading || running.isLoading) return <Loading />;

  const taskMap = new Map((allTasks.data ?? tasks.data ?? []).map((x) => [x.id, x]));
  const runningEntry = running.data ?? null;
  const runningTask = runningEntry ? taskMap.get(runningEntry.task_type_id) : undefined;
  const dayEntries = entries.data ?? [];
  const byTask = secondsByTask(dayEntries, now);
  const runningSeconds = runningEntry ? Math.max(0, Math.floor((now - Date.parse(runningEntry.started_at)) / 1000)) : 0;
  const streak = loggedStreak([...new Set((recent.data ?? []).map((e) => e.work_date))], today);

  const onError = (e: unknown) => {
    warn();
    setSheet(null);
    notify('Hmm, that didn’t work', e instanceof Error ? e.message : String(e));
  };

  /** The running timer is about to stop (stop or switch): keep it or not, then the details. */
  const askAbout = (entry: TimeEntry | null, tapAt: number) => {
    if (!entry || entry.id === 'optimistic') return;
    // Exact elapsed time at the tap (the `now` tick can lag by up to a second).
    const seconds = Math.max(0, Math.floor((tapAt - Date.parse(entry.started_at)) / 1000));
    setSheet({ kind: 'stopped', entry, endedAt: new Date(tapAt).toISOString(), seconds });
  };

  const addTime = (taskId: string | null) =>
    setSheet({ kind: 'new', date, taskId, ...newEntryTimes(dayEntries, past, tapTime()) });

  /** Stop or switch, first letting any just-tapped start land so the order is right. */
  const act = async (next: () => void) => {
    const tapAt = tapTime();
    let entry = runningEntry;
    if (entry?.id === 'optimistic' && pendingStart.current) entry = await pendingStart.current;
    askAbout(entry, tapAt);
    next();
  };

  const start = (taskId: string) => {
    const p = switchTask.mutateAsync(taskId).catch((e: unknown) => {
      onError(e);
      return null;
    });
    pendingStart.current = p;
    void p.finally(() => {
      if (pendingStart.current === p) pendingStart.current = null;
    });
  };

  const onTile = (taskId: string) => {
    tap();
    if (past) return addTime(taskId);
    void act(() => {
      if (runningEntry?.task_type_id === taskId) stopTask.mutate(undefined, { onError });
      else start(taskId);
    });
  };

  const onStop = () => {
    tap();
    void act(() => stopTask.mutate(undefined, { onError }));
  };

  const name = profile.data?.display_name;
  const role = roles.data?.find((r) => r.id === profile.data?.role_id);
  const weekday = fromDateKey(date).toLocaleDateString(undefined, { weekday: 'long' });

  return (
    <Screen footer={past ? <BackToToday onToday={() => goTo(today)} /> : undefined}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" muted>
            {past
              ? '👻 Editing the past'
              : fromDateKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Txt>
          <Txt variant="title">
            {past ? `Spooky ${weekday} 🎃` : `${greeting(new Date(now).getHours())}${name ? `, ${name}` : ''} 👋`}
          </Txt>
        </View>
      </View>

      <View style={styles.navRow}>
        <DayNav date={date} today={today} onChange={(dir) => goTo(addDays(date, dir))} />
        {!past && streak > 0 && (
          <View style={[styles.streak, { backgroundColor: t.backgroundSelected }]}>
            <Txt variant="bodyBold">🔥 {streak}</Txt>
          </View>
        )}
      </View>

      {past ? (
        <PastDayHero date={date} />
      ) : (
        <TimerHero running={runningEntry} task={runningTask} now={now} onStop={onStop} />
      )}

      <ErrorNote error={tasks.error ?? entries.error ?? running.error} />

      <View style={styles.roleRow}>
        <Txt variant="small" muted numberOfLines={1} style={{ flexShrink: 1 }}>
          {roleEmoji(role?.name)} {role?.name ?? 'Your tasks'}
        </Txt>
        <Pressable
          testID="what-goes-where"
          accessibilityRole="button"
          onPress={() => {
            light();
            setInfo({ title: `What goes where? ${roleEmoji(role?.name)}`, tasks: tasks.data ?? [] });
          }}
          style={({ pressed }) => [styles.infoPill, { backgroundColor: t.backgroundSelected, opacity: pressed ? 0.7 : 1 }]}>
          <Txt variant="small" color={t.primary}>
            ⓘ What goes where?
          </Txt>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {(tasks.data ?? []).map((task) => (
          <TaskTile
            key={task.id}
            task={task}
            running={!past && runningEntry?.task_type_id === task.id}
            runningSeconds={runningSeconds}
            todaySeconds={byTask.get(task.id) ?? 0}
            onPress={() => onTile(task.id)}
            onLongPress={() => {
              light();
              setInfo({ title: 'About this task', tasks: [task] });
            }}
          />
        ))}
        {tasks.data?.length === 0 && <Txt muted>No tasks for your role yet. An admin can add them in Supabase.</Txt>}
      </View>
      {(tasks.data?.length ?? 0) > 0 && (
        <Txt variant="caption" muted style={{ textAlign: 'center', textTransform: 'none' }}>
          {past ? 'Tap a tile to add time to this day 🕸️' : 'Tip: press and hold a tile to see what belongs in it'}
        </Txt>
      )}

      <DayBody
        entries={dayEntries}
        tasks={taskMap}
        now={now}
        onAdd={() => {
          light();
          addTime(null);
        }}
        onEdit={(entry) => {
          light();
          setSheet({ kind: 'edit', entry });
        }}
      />
      <TaskInfoSheet title={info?.title ?? ''} tasks={info?.tasks ?? null} onClose={() => setInfo(null)} />
      <EntrySheet request={sheet} onClose={() => setSheet(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  streak: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 999 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  roleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  infoPill: { paddingVertical: 6, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
});
