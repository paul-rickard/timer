import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { light } from '@/lib/haptics';
import { entrySeconds, findOverlaps, formatDuration, formatTimeOfDay } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

import { Txt } from './ui';

export function Timeline({
  entries,
  tasks,
  now,
  locked,
  date,
}: {
  entries: TimeEntry[];
  tasks: Map<string, TaskType>;
  now: number;
  locked: boolean;
  date: string;
}) {
  const t = useTheme();
  const overlaps = findOverlaps(entries, now);

  return (
    <View style={styles.list}>
      <View style={styles.header}>
        <Txt variant="heading">Timeline</Txt>
        {!locked && (
          <Pressable
            testID="add-entry"
            accessibilityRole="button"
            accessibilityLabel="Add a time entry"
            onPress={() => {
              light();
              router.push({ pathname: '/entry/[id]', params: { id: 'new', date } });
            }}
            style={({ pressed }) => [styles.add, { backgroundColor: t.backgroundSelected, opacity: pressed ? 0.7 : 1 }]}>
            <Txt variant="small" color={t.primary}>
              ＋ Add time
            </Txt>
          </Pressable>
        )}
      </View>

      {entries.length === 0 && (
        <Txt variant="small" muted>
          Nothing logged yet.
        </Txt>
      )}

      {overlaps.size > 0 && !locked && (
        <Txt variant="small" color={t.warning}>
          ⚠️ Some entries overlap. Tap one to fix its times.
        </Txt>
      )}

      {entries.map((e, i) => {
        const task = tasks.get(e.task_type_id);
        const color = task?.color ?? t.textSecondary;
        const running = !e.ended_at;
        const overlap = overlaps.has(e.id);
        return (
          <Animated.View key={e.id} entering={FadeInDown.delay(i * 30)} layout={LinearTransition}>
            <Pressable
              testID={`entry-${i}`}
              disabled={locked || running}
              onPress={() => {
                light();
                router.push({ pathname: '/entry/[id]', params: { id: e.id } });
              }}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: t.backgroundElement,
                  borderColor: overlap ? t.warning : t.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}>
              <View style={[styles.bar, { backgroundColor: color }]} />
              <View style={[styles.bubble, { backgroundColor: withAlpha(color, 0.18) }]}>
                <Txt style={styles.emoji}>{task?.emoji ?? '❓'}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="bodyBold" numberOfLines={1}>
                  {task?.name ?? 'Unknown task'}
                </Txt>
                <Txt variant="small" muted numberOfLines={1}>
                  {formatTimeOfDay(e.started_at)} – {e.ended_at ? formatTimeOfDay(e.ended_at) : 'now'}
                  {e.note ? `  ·  ${e.note}` : ''}
                </Txt>
              </View>
              <Txt variant="bodyBold" style={styles.duration} color={running ? color : undefined}>
                {running ? '● ' : ''}
                {formatDuration(entrySeconds(e, now))}
              </Txt>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  add: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: Spacing.two + 2,
    paddingRight: Spacing.three,
    overflow: 'hidden',
  },
  bar: { width: 6, alignSelf: 'stretch' },
  bubble: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20, lineHeight: 26 },
  duration: { fontVariant: ['tabular-nums'] },
});
