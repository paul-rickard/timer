import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration } from '@/lib/time';
import type { TaskType } from '@/lib/types';

import { Txt } from './ui';

const SIZE = 140;
const STROKE = 18;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/**
 * Donut of time per task. The ring fills against an 8h "goal" so it visibly grows through the
 * day; past 8h it's simply full and split proportionally.
 */
export function DayRing({
  byTask,
  tasks,
  total,
  goalSeconds = 8 * 3600,
}: {
  byTask: Map<string, number>;
  tasks: Map<string, TaskType>;
  total: number;
  goalSeconds?: number;
}) {
  const t = useTheme();
  const scale = Math.max(total, goalSeconds);
  const gap = byTask.size > 1 ? 4 : 0;
  let offset = 0;

  const segments = [...byTask.entries()]
    .filter(([, s]) => s > 0)
    .map(([taskId, seconds]) => {
      const len = (seconds / scale) * C;
      const seg = { taskId, seconds, len: Math.max(0, len - gap), offset };
      offset += len;
      return seg;
    });

  return (
    <View style={styles.row}>
      <View style={{ width: SIZE, height: SIZE }}>
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={t.backgroundSelected} strokeWidth={STROKE} fill="none" />
          {segments.map((s) => (
            <Circle
              key={s.taskId}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={tasks.get(s.taskId)?.color ?? t.textSecondary}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${s.len} ${C}`}
              strokeDashoffset={-s.offset}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          ))}
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <Txt variant="heading" testID="day-total">
            {formatDuration(total)}
          </Txt>
          <Txt variant="caption" muted>
            logged
          </Txt>
        </View>
      </View>
      <View style={styles.legend}>
        {segments.length === 0 ? (
          <Txt variant="small" muted>
            Your day will fill up with colour as you go 🎨
          </Txt>
        ) : (
          [...segments]
            .sort((a, b) => b.seconds - a.seconds)
            .map((s) => {
              const task = tasks.get(s.taskId);
              return (
                <View key={s.taskId} style={styles.legendRow}>
                  <View style={[styles.dot, { backgroundColor: task?.color ?? t.textSecondary }]} />
                  <Txt variant="small" style={{ flex: 1 }} numberOfLines={1}>
                    {task?.emoji} {task?.name ?? 'Unknown'}
                  </Txt>
                  <Txt variant="small" muted style={{ fontVariant: ['tabular-nums'] }}>
                    {formatDuration(s.seconds)}
                  </Txt>
                </View>
              );
            })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, flexWrap: 'wrap' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  legend: { flex: 1, minWidth: 150, gap: Spacing.two },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
