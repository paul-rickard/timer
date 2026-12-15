import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { StackBar } from '@/components/stack-bar';
import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useFeedbackInbox, useHasReports, useProfile, useRoles, useTeam } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { entriesCsv } from '@/lib/csv';
import { light } from '@/lib/haptics';
import { orgTree } from '@/lib/org';
import { shareCsv } from '@/lib/share-csv';
import { addDays, formatDayLabel, formatDuration, fromDateKey, secondsByTask, toDateKey, totalSeconds, weekStart } from '@/lib/time';

type Mode = 'day' | 'week';

export default function Team() {
  const t = useTheme();
  const profile = useProfile();
  const tasks = useAllTaskTypes();
  const [mode, setMode] = useState<Mode>('day');
  const [anchor, setAnchor] = useState(toDateKey());
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const roles = useRoles();

  const from = mode === 'day' ? anchor : weekStart(anchor);
  const to = mode === 'day' ? anchor : addDays(from, 6);
  const isAdmin = profile.data?.is_admin ?? false;
  const hasReports = useHasReports();
  const canSee = isAdmin || (hasReports.data ?? false);
  const team = useTeam(from, to, canSee);
  const inbox = useFeedbackInbox(isAdmin);
  const newFeedback = (inbox.data ?? []).filter((f) => f.status === 'new').length;

  if (profile.isLoading || hasReports.isLoading) return <Loading />;
  if (!canSee) {
    return (
      <Screen>
        <Txt variant="title">Team</Txt>
        <Txt muted>
          Nobody reports to you yet. When someone adds your email ({profile.data?.email}) as their supervisor, their time
          shows up here.
        </Txt>
      </Screen>
    );
  }

  const taskMap = new Map((tasks.data ?? []).map((x) => [x.id, x]));
  const data = team.data;
  const step = mode === 'day' ? 1 : 7;
  const rangeLabel =
    mode === 'day'
      ? formatDayLabel(anchor)
      : `${fromDateKey(from).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${fromDateKey(to).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;

  const roleById = new Map((roles.data ?? []).map((r) => [r.id, r]));
  // Admins see the whole org chart; supervisors see everyone below them (not themselves).
  const tree = orgTree(data?.profiles ?? [], isAdmin ? undefined : profile.data?.id);
  const rows = tree.filter((r) => !roleFilter || r.profile.role_id === roleFilter);
  const people = rows.map((r) => r.profile);
  const peopleIds = new Set(people.map((p) => p.id));
  const usedRoles = (roles.data ?? []).filter((r) => data?.profiles.some((p) => p.role_id === r.id));

  const exportCsv = async () => {
    if (!data) return;
    try {
      const csv = entriesCsv(
        data.entries.filter((e) => peopleIds.has(e.user_id)),
        tasks.data ?? [],
        data.profiles,
        roles.data ?? [],
      );
      await shareCsv(`timesheets_${from}${from === to ? '' : `_to_${to}`}.csv`, csv);
    } catch (e) {
      notify('Export failed', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <Txt variant="title">{isAdmin ? 'Team 👥' : 'My team 👥'}</Txt>
      {isAdmin && (
        <Button
          label={newFeedback ? `Feedback inbox · ${newFeedback} new` : 'Feedback inbox'}
          icon="📬"
          kind={newFeedback ? 'primary' : 'secondary'}
          onPress={() => router.push('/feedback-inbox')}
          testID="open-inbox"
        />
      )}
      {!isAdmin && (
        <Txt variant="small" muted>
          Everyone who reports to you, directly or through someone else. Read-only.
        </Txt>
      )}

      <View style={[styles.segment, { backgroundColor: t.backgroundSelected }]}>
        {(['day', 'week'] as Mode[]).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              light();
              setMode(m);
            }}
            style={[styles.segmentItem, mode === m && { backgroundColor: t.backgroundElement }]}>
            <Txt variant="bodyBold" muted={mode !== m}>
              {m === 'day' ? 'Day' : 'Week'}
            </Txt>
          </Pressable>
        ))}
      </View>

      <View style={styles.nav}>
        <Button kind="secondary" label="◀" onPress={() => setAnchor(addDays(anchor, -step))} />
        <Txt variant="heading" style={{ flex: 1, textAlign: 'center' }}>
          {rangeLabel}
        </Txt>
        <Button kind="secondary" label="▶" onPress={() => setAnchor(addDays(anchor, step))} disabled={to >= toDateKey()} />
      </View>

      {usedRoles.length > 1 && (
        <View style={styles.chips}>
          {[{ id: null, name: 'Everyone' }, ...usedRoles].map((r) => {
            const on = roleFilter === r.id;
            return (
              <Pressable
                key={r.id ?? 'all'}
                onPress={() => {
                  light();
                  setRoleFilter(r.id);
                }}
                style={[styles.chip, { backgroundColor: on ? t.primary : t.backgroundSelected }]}>
                <Txt variant="small" color={on ? t.primaryText : t.text}>
                  {r.id ? `${roleEmoji(r.name)} ${r.name}` : r.name}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      )}

      <ErrorNote error={team.error} />
      {team.isLoading && <Loading />}

      {data && rows.length === 0 && <Txt muted>Nobody to show for this filter.</Txt>}
      {data &&
        rows.map(({ profile: p, depth, manager }) => {
          const mine = data.entries.filter((e) => e.user_id === p.id);
          const days = new Set(mine.map((e) => e.work_date)).size;
          const tracking = mine.some((e) => !e.ended_at);
          const status = tracking
            ? { label: '● Tracking now', color: t.success, fg: '#fff' }
            : mine.length === 0
              ? { label: 'No time', color: t.backgroundSelected, fg: t.textSecondary }
              : mode === 'week'
                ? { label: `${days} day${days === 1 ? '' : 's'} logged`, color: t.backgroundSelected, fg: t.text }
                : null;
          return (
            <Card
              key={p.id}
              style={{
                gap: Spacing.two,
                marginLeft: Math.min(depth, 4) * Spacing.four,
                borderLeftWidth: depth > 0 ? 4 : 1,
                borderLeftColor: depth > 0 ? t.primary : t.border,
              }}>
              <View style={styles.personRow}>
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyBold">{p.display_name || p.email}</Txt>
                  <Txt variant="small" muted numberOfLines={1}>
                    {p.role_id ? `${roleEmoji(roleById.get(p.role_id)?.name)} ${roleById.get(p.role_id)?.name}` : 'No role yet'}
                    {p.display_name ? ` · ${p.email}` : ''}
                  </Txt>
                  {(manager || p.supervisor_email) && (
                    <Txt variant="small" muted numberOfLines={1} testID={`reports-to-${p.email}`}>
                      ↳ reports to{' '}
                      {manager?.id === profile.data?.id ? 'you' : manager ? manager.display_name || manager.email : p.supervisor_email}
                    </Txt>
                  )}
                </View>
                <Txt variant="heading">{formatDuration(totalSeconds(mine))}</Txt>
              </View>
              <StackBar byTask={secondsByTask(mine)} tasks={taskMap} height={12} />
              {status && (
                <View style={[styles.badge, { backgroundColor: status.color }]}>
                  <Txt variant="caption" color={status.fg}>
                    {status.label}
                  </Txt>
                </View>
              )}
            </Card>
          );
        })}

      <Button
        label="Export CSV"
        icon="📤"
        onPress={exportCsv}
        disabled={!data || !data.entries.some((e) => peopleIds.has(e.user_id))}
        testID="export-csv"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: Radius.pill, padding: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: Radius.pill },
  nav: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: 6, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
  badge: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: Spacing.two, borderRadius: Radius.pill },
});
