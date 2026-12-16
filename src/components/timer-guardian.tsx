import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing, withAlpha } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { sheetEnter } from '@/constants/motion';
import { useTheme } from '@/hooks/use-theme';
import { runningEntryKey, useAllTaskTypes, useDeleteEntry, useHeartbeat, useRunningEntry, useStopTask } from '@/lib/api';
import { confirm, notify } from '@/lib/confirm';
import { success, warn } from '@/lib/haptics';
import {
  checkRunning,
  combineEndTime,
  formatDayLabel,
  formatDuration,
  formatTimeOfDay,
  IDLE_LIMIT_MS,
  NATIVE_IDLE_LIMIT_MS,
  type RunningCheck,
} from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';
import { useUserId } from '@/providers/auth';

import { TimeField } from './time-field';
import { Button, Txt } from './ui';

const HEARTBEAT_MS = 60_000;
/** Only judge a running timer on data this recent; otherwise refetch first. */
const FRESH_MS = 90_000;
/** Web heartbeats while the tab is open; native apps pause in the background, so they get 3 hours. */
const IDLE_LIMIT = Platform.OS === 'web' ? IDLE_LIMIT_MS : NATIVE_IDLE_LIMIT_MS;

/**
 * Looks after the running timer while signed in:
 * - sends a heartbeat every minute so the server knows an app is still open
 * - stops the timer at midnight (if the app was open at midnight)
 * - if the app was closed or signed out while a timer ran, asks what really happened
 *   before anything is saved
 */
export function TimerGuardian() {
  const uid = useUserId();
  const qc = useQueryClient();
  const running = useRunningEntry();
  const tasks = useAllTaskTypes();
  const stop = useStopTask();
  const heartbeat = useHeartbeat();
  const now = useNow(true, 5_000);
  const [toast, setToast] = useState<string | null>(null);
  const handledMidnight = useRef<string | null>(null);

  const entry = running.data && running.data.id !== 'optimistic' ? running.data : null;
  const fresh = Boolean(entry) && !running.isFetching && now - running.dataUpdatedAt < FRESH_MS;
  const check: RunningCheck = entry && fresh ? checkRunning(entry, now, IDLE_LIMIT) : { kind: 'ok' };

  // Stale data (e.g. the laptop just woke up): refetch before judging, so a heartbeat
  // from another device isn't mistaken for the app being closed.
  useEffect(() => {
    if (entry && !fresh && !running.isFetching) running.refetch();
  }, [entry, fresh, running, now]);

  // Heartbeat while the timer is being watched. Skips if we've already been quiet too long:
  // that gap is for the user to explain, not for us to paper over.
  useEffect(() => {
    if (!entry) return;
    const beat = () => {
      const latest = qc.getQueryData<TimeEntry | null>(runningEntryKey(uid));
      if (!latest || latest.id === 'optimistic') return;
      if (checkRunning(latest, Date.now(), IDLE_LIMIT).kind !== 'ok') return;
      heartbeat().catch(() => {});
    };
    const id = setInterval(beat, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [entry, heartbeat, qc, uid]);

  // Midnight with the app open: stop at 00:00 and say so.
  const midnightAt = check.kind === 'midnight' ? check.stopAt : null;
  const { mutate: stopAt } = stop;
  useEffect(() => {
    if (midnightAt == null || !entry || !tasks.data || handledMidnight.current === entry.id) return;
    handledMidnight.current = entry.id;
    const name = tasks.data?.find((x) => x.id === entry.task_type_id)?.name ?? 'Your timer';
    stopAt(new Date(midnightAt).toISOString(), {
      onSuccess: () => setToast(`🌙 Midnight! ${name} stopped at 00:00. Fresh day, fresh start.`),
    });
  }, [midnightAt, entry, stopAt, tasks.data]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 10_000);
    return () => clearTimeout(id);
  }, [toast]);

  return (
    <>
      {toast && <Toast text={toast} onClose={() => setToast(null)} />}
      {entry && check.kind === 'ask' && tasks.data && (
        <RecoverySheet
          entry={entry}
          task={tasks.data?.find((x) => x.id === entry.task_type_id)}
          check={check}
          onKeep={() => heartbeat()}
        />
      )}
    </>
  );
}

function Toast({ text, onClose }: { text: string; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.toastWrap, { top: insets.top + Spacing.two }]} pointerEvents="box-none">
      <Animated.View entering={FadeInUp} exiting={FadeOutUp}>
        <Pressable
          testID="midnight-toast"
          onPress={onClose}
          style={[styles.toast, { backgroundColor: t.text, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16 }]}
          accessibilityRole="alert">
          <Txt variant="small" color={t.background}>
            {text}
          </Txt>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** "Welcome back! Your timer was still running. When did you stop?" */
function RecoverySheet({
  entry,
  task,
  check,
  onKeep,
}: {
  entry: TimeEntry;
  task: TaskType | undefined;
  check: Extract<RunningCheck, { kind: 'ask' }>;
  onKeep: () => Promise<unknown>;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const stop = useStopTask();
  const del = useDeleteEntry();
  const [picking, setPicking] = useState(false);
  const [end, setEnd] = useState(() => formatTimeOfDay(new Date(check.lastSeen).toISOString()));
  const [busy, setBusy] = useState(false);

  const started = Date.parse(entry.started_at);
  const color = task?.color ?? t.primary;
  const lastSeenLabel = formatTimeOfDay(new Date(check.lastSeen).toISOString());
  const startDay = formatDayLabel(entry.work_date);
  const pickedMs = Date.parse(combineEndTime(entry.work_date, end));
  const pickedOk = pickedMs > started && pickedMs <= check.latest + 60_000;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      success();
    } catch (e) {
      warn();
      notify('That didn’t save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const stopAt = (ms: number) => run(() => stop.mutateAsync(new Date(Math.min(ms, check.latest)).toISOString()));

  const discard = async () => {
    if (await confirm('Discard this timer?', 'None of this time will be logged.', 'Discard', true)) {
      run(() => del.mutateAsync(entry.id));
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.backdrop} />
      <Animated.View
        entering={sheetEnter()}
        testID="recovery-sheet"
        style={[styles.sheet, { backgroundColor: t.backgroundElement, paddingBottom: insets.bottom + Spacing.four }]}>
        <Txt variant="title">{check.crossedMidnight ? '🌙 Timer left running' : '👋 Welcome back!'}</Txt>
        <Txt muted>
          {check.crossedMidnight
            ? 'A timer was still going when the day ended. Nothing has been saved yet. When did you actually stop?'
            : 'Your timer kept running while the app was closed. Nothing has been saved yet. When did you actually stop?'}
        </Txt>

        <View style={[styles.taskCard, { backgroundColor: withAlpha(color, 0.14), borderColor: color }]}>
          <Txt style={styles.emoji}>{task?.emoji ?? '⏱️'}</Txt>
          <View style={{ flex: 1 }}>
            <Txt variant="bodyBold">{task?.name ?? 'Timer'}</Txt>
            <Txt variant="small" muted>
              Started {['Today', 'Yesterday'].includes(startDay) ? startDay.toLowerCase() : startDay} at{' '}
              {formatTimeOfDay(entry.started_at)} ·
              app last open at {lastSeenLabel}
            </Txt>
          </View>
        </View>

        {!picking ? (
          <>
            <Button
              testID="recover-last-seen"
              icon="⏹️"
              label={`I stopped at ${lastSeenLabel}`}
              onPress={() => stopAt(check.lastSeen)}
              loading={busy}
            />
            <Button testID="recover-pick" kind="secondary" icon="🕐" label="Pick another time" onPress={() => setPicking(true)} />
            {check.crossedMidnight ? (
              <Button
                testID="recover-midnight"
                kind="secondary"
                icon="🌙"
                label="I worked until midnight"
                onPress={() => stopAt(check.latest)}
              />
            ) : (
              <Button
                testID="recover-keep"
                kind="secondary"
                icon="▶️"
                label="I’m still working on it"
                onPress={() => run(onKeep)}
              />
            )}
          </>
        ) : (
          <View style={{ gap: Spacing.two }}>
            <View style={styles.pickRow}>
              <Txt variant="bodyBold">I stopped at</Txt>
              <TimeField value={end} onChange={setEnd} testID="recover-time" />
              <Txt variant="small" muted>
                {pickedOk ? formatDuration((pickedMs - started) / 1000) : 'Pick a time after it started'}
              </Txt>
            </View>
            <Button
              testID="recover-save"
              icon="💾"
              label="Save"
              onPress={() => stopAt(pickedMs)}
              disabled={!pickedOk}
              loading={busy}
            />
            <Button kind="ghost" label="Back" onPress={() => setPicking(false)} />
          </View>
        )}
        <Button testID="recover-discard" kind="ghost" label="Discard this timer" onPress={discard} />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,8,30,0.55)' },
  sheet: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 2,
  },
  emoji: { fontSize: 30, lineHeight: 38 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, flexWrap: 'wrap' },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Spacing.three },
  toast: { maxWidth: MaxContentWidth, paddingVertical: Spacing.three, paddingHorizontal: Spacing.four, borderRadius: Radius.pill },
});
