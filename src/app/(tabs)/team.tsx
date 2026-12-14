import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { StackBar } from '@/components/stack-bar';
import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useProfile, useRoles, useTeam } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { entriesCsv } from '@/lib/csv';
import { light } from '@/lib/haptics';
import { shareCsv } from '@/lib/share-csv';
import { addDays, formatDayLabel, formatDuration, fromDateKey, secondsByTask, toDateKey, totalSeconds } from '@/lib/time';

type Mode = 'day' | 'week';

/** Monday of the week containing `key`. */
function weekStart(key: string) {
  const dow = (fromDateKey(key).getDay() + 6) % 7;
  return addDays(key, -dow);
}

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
  const team = useTeam(from, to, isAdmin);

  if (profile.isLoading) return <Loading />;
  if (!isAdmin) {
    return (
      <Screen>
        <Txt variant="title">Team</Txt>
        <Txt muted>Only admins can see the team view.</Txt>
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
  const people = (data?.profiles ?? []).filter((p) => !roleFilter || p.role_id === roleFilter);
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
      <Txt variant="title">Team 👥</Txt>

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

      {data &&
        people.map((p) => {
          const mine = data.entries.filter((e) => e.user_id === p.id);
          const sheets = data.timesheets.filter((s) => s.user_id === p.id);
          const days = new Set(mine.map((e) => e.work_date)).size;
          const allSubmitted = days > 0 && sheets.length >= days;
          const status =
            mine.length === 0
              ? { label: 'No time', color: t.backgroundSelected, fg: t.textSecondary }
              : allSubmitted
                ? { label: '✓ Submitted', color: t.success, fg: '#fff' }
                : mode === 'day'
                  ? { label: 'Not submitted', color: t.warning, fg: '#fff' }
                  : { label: `${sheets.length}/${days} submitted`, color: t.warning, fg: '#fff' };
          return (
            <Card key={p.id} style={{ gap: Spacing.two }}>
              <View style={styles.personRow}>
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyBold">{p.display_name || p.email}</Txt>
                  <Txt variant="small" muted numberOfLines={1}>
                    {p.role_id ? `${roleEmoji(roleById.get(p.role_id)?.name)} ${roleById.get(p.role_id)?.name}` : 'No role yet'}
                    {p.display_name ? ` · ${p.email}` : ''}
                  </Txt>
                </View>
                <Txt variant="heading">{formatDuration(totalSeconds(mine))}</Txt>
              </View>
              <StackBar byTask={secondsByTask(mine)} tasks={taskMap} height={12} />
              <View style={[styles.badge, { backgroundColor: status.color }]}>
                <Txt variant="caption" color={status.fg}>
                  {status.label}
                </Txt>
              </View>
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
