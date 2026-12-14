import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { StackBar } from '@/components/stack-bar';
import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useMyTimesheets, useProfile, useRecentEntries, useRoles } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { light } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { formatDayLabel, formatDuration, secondsByTask, submitStreak, toDateKey, totalSeconds } from '@/lib/time';
import type { TimeEntry } from '@/lib/types';

export default function History() {
  const t = useTheme();
  const entries = useRecentEntries();
  const timesheets = useMyTimesheets();
  const tasks = useAllTaskTypes();
  const profile = useProfile();
  const roles = useRoles();

  if (entries.isLoading || timesheets.isLoading || tasks.isLoading) return <Loading />;

  const taskMap = new Map((tasks.data ?? []).map((x) => [x.id, x]));
  const submitted = new Set((timesheets.data ?? []).map((s) => s.work_date));
  const byDate = new Map<string, TimeEntry[]>();
  for (const e of entries.data ?? []) byDate.set(e.work_date, [...(byDate.get(e.work_date) ?? []), e]);
  const days = [...byDate.keys()].sort().reverse();
  const today = toDateKey();
  const streak = submitStreak([...submitted], today);
  const drafts = days.filter((d) => !submitted.has(d) && d !== today).length;

  const signOut = async () => {
    if (await confirm('Sign out?', 'Any running timer keeps running.', 'Sign out')) await supabase.auth.signOut();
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
          <Txt style={styles.statEmoji}>✅</Txt>
          <Txt variant="heading">{submitted.size}</Txt>
          <Txt variant="caption" muted>
            submitted
          </Txt>
        </Card>
        <Card style={styles.stat}>
          <Txt style={styles.statEmoji}>{drafts ? '📝' : '✨'}</Txt>
          <Txt variant="heading">{drafts}</Txt>
          <Txt variant="caption" muted>
            to submit
          </Txt>
        </Card>
      </View>

      <ErrorNote error={entries.error ?? timesheets.error} />

      {days.length === 0 && <Txt muted>No time logged in the last 60 days yet.</Txt>}

      {days.map((date, i) => {
        const list = byDate.get(date)!;
        const isSubmitted = submitted.has(date);
        return (
          <Animated.View key={date} entering={FadeInDown.delay(Math.min(i, 10) * 40)}>
            <Pressable
              testID={`day-${date}`}
              onPress={() => {
                light();
                if (date === today) router.navigate('/');
                else router.push({ pathname: '/day/[date]', params: { date } });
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
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: isSubmitted ? t.success : date === today ? t.backgroundSelected : t.warning },
                  ]}>
                  <Txt variant="caption" color={isSubmitted ? '#fff' : date === today ? t.text : '#fff'}>
                    {isSubmitted ? '✓ Submitted' : date === today ? 'In progress' : 'Draft'}
                  </Txt>
                </View>
              </View>
              <StackBar byTask={secondsByTask(list)} tasks={taskMap} />
            </Pressable>
          </Animated.View>
        );
      })}

      <Card style={{ gap: Spacing.two, marginTop: Spacing.four }}>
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

      <Card style={{ gap: Spacing.two }}>
        <Txt variant="caption" muted>
          Signed in as
        </Txt>
        <Txt variant="bodyBold">{profile.data?.email ?? '…'}</Txt>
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
