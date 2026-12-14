import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { light } from '@/lib/haptics';
import { formatDayLabel } from '@/lib/time';

import { Txt } from './ui';

/** ‹ Yesterday › — step through days. Can't go past today. */
export function DayNav({
  date,
  today,
  onChange,
}: {
  date: string;
  today: string;
  onChange: (direction: -1 | 1) => void;
}) {
  const t = useTheme();
  const atToday = date >= today;
  const arrow = (dir: -1 | 1, label: string, disabled: boolean, testID: string) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'Previous day' : 'Next day'}
      disabled={disabled}
      onPress={() => {
        light();
        onChange(dir);
      }}
      style={({ pressed }) => [
        styles.arrow,
        { backgroundColor: t.backgroundSelected, opacity: disabled ? 0.3 : pressed ? 0.7 : 1 },
      ]}>
      <Txt variant="heading" color={t.primary}>
        {label}
      </Txt>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {arrow(-1, '‹', false, 'prev-day')}
      <Txt variant="bodyBold" style={styles.label} testID="day-label">
        {formatDayLabel(date, today)}
      </Txt>
      {arrow(1, '›', atToday, 'next-day')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  arrow: { width: 40, height: 40, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  label: { minWidth: 110, textAlign: 'center' },
});
