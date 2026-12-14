import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fromDateKey } from '@/lib/time';

import { Txt } from './ui';

/** Spooky hero shown in place of the timer while editing a past day. */
export function PastDayHero({ date }: { date: string }) {
  const t = useTheme();
  const float = useSharedValue(0);
  useEffect(() => {
    float.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [float]);
  const ghost = useAnimatedStyle(() => ({
    transform: [{ translateY: -8 * float.value }, { rotate: `${-6 + 12 * float.value}deg` }],
  }));

  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      testID="past-day-hero"
      style={[styles.hero, { backgroundColor: t.backgroundSelected, borderColor: t.border }]}>
      <View style={styles.row}>
        <Animated.Text style={[styles.ghost, ghost]}>👻</Animated.Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="caption" color={t.primary}>
            🦇 Spooky! You’re in the past
          </Txt>
          <Txt variant="heading">
            {fromDateKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Txt>
          <Txt variant="small" muted>
            Tap a tile to add time, or tap an entry to fix it. Changes save as you go.
          </Txt>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: Radius.lg, padding: Spacing.three + 4, gap: Spacing.two, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  ghost: { fontSize: 46, lineHeight: 56 },
});
