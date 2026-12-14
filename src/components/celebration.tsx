import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import ConfettiCannon from 'react-native-confetti-cannon';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration } from '@/lib/time';

import { Button, Txt } from './ui';

export function Celebration({
  visible,
  totalSeconds,
  streak,
  onClose,
}: {
  visible: boolean;
  totalSeconds: number;
  streak: number;
  onClose: () => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Animated.View entering={ZoomIn.springify()} style={[styles.card, { backgroundColor: t.backgroundElement }]}>
          <Txt style={styles.big}>🎉</Txt>
          <Txt variant="title" style={styles.centerText}>
            Day submitted!
          </Txt>
          <Txt variant="body" muted style={styles.centerText}>
            {formatDuration(totalSeconds)} logged and locked in.
          </Txt>
          {streak > 1 && (
            <View style={[styles.streak, { backgroundColor: t.backgroundSelected }]}>
              <Txt variant="bodyBold">🔥 {streak}-day streak</Txt>
            </View>
          )}
          <Button label="Woohoo!" onPress={onClose} style={{ alignSelf: 'stretch' }} testID="close-celebration" />
        </Animated.View>
        {visible && (
          <ConfettiCannon count={160} origin={{ x: width / 2, y: -20 }} fadeOut autoStart explosionSpeed={400} fallSpeed={2600} />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,8,30,0.55)', alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  card: { width: '100%', maxWidth: 380, borderRadius: Radius.lg, padding: Spacing.four, gap: Spacing.three, alignItems: 'center' },
  big: { fontSize: 64, lineHeight: 76 },
  centerText: { textAlign: 'center' },
  streak: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
});
