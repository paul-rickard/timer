import { Stack, useLocalSearchParams } from 'expo-router';

import { DayBody, DaySubmit, useDayLock } from '@/components/day-panel';
import { ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { useNow } from '@/hooks/use-now';
import { useAllTaskTypes, useDayEntries } from '@/lib/api';
import { formatDayLabel, fromDateKey } from '@/lib/time';

export default function DayScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const tasks = useAllTaskTypes();
  const entries = useDayEntries(date);
  const { locked, streak } = useDayLock(date);
  const running = (entries.data ?? []).some((e) => !e.ended_at);
  const now = useNow(running);

  if (tasks.isLoading || entries.isLoading) return <Loading />;
  const taskMap = new Map((tasks.data ?? []).map((x) => [x.id, x]));
  const dayEntries = entries.data ?? [];

  return (
    <Screen footer={<DaySubmit date={date} entries={dayEntries} now={now} locked={locked} streak={streak} />}>
      <Stack.Screen options={{ title: formatDayLabel(date) }} />
      <Txt variant="title">
        {fromDateKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      </Txt>
      <ErrorNote error={entries.error} />
      <DayBody date={date} entries={dayEntries} tasks={taskMap} now={now} locked={locked} />
    </Screen>
  );
}
