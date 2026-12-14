import { StyleSheet, View } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration } from '@/lib/time';

import { Button, Txt } from './ui';

export function SubmitBar({
  total,
  locked,
  running,
  onSubmit,
  loading,
  label = 'Submit day',
}: {
  total: number;
  locked: boolean;
  running: boolean;
  onSubmit: () => void;
  loading?: boolean;
  label?: string;
}) {
  const t = useTheme();
  return (
    <View style={[styles.outer, { paddingBottom: Spacing.three }]} pointerEvents="box-none">
      <View style={[styles.bar, { backgroundColor: t.backgroundElement, borderColor: t.border }]}>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" muted>
            {locked ? 'Submitted' : running ? 'Stop timer to submit' : 'Total'}
          </Txt>
          <Txt variant="heading">{formatDuration(total)}</Txt>
        </View>
        {locked ? (
          <View style={[styles.done, { backgroundColor: t.success }]}>
            <Txt variant="bodyBold" color="#fff">
              ✓ Locked
            </Txt>
          </View>
        ) : (
          <Button
            testID="submit-day"
            label={label}
            icon="🚀"
            onPress={onSubmit}
            disabled={running || total === 0}
            loading={loading}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: Spacing.three },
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
  done: { paddingVertical: Spacing.three, paddingHorizontal: Spacing.four, borderRadius: Radius.pill },
});
