import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Radius, readableOn, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock, formatTimeOfDay } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

import { Txt } from './ui';

const IDLE_LINES = [
  'Ready when you are ✨',
  'Pick a task and let’s go 🚀',
  'What are we working on? 🎯',
  'Tap a tile to start the clock ⏱️',
];

export function TimerHero({
  running,
  task,
  now,
  onStop,
  locked,
}: {
  running: TimeEntry | null;
  task: TaskType | undefined;
  now: number;
  onStop: () => void;
  locked: boolean;
}) {
  const t = useTheme();

  if (!running || !task) {
    const line = locked ? 'Today is submitted. Nice work! 🎉' : IDLE_LINES[new Date().getHours() % IDLE_LINES.length];
    return (
      <Animated.View
        key="idle"
        entering={FadeIn}
        layout={LinearTransition}
        style={[styles.hero, { backgroundColor: t.backgroundSelected }]}>
        <Txt variant="caption" muted>
          Not tracking
        </Txt>
        <Txt variant="clock" style={{ opacity: 0.35 }}>
          00:00:00
        </Txt>
        <Txt variant="body" muted>
          {line}
        </Txt>
      </Animated.View>
    );
  }

  const fg = readableOn(task.color);
  const seconds = Math.max(0, Math.floor((now - Date.parse(running.started_at)) / 1000));
  return (
    <Animated.View
      key={running.task_type_id}
      entering={FadeIn.duration(250)}
      layout={LinearTransition}
      style={[styles.hero, { backgroundColor: task.color }]}>
      <View style={styles.row}>
        <Txt style={styles.emoji}>{task.emoji}</Txt>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" color={withAlpha(fg, 0.8)}>
            Now tracking · since {formatTimeOfDay(running.started_at)}
          </Txt>
          <Txt variant="heading" color={fg} numberOfLines={1}>
            {task.name}
          </Txt>
        </View>
      </View>
      <View style={styles.clockRow}>
        <Txt variant="clock" color={fg} testID="running-clock" style={{ flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit>
          {formatClock(seconds)}
        </Txt>
        <Pressable
          testID="stop-button"
          accessibilityRole="button"
          accessibilityLabel="Stop timer"
          onPress={onStop}
          style={({ pressed }) => [styles.stop, { backgroundColor: withAlpha('#FFFFFF', pressed ? 0.45 : 0.3) }]}>
          <View style={[styles.stopSquare, { backgroundColor: fg }]} />
          <Txt variant="bodyBold" color={fg}>
            Stop
          </Txt>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: Radius.lg, padding: Spacing.three + 4, gap: Spacing.one, overflow: 'hidden' },
  clockRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  emoji: { fontSize: 34, lineHeight: 42 },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.pill,
  },
  stopSquare: { width: 14, height: 14, borderRadius: 3 },
});
