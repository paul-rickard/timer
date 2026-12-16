import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  useAllTaskTypes,
  useHasReports,
  useMergeProjects,
  useProfile,
  useProjectLinks,
  useProjects,
  useRoles,
  useSetProjectArchived,
} from '@/lib/api';
import { confirm, notify } from '@/lib/confirm';
import { light, success } from '@/lib/haptics';
import { projectTotals } from '@/lib/project-totals';
import { addDays, formatDuration, toDateKey } from '@/lib/time';

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

const ROLE_COLORS = ['#6C5CE7', '#00B894', '#E17055', '#0984E3', '#E8A33D', '#E84393', '#00A8A8', '#8E7CFF', '#2BD9A8', '#FF7675', '#74B9FF', '#95A5A6'];

export default function Projects() {
  const t = useTheme();
  const profile = useProfile();
  const isAdmin = profile.data?.is_admin ?? false;
  const hasReports = useHasReports().data ?? false;
  const [range, setRange] = useState<Range>(30);
  const today = toDateKey();
  const from = addDays(today, -(range - 1));
  const links = useProjectLinks(from, today);
  const projects = useProjects();
  const tasks = useAllTaskTypes();
  const roles = useRoles();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const archive = useSetProjectArchived();
  const merge = useMergeProjects();

  if (links.isLoading || projects.isLoading || tasks.isLoading) return <Loading />;

  const uid = profile.data?.id ?? '';
  const totals = projectTotals(links.data ?? [], tasks.data ?? [], uid);
  const projectById = new Map((projects.data ?? []).map((p) => [p.id, p]));
  const roleOrder = (roles.data ?? []).map((r) => r.id);
  const roleColor = (id: string | null) => (id ? ROLE_COLORS[Math.max(roleOrder.indexOf(id), 0) % ROLE_COLORS.length] : t.textSecondary);
  const roleName = (id: string | null) => roles.data?.find((r) => r.id === id)?.name ?? 'No role';
  const selected = totals.find((x) => x.projectId === selectedId) ?? totals[0];
  const selectedProject = selected ? projectById.get(selected.projectId) : undefined;

  // Totals cover the entries you can already see: yours, your reports', or everyone's (admins).
  const scope = isAdmin ? 'Everyone’s tagged time' : hasReports ? 'Tagged time for you and your team' : 'Your tagged time';

  const toggleArchive = () => {
    if (!selectedProject) return;
    const archived = !selectedProject.archived;
    archive.mutate(
      { id: selectedProject.id, archived },
      {
        onSuccess: () => success(),
        onError: (e) => notify('Couldn’t update it', e instanceof Error ? e.message : String(e)),
      },
    );
  };

  const mergeInto = async (intoId: string) => {
    const into = projectById.get(intoId);
    if (!selectedProject || !into) return;
    const ok = await confirm(
      `Merge #${selectedProject.name} into #${into.name}?`,
      `Its time moves to #${into.name}, and #${selectedProject.name} in any note (old or new) counts as #${into.name}. This can’t be undone.`,
      'Merge',
      true,
    );
    if (!ok) return;
    merge.mutate(
      { from: selectedProject.id, into: intoId },
      {
        onSuccess: () => {
          success();
          setMerging(false);
          setSelectedId(intoId);
        },
        onError: (e) => notify('Couldn’t merge', e instanceof Error ? e.message : String(e)),
      },
    );
  };

  const mergeTargets = (projects.data ?? []).filter(
    (p) => p.id !== selectedProject?.id && !p.merged_into && !p.archived,
  );

  return (
    <Screen>
      <Txt variant="title">Projects 🏷️</Txt>
      <Txt variant="small" muted>
        {scope}, last {range} days. Tag time by typing # in a note, e.g. #SYD5-Fitout.
      </Txt>

      <View style={[styles.segment, { backgroundColor: t.backgroundSelected }]}>
        {RANGES.map((r) => (
          <Pressable
            key={r}
            testID={`projects-range-${r}`}
            onPress={() => {
              light();
              setRange(r);
            }}
            style={[styles.segmentItem, range === r && { backgroundColor: t.backgroundElement }]}>
            <Txt variant="bodyBold" muted={range !== r}>
              {r} days
            </Txt>
          </Pressable>
        ))}
      </View>

      <ErrorNote error={links.error ?? projects.error} />

      {!selected && (
        <Card style={{ gap: Spacing.two }} >
          <Txt variant="heading">No tagged time yet</Txt>
          <Txt muted testID="projects-empty">
            When you stop a timer on project work, pick a project or type # and a name in the note. Projects are shared:
            once someone uses #SYD5-Fitout, everyone gets it as a suggestion.
          </Txt>
        </Card>
      )}

      {selected && (
        <Card style={{ gap: Spacing.two }}>
          <View style={styles.row}>
            <View style={[styles.tag, { backgroundColor: withAlpha(t.primary, 0.14) }]}>
              <Txt variant="bodyBold" color={t.primary} testID="project-detail-name">
                #{selectedProject?.name ?? '?'}
              </Txt>
            </View>
            {selectedProject?.archived && (
              <Txt variant="caption" muted>
                archived
              </Txt>
            )}
          </View>
          <Txt variant="title" testID="project-detail-total">
            {formatDuration(selected.seconds)}
          </Txt>
          <Txt variant="small" muted testID="project-detail-meta">
            {selected.people} {selected.people === 1 ? 'person' : 'people'} · {selected.roles.length}{' '}
            {selected.roles.length === 1 ? 'role' : 'roles'}
            {selected.mySeconds > 0 ? ` · you: ${formatDuration(selected.mySeconds)}` : ''}
          </Txt>
          <View style={[styles.bar, { backgroundColor: t.backgroundSelected }]}>
            {selected.roles.map((r) => (
              <View key={r.roleId ?? 'none'} style={{ flex: r.seconds, backgroundColor: roleColor(r.roleId) }} />
            ))}
          </View>
          {selected.roles.map((r) => (
            <View key={r.roleId ?? 'none'} style={styles.legend}>
              <View style={[styles.dot, { backgroundColor: roleColor(r.roleId) }]} />
              <Txt variant="small" style={{ flex: 1 }} numberOfLines={1}>
                {roleEmoji(roleName(r.roleId))} {roleName(r.roleId)}
              </Txt>
              <Txt variant="small" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                {formatDuration(r.seconds)}
              </Txt>
            </View>
          ))}

          {isAdmin && selectedProject && (
            <View style={{ gap: Spacing.two, marginTop: Spacing.two }}>
              <View style={styles.row}>
                <Button
                  label={selectedProject.archived ? 'Unarchive' : 'Archive'}
                  kind="secondary"
                  onPress={toggleArchive}
                  loading={archive.isPending}
                  testID="project-archive"
                  style={{ flex: 1 }}
                />
                <Button
                  label={merging ? 'Cancel merge' : 'Merge into…'}
                  kind="secondary"
                  onPress={() => setMerging((m) => !m)}
                  testID="project-merge"
                  style={{ flex: 1 }}
                />
              </View>
              <Txt variant="caption" muted>
                Archived projects stay in totals but aren’t suggested. Merge fixes duplicates like #SYD5 and #SYD5-Fitout.
              </Txt>
              {merging && (
                <View style={styles.chips}>
                  {mergeTargets.length === 0 && <Txt muted>No other projects to merge into.</Txt>}
                  {mergeTargets.map((p) => (
                    <Pressable
                      key={p.id}
                      testID={`merge-into-${p.name}`}
                      onPress={() => mergeInto(p.id)}
                      style={[styles.chip, { backgroundColor: t.backgroundSelected }]}>
                      <Txt variant="small">#{p.name}</Txt>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </Card>
      )}

      {totals.map((x, i) => {
        const p = projectById.get(x.projectId);
        const on = x.projectId === selected?.projectId;
        return (
          <Animated.View key={x.projectId} entering={FadeInDown.delay(Math.min(i, 10) * 30)}>
            <Pressable
              testID={`project-row-${p?.name ?? x.projectId}`}
              onPress={() => {
                light();
                setSelectedId(x.projectId);
                setMerging(false);
              }}
              style={({ pressed }) => [
                styles.projectRow,
                {
                  backgroundColor: t.backgroundElement,
                  borderColor: on ? t.primary : t.border,
                  opacity: pressed ? 0.75 : p?.archived ? 0.6 : 1,
                },
              ]}>
              <View style={{ flex: 1 }}>
                <Txt variant="bodyBold" numberOfLines={1}>
                  #{p?.name ?? '?'}
                </Txt>
                <Txt variant="caption" muted>
                  {x.people} {x.people === 1 ? 'person' : 'people'} · {x.roles.length} {x.roles.length === 1 ? 'role' : 'roles'}
                  {p?.archived ? ' · archived' : ''}
                </Txt>
              </View>
              <Txt variant="bodyBold" style={{ fontVariant: ['tabular-nums'] }}>
                {formatDuration(x.seconds)}
              </Txt>
            </Pressable>
          </Animated.View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: Radius.pill, padding: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: Radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tag: { alignSelf: 'flex-start', paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', marginTop: Spacing.one },
  legend: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
  projectRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: Radius.md, borderWidth: 1.5, padding: Spacing.three },
});
