import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { MyCsvCard } from '@/components/my-csv-card';
import { StackBar } from '@/components/stack-bar';
import { SupervisorCard } from '@/components/supervisor-card';
import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useProfile, useRecentEntries, useRoles, useRunningEntry, useStopTask } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { light } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { formatDayLabel, formatDuration, loggedStreak, secondsByTask, toDateKey, totalSeconds, weekStart } from '@/lib/time';
import type { TimeEntry } from '@/lib/types';

export default function History() {
  const t = useTheme();
  const entries = useRecentEntries();
  const running = useRunningEntry();
  const stop = useStopTask();
  const tasks = useAllTaskTypes();
  const profile = useProfile();
  const roles = useRoles();

  if (entries.isLoading || tasks.isLoading) return <Loading />;

  const taskMap = new Map((tasks.data ?? []).map((x) => [x.id, x]));
  const byDate = new Map<string, TimeEntry[]>();
  for (const e of entries.data ?? []) byDate.set(e.work_date, [...(byDate.get(e.work_date) ?? []), e]);
  const days = [...byDate.keys()].sort().reverse();
  const today = toDateKey();
  const streak = loggedStreak(days, today);
  // Monday-based week
  const monday = weekStart(today);
  const weekSeconds = days.filter((d) => d >= monday).reduce((sum, d) => sum + totalSeconds(byDate.get(d)!), 0);

  const signOut = async () => {
    const runningTask = running.data ? taskMap.get(running.data.task_type_id) : undefined;
    const message = running.data
      ? `Your ${runningTask?.name ?? ''} timer will stop now.`
      : 'You can sign back in any time.';
    if (!(await confirm('Sign out?', message, 'Sign out'))) return;
    if (running.data) await stop.mutateAsync(undefined).catch(() => {});
    await supabase.auth.signOut();
  };

  return (
    <Screen>
      <Txt variant="title">History 🗂️</Txt>

      <View style={styles.stats}>
        <Card style={styles.stat}>
          <Txt style={styles.statEmoji}>🔥</Txt>
          <Txt variant="heading">{streak}</Txt>
          <Txt variant="caption" muted>
            day streak
          </Txt>
        </Card>
        <Card style={styles.stat}>
          <Txt style={styles.statEmoji}>📅</Txt>
          <Txt variant="heading">{days.length}</Txt>
          <Txt variant="caption" muted>
            days logged
          </Txt>
        </Card>
        <Card style={styles.stat}>
          <Txt style={styles.statEmoji}>⏱️</Txt>
          <Txt variant="heading" testID="week-total">
            {formatDuration(weekSeconds)}
          </Txt>
          <Txt variant="caption" muted>
            this week
          </Txt>
        </Card>
      </View>

      <ErrorNote error={entries.error} />

      {days.length === 0 && <Txt muted>No time logged in the last 60 days yet.</Txt>}
      {days.length > 0 && (
        <Txt variant="small" muted>
          Tap a day to view or fix it. Everything saves automatically.
        </Txt>
      )}

      {days.map((date, i) => {
        const list = byDate.get(date)!;
        return (
          <Animated.View key={date} entering={FadeInDown.delay(Math.min(i, 10) * 40)}>
            <Pressable
              testID={`day-${date}`}
              onPress={() => {
                light();
                // Past days open in Today's spooky edit mode.
                router.navigate({ pathname: '/', params: date === today ? {} : { date } });
              }}
              style={({ pressed }) => [
                styles.day,
                { backgroundColor: t.backgroundElement, borderColor: t.border, opacity: pressed ? 0.75 : 1 },
              ]}>
              <View style={styles.dayHeader}>
                <Txt variant="bodyBold" style={{ flex: 1 }}>
                  {formatDayLabel(date, today)}
                </Txt>
                <Txt variant="bodyBold" style={{ fontVariant: ['tabular-nums'] }}>
                  {formatDuration(totalSeconds(list))}
                </Txt>
                {date === today ? (
                  <View style={[styles.badge, { backgroundColor: t.backgroundSelected }]}>
                    <Txt variant="caption">Today</Txt>
                  </View>
                ) : (
                  <Txt variant="small" muted>
                    Edit ›
                  </Txt>
                )}
              </View>
              <StackBar byTask={secondsByTask(list)} tasks={taskMap} />
            </Pressable>
          </Animated.View>
        );
      })}

      <View style={{ marginTop: Spacing.four }}>
        <MyCsvCard />
      </View>

      <Card style={{ gap: Spacing.two }}>
        <Txt variant="caption" muted>
          Your role
        </Txt>
        {(() => {
          const role = roles.data?.find((r) => r.id === profile.data?.role_id);
          return (
            <Txt variant="bodyBold" testID="my-role">
              {roleEmoji(role?.name)} {role?.name ?? 'Not set'}
            </Txt>
          );
        })()}
        <Button
          label="Change role"
          kind="secondary"
          onPress={() => router.push({ pathname: '/choose-role', params: { change: '1' } })}
          testID="change-role"
        />
      </Card>

      <SupervisorCard />

      <Card style={{ gap: Spacing.two }}>
        <Txt variant="caption" muted>
          Ideas & bugs
        </Txt>
        <Txt variant="small" muted>
          Want a feature or found something broken? Tell the admins.
        </Txt>
        <Button label="Send feedback" icon="💬" kind="secondary" onPress={() => router.push('/feedback')} testID="open-feedback" />
      </Card>

      <Card style={{ gap: Spacing.two }}>
        <Txt variant="caption" muted>
          Signed in as
        </Txt>
        <Txt variant="bodyBold">{profile.data?.email ?? '…'}</Txt>
        <Button
          label="Change PIN"
          icon="🔐"
          kind="secondary"
          onPress={() => router.push({ pathname: '/set-pin', params: { mode: 'change' } })}
          testID="change-pin"
        />
        <Button label="Sign out" kind="secondary" onPress={signOut} testID="sign-out" />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: Spacing.three },
  statEmoji: { fontSize: 24, lineHeight: 30 },
  day: { borderRadius: Radius.md, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  badge: { paddingVertical: 4, paddingHorizontal: Spacing.two, borderRadius: Radius.pill },
});
