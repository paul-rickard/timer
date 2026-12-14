import { StyleSheet, View } from 'react-native';

import { DayBody, DaySubmit, useDayLock } from '@/components/day-panel';
import { TaskTile } from '@/components/task-tile';
import { TimerHero } from '@/components/timer-hero';
import { ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useDayEntries, useProfile, useRunningEntry, useStopTask, useSwitchTask, useTaskTypes } from '@/lib/api';
import { tap, warn } from '@/lib/haptics';
import { notify } from '@/lib/confirm';
import { formatDayLabel, secondsByTask, toDateKey } from '@/lib/time';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Today() {
  const t = useTheme();
  const tasks = useTaskTypes();
  const allTasks = useAllTaskTypes();
  const running = useRunningEntry();
  const profile = useProfile();

  const now = useNow(true);
  const today = toDateKey(new Date(now));
  const entries = useDayEntries(today);
  const { locked, streak } = useDayLock(today);

  const switchTask = useSwitchTask();
  const stopTask = useStopTask();

  if (tasks.isLoading || entries.isLoading || running.isLoading) return <Loading />;

  const taskMap = new Map((allTasks.data ?? tasks.data ?? []).map((x) => [x.id, x]));
  const runningEntry = running.data ?? null;
  const runningTask = runningEntry ? taskMap.get(runningEntry.task_type_id) : undefined;
  const dayEntries = entries.data ?? [];
  const byTask = secondsByTask(dayEntries, now);
  const runningSeconds = runningEntry ? Math.max(0, Math.floor((now - Date.parse(runningEntry.started_at)) / 1000)) : 0;

  const onError = (e: unknown) => {
    warn();
    notify('Hmm, that didn’t work', e instanceof Error ? e.message : String(e));
  };

  const onTile = (taskId: string) => {
    tap();
    if (runningEntry?.task_type_id === taskId) stopTask.mutate(undefined, { onError });
    else switchTask.mutate(taskId, { onError });
  };

  const onStop = () => {
    tap();
    stopTask.mutate(undefined, { onError });
  };

  const name = profile.data?.display_name;

  return (
    <Screen footer={<DaySubmit date={today} entries={dayEntries} now={now} locked={locked} streak={streak} />}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" muted>
            {formatDayLabel(today)} · {new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Txt>
          <Txt variant="title">
            {greeting(new Date(now).getHours())}
            {name ? `, ${name}` : ''} 👋
          </Txt>
        </View>
        {streak > 0 && (
          <View style={[styles.streak, { backgroundColor: t.backgroundSelected }]}>
            <Txt variant="bodyBold">🔥 {streak}</Txt>
          </View>
        )}
      </View>

      <TimerHero running={runningEntry} task={runningTask} now={now} onStop={onStop} locked={locked} />

      {runningEntry && runningEntry.work_date !== today && (
        <Txt variant="small" color={t.warning}>
          ⏰ This timer started on {formatDayLabel(runningEntry.work_date, today)}. Stop it, then fix the end time in History.
        </Txt>
      )}

      <ErrorNote error={tasks.error ?? entries.error ?? running.error} />

      <View style={styles.grid}>
        {(tasks.data ?? []).map((task) => (
          <TaskTile
            key={task.id}
            task={task}
            running={runningEntry?.task_type_id === task.id}
            runningSeconds={runningSeconds}
            todaySeconds={byTask.get(task.id) ?? 0}
            disabled={locked}
            onPress={() => onTile(task.id)}
          />
        ))}
        {tasks.data?.length === 0 && (
          <Txt muted>No task types yet. Add some to the task_types table in Supabase.</Txt>
        )}
      </View>

      <DayBody date={today} entries={dayEntries} tasks={taskMap} now={now} locked={locked} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  streak: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 999 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
});
