import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useDeleteFeedback, useFeedbackInbox, useProfile, useSetFeedbackStatus } from '@/lib/api';
import { confirm, notify } from '@/lib/confirm';
import { light } from '@/lib/haptics';
import { formatDayLabel, formatTimeOfDay, toDateKey } from '@/lib/time';
import type { Feedback } from '@/lib/types';

type Filter = 'new' | 'done' | 'all';

/** Admins: ideas and bug reports from everyone. */
export default function FeedbackInbox() {
  const t = useTheme();
  const profile = useProfile();
  const isAdmin = profile.data?.is_admin ?? false;
  const inbox = useFeedbackInbox(isAdmin);
  const setStatus = useSetFeedbackStatus();
  const del = useDeleteFeedback();
  const [filter, setFilter] = useState<Filter>('new');

  if (profile.isLoading || (isAdmin && inbox.isLoading)) return <Loading />;
  if (!isAdmin) {
    return (
      <Screen>
        <Txt muted>Only admins can see the feedback inbox.</Txt>
      </Screen>
    );
  }

  const all = inbox.data ?? [];
  const counts = { new: all.filter((f) => f.status === 'new').length, done: all.filter((f) => f.status === 'done').length, all: all.length };
  const list = filter === 'all' ? all : all.filter((f) => f.status === filter);
  const onError = (e: unknown) => notify('That didn’t work', e instanceof Error ? e.message : String(e));

  const remove = async (f: Feedback) => {
    if (!(await confirm('Delete this feedback?', f.message.slice(0, 120), 'Delete', true))) return;
    del.mutate(f.id, { onError });
  };

  return (
    <Screen>
      <Txt variant="title">Feedback inbox 📬</Txt>
      <View style={[styles.segment, { backgroundColor: t.backgroundSelected }]}>
        {(['new', 'done', 'all'] as Filter[]).map((f) => (
          <Pressable
            key={f}
            testID={`inbox-filter-${f}`}
            onPress={() => {
              light();
              setFilter(f);
            }}
            style={[styles.segmentItem, filter === f && { backgroundColor: t.backgroundElement }]}>
            <Txt variant="bodyBold" muted={filter !== f}>
              {f === 'new' ? 'New' : f === 'done' ? 'Done' : 'All'} ({counts[f]})
            </Txt>
          </Pressable>
        ))}
      </View>

      <ErrorNote error={inbox.error} />
      {list.length === 0 && <Txt muted>{filter === 'new' ? 'All caught up 🎉' : 'Nothing here yet.'}</Txt>}

      {list.map((f) => {
        const who = f.profile?.display_name || f.profile?.email || 'Someone';
        const day = f.created_at ? formatDayLabel(toDateKey(new Date(f.created_at))) : '';
        return (
          <Card key={f.id} style={[{ gap: Spacing.two }, f.status === 'done' && { opacity: 0.65 }]}>
            <View testID="inbox-item" style={styles.row}>
              <View style={[styles.kind, { backgroundColor: t.backgroundSelected }]}>
                <Txt variant="caption">{f.kind === 'bug' ? '🐞 Bug' : '💡 Idea'}</Txt>
              </View>
              <Txt variant="small" muted style={{ flex: 1 }} numberOfLines={1}>
                {who} · {day} {formatTimeOfDay(f.created_at)}
              </Txt>
            </View>
            <Txt selectable>{f.message}</Txt>
            {(f.profile?.email || f.context) && (
              <Txt variant="small" muted selectable>
                {[f.profile?.email, f.context].filter(Boolean).join(' · ')}
              </Txt>
            )}
            <View style={styles.row}>
              <Button
                label={f.status === 'new' ? 'Mark done' : 'Reopen'}
                icon={f.status === 'new' ? '✅' : '↩️'}
                kind="secondary"
                onPress={() => {
                  light();
                  setStatus.mutate({ id: f.id, status: f.status === 'new' ? 'done' : 'new' }, { onError });
                }}
                style={{ flex: 1 }}
                testID="inbox-toggle"
              />
              <Button label="Delete" kind="ghost" onPress={() => remove(f)} testID="inbox-delete" />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: Radius.pill, padding: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: Radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  kind: { paddingVertical: 4, paddingHorizontal: Spacing.two, borderRadius: Radius.pill },
});
