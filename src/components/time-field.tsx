import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Txt } from './ui';

/** HH:MM time picker. iOS shows the compact inline picker; Android opens a dialog. */
export function TimeField({ value, onChange, testID }: { value: string; onChange: (v: string) => void; testID?: string }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [h, m] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(h || 0, m || 0, 0, 0);

  const handle = (d?: Date) => {
    if (!d) return;
    onChange(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  };

  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        testID={testID}
        value={date}
        mode="time"
        display="compact"
        onChange={(_, d) => handle(d)}
        style={{ alignSelf: 'flex-start' }}
      />
    );
  }

  return (
    <>
      <Pressable testID={testID} onPress={() => setOpen(true)} style={[styles.box, { backgroundColor: t.backgroundSelected }]}>
        <Txt variant="heading">{value}</Txt>
      </Pressable>
      {open && (
        <DateTimePicker
          value={date}
          mode="time"
          onChange={(_, d) => {
            setOpen(false);
            handle(d);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'flex-start', paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.sm },
});
