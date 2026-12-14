import { useState } from 'react';

import { useMyTimesheets, useSubmitDay } from '@/lib/api';
import { confirm, notify } from '@/lib/confirm';
import { success, warn } from '@/lib/haptics';
import { formatDayLabel, formatDuration, secondsByTask, submitStreak, totalSeconds } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

import { Celebration } from './celebration';
import { DayRing } from './day-ring';
import { SubmitBar } from './submit-bar';
import { Timeline } from './timeline';
import { Card } from './ui';

/** Shared model for a single day (used by Today and the history day view). */
export function useDayLock(date: string) {
  const timesheets = useMyTimesheets();
  const locked = Boolean(timesheets.data?.some((t) => t.work_date === date));
  const streak = submitStreak((timesheets.data ?? []).map((t) => t.work_date));
  return { locked, streak, timesheets };
}

export function DayBody({
  date,
  entries,
  tasks,
  now,
  locked,
}: {
  date: string;
  entries: TimeEntry[];
  tasks: Map<string, TaskType>;
  now: number;
  locked: boolean;
}) {
  return (
    <>
      <Card>
        <DayRing byTask={secondsByTask(entries, now)} tasks={tasks} total={totalSeconds(entries, now)} />
      </Card>
      <Timeline entries={entries} tasks={tasks} now={now} locked={locked} date={date} />
    </>
  );
}

export function DaySubmit({
  date,
  entries,
  now,
  locked,
  streak,
}: {
  date: string;
  entries: TimeEntry[];
  now: number;
  locked: boolean;
  streak: number;
}) {
  const submit = useSubmitDay();
  const [celebrate, setCelebrate] = useState<{ total: number } | null>(null);
  const total = totalSeconds(entries, now);
  const running = entries.some((e) => !e.ended_at);

  const onSubmit = async () => {
    const ok = await confirm(
      `Submit ${formatDayLabel(date).toLowerCase() === 'today' ? 'today' : formatDayLabel(date)}?`,
      `${formatDuration(total)} across ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}. You won’t be able to edit this day afterwards.`,
      'Submit',
    );
    if (!ok) return;
    try {
      await submit.mutateAsync(date);
      success();
      setCelebrate({ total });
    } catch (e) {
      warn();
      notify('Couldn’t submit', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <SubmitBar total={total} locked={locked} running={running} onSubmit={onSubmit} loading={submit.isPending} />
      <Celebration
        visible={celebrate != null}
        totalSeconds={celebrate?.total ?? 0}
        streak={streak}
        onClose={() => setCelebrate(null)}
      />
    </>
  );
}
