import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { light } from '@/lib/haptics';

import { Txt } from './ui';

/** Recently used notes as tappable chips. */
export function NoteChips({ notes, color, onPick }: { notes: string[]; color?: string; onPick: (note: string) => void }) {
  const t = useTheme();
  if (notes.length === 0) return null;
  const tint = color ?? t.primary;
  return (
    <View style={styles.wrap}>
      {notes.map((note, i) => (
        <Pressable
          key={note}
          testID={`note-chip-${i}`}
          accessibilityRole="button"
          accessibilityLabel={`Use note: ${note}`}
          onPress={() => {
            light();
            onPick(note);
          }}
          style={({ pressed }) => [
            styles.chip,
            { backgroundColor: withAlpha(tint, pressed ? 0.3 : 0.14), borderColor: withAlpha(tint, 0.45) },
          ]}>
          <Txt variant="small" numberOfLines={1}>
            🕘 {note}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { maxWidth: '100%', paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.pill, borderWidth: 1 },
});
