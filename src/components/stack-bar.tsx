import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import type { TaskType } from '@/lib/types';

/** Thin horizontal bar split by task colour. */
export function StackBar({ byTask, tasks, height = 10 }: { byTask: Map<string, number>; tasks: Map<string, TaskType>; height?: number }) {
  const t = useTheme();
  const total = [...byTask.values()].reduce((a, b) => a + b, 0);
  return (
    <View style={[styles.bar, { height, borderRadius: height / 2, backgroundColor: t.backgroundSelected }]}>
      {total > 0 &&
        [...byTask.entries()].map(([id, s]) => (
          <View key={id} style={{ flex: s / total, backgroundColor: tasks.get(id)?.color ?? t.textSecondary }} />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({ bar: { flexDirection: 'row', overflow: 'hidden', gap: 2 } });
