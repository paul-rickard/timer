import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Radius, readableOn, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock, formatDuration } from '@/lib/time';
import type { TaskType } from '@/lib/types';

import { Txt } from './ui';

type Props = {
  task: TaskType;
  running: boolean;
  /** Seconds logged today for this task (incl. the running entry). */
  todaySeconds: number;
  /** Seconds of the current running entry, when running. */
  runningSeconds: number;
  disabled?: boolean;
  onPress: () => void;
};

export function TaskTile({ task, running, todaySeconds, runningSeconds, disabled, onPress }: Props) {
  const t = useTheme();
  const pulse = useSharedValue(1);
  const press = useSharedValue(1);

  useEffect(() => {
    if (running) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.035, { duration: 700, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1);
    }
  }, [running, pulse]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value * press.value }] }));

  const fg = running ? readableOn(task.color) : t.text;

  return (
    <Animated.View style={[styles.wrap, animated]}>
      <Pressable
        testID={`task-${task.name}`}
        accessibilityRole="button"
        accessibilityLabel={running ? `Stop ${task.name}` : `Start ${task.name}`}
        accessibilityState={{ selected: running, disabled }}
        disabled={disabled}
        onPressIn={() => (press.value = withSpring(0.94, { damping: 15 }))}
        onPressOut={() => (press.value = withSpring(1, { damping: 12 }))}
        onPress={onPress}
        style={[
          styles.tile,
          running
            ? { backgroundColor: task.color, borderColor: task.color, shadowColor: task.color, shadowOpacity: 0.5 }
            : { backgroundColor: t.backgroundElement, borderColor: withAlpha(task.color, 0.35), shadowOpacity: 0 },
          disabled && { opacity: 0.5 },
        ]}>
        <View style={[styles.emojiBubble, { backgroundColor: running ? withAlpha('#FFFFFF', 0.25) : withAlpha(task.color, 0.18) }]}>
          <Txt style={styles.emoji}>{task.emoji}</Txt>
        </View>
        <Txt variant="bodyBold" color={fg} numberOfLines={1}>
          {task.name}
        </Txt>
        <Txt variant="small" color={running ? fg : t.textSecondary} style={styles.meta}>
          {running ? `● ${formatClock(runningSeconds)}` : todaySeconds > 0 ? formatDuration(todaySeconds) : 'Tap to start'}
        </Txt>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexBasis: '40%', flexGrow: 1 },
  tile: {
    borderRadius: Radius.lg,
    borderWidth: 2,
    padding: Spacing.three,
    gap: Spacing.one,
    minHeight: 112,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 0,
  },
  emojiBubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  emoji: { fontSize: 26, lineHeight: 32 },
  meta: { fontVariant: ['tabular-nums'] },
});
