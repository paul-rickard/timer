import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing, withAlpha } from '@/constants/theme';
import { sheetEnter } from '@/constants/motion';
import { useTheme } from '@/hooks/use-theme';
import type { TaskType } from '@/lib/types';

import { Button, Txt } from './ui';

/** Renders a task definition: lines ending in ":" are intros, the rest are bullets. */
export function Definition({ text, muted }: { text: string; muted?: boolean }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    return (
      <Txt variant="small" muted>
        No definition yet.
      </Txt>
    );
  }
  return (
    <View style={{ gap: 2 }}>
      {lines.map((line, i) =>
        line.endsWith(':') ? (
          <Txt key={i} variant="small" muted={muted}>
            {line}
          </Txt>
        ) : (
          <View key={i} style={styles.bullet}>
            <Txt variant="small" muted>
              •
            </Txt>
            <Txt variant="small" muted={muted} style={{ flex: 1 }}>
              {line}
            </Txt>
          </View>
        ),
      )}
    </View>
  );
}

/** Bottom sheet explaining what time belongs in each task. */
export function TaskInfoSheet({
  title,
  tasks,
  onClose,
}: {
  title: string;
  tasks: TaskType[] | null;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={tasks != null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        entering={sheetEnter()}
        style={[styles.sheet, { backgroundColor: t.backgroundElement, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={[styles.handle, { backgroundColor: t.border }]} />
        <Txt variant="heading">{title}</Txt>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: Spacing.three, paddingVertical: Spacing.two }}>
          {(tasks ?? []).map((task) => (
            <View key={task.id} style={styles.row} testID={`info-${task.name}`}>
              <View style={[styles.bubble, { backgroundColor: withAlpha(task.color, 0.18) }]}>
                <Txt style={styles.emoji}>{task.emoji}</Txt>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="bodyBold">{task.name}</Txt>
                <Definition text={task.description} />
              </View>
            </View>
          ))}
        </ScrollView>
        <Button label="Got it" kind="secondary" onPress={onClose} testID="close-info" />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,8,30,0.45)' },
  sheet: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '80%',
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.four,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  bubble: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20, lineHeight: 26 },
  bullet: { flexDirection: 'row', gap: Spacing.two, paddingLeft: Spacing.one },
});
