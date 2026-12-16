import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { secondsByTask, totalSeconds } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

import { DayRing } from './day-ring';
import { Timeline } from './timeline';
import { Button, Card } from './ui';

/** Ring + timeline for one day. */
export function DayBody({
  entries,
  tasks,
  now,
  onAdd,
  onEdit,
}: {
  entries: TimeEntry[];
  tasks: Map<string, TaskType>;
  now: number;
  onAdd: () => void;
  onEdit: (entry: TimeEntry) => void;
}) {
  return (
    <>
      <Card>
        <DayRing byTask={secondsByTask(entries, now)} tasks={tasks} total={totalSeconds(entries, now)} />
      </Card>
      <Timeline entries={entries} tasks={tasks} now={now} onAdd={onAdd} onEdit={onEdit} />
    </>
  );
}

/** Past days: a floating way back to today. */
export function BackToToday({ onToday }: { onToday: () => void }) {
  return (
    <View style={styles.outer} pointerEvents="box-none">
      <Button testID="back-to-today" label="Back to today" icon="⏩" onPress={onToday} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  button: {
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
