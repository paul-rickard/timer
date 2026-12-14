import { StyleSheet, View } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration, secondsByTask, totalSeconds } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

import { DayRing } from './day-ring';
import { Timeline } from './timeline';
import { Button, Card, Txt } from './ui';

/** Ring + timeline for one day. */
export function DayBody({
  date,
  entries,
  tasks,
  now,
}: {
  date: string;
  entries: TimeEntry[];
  tasks: Map<string, TaskType>;
  now: number;
}) {
  return (
    <>
      <Card>
        <DayRing byTask={secondsByTask(entries, now)} tasks={tasks} total={totalSeconds(entries, now)} />
      </Card>
      <Timeline entries={entries} tasks={tasks} now={now} date={date} />
    </>
  );
}

/** Floating footer: the day's total, plus "saved" (today) or a way back to today (past days). */
export function DayFooter({ total, past, onToday }: { total: number; past: boolean; onToday: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.outer} pointerEvents="box-none">
      <View style={[styles.bar, { backgroundColor: t.backgroundElement, borderColor: t.border }]}>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" muted>
            {past ? 'Day total' : 'Today so far'}
          </Txt>
          <Txt variant="heading" testID="footer-total">
            {formatDuration(total)}
          </Txt>
        </View>
        {past ? (
          <Button testID="back-to-today" label="Back to today" icon="⏩" onPress={onToday} />
        ) : (
          <View style={[styles.saved, { backgroundColor: t.backgroundSelected }]} testID="autosaved">
            <Txt variant="small" muted>
              ☁️ Saved automatically
            </Txt>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  bar: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    paddingLeft: Spacing.four,
    borderRadius: Radius.pill,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  saved: { paddingVertical: Spacing.three, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
});
