import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, ErrorNote, Screen, Txt } from '@/components/ui';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMyFeedback, useSendFeedback } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { light, success } from '@/lib/haptics';
import type { FeedbackKind } from '@/lib/types';

const KINDS: { kind: FeedbackKind; label: string; hint: string }[] = [
  { kind: 'idea', label: '💡 Idea', hint: 'What would make the app better for you?' },
  { kind: 'bug', label: '🐞 Bug', hint: 'What happened, and what did you expect? Steps help a lot.' },
];

const MAX_FEEDBACK = 2000;

/** Send an idea or bug report; it lands in the admins' feedback inbox. */
export default function FeedbackScreen() {
  const t = useTheme();
  const send = useSendFeedback();
  const mine = useMyFeedback();
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [message, setMessage] = useState('');
  const hint = KINDS.find((k) => k.kind === kind)!.hint;

  const submit = async () => {
    const text = message.trim();
    if (!text) return;
    const context = `${Platform.OS} · v${Constants.expoConfig?.version ?? '?'}`;
    try {
      await send.mutateAsync({ kind, message: text, context });
      success();
      setMessage('');
      notify('Thanks! 🙌', kind === 'bug' ? 'Bug reported. The admins will take a look.' : 'Idea sent to the admins.');
      if (router.canGoBack()) router.back();
    } catch (e) {
      notify('Couldn’t send it', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <Txt variant="title">Feedback 💬</Txt>
      <Txt muted>Ask for a feature or report a bug. It goes straight to the app’s admins.</Txt>

      <View style={[styles.segment, { backgroundColor: t.backgroundSelected }]}>
        {KINDS.map((k) => (
          <Pressable
            key={k.kind}
            testID={`feedback-kind-${k.kind}`}
            onPress={() => {
              light();
              setKind(k.kind);
            }}
            style={[styles.segmentItem, kind === k.kind && { backgroundColor: t.backgroundElement }]}>
            <Txt variant="bodyBold" muted={kind !== k.kind}>
              {k.label}
            </Txt>
          </Pressable>
        ))}
      </View>

      <TextInput
        testID="feedback-input"
        value={message}
        onChangeText={setMessage}
        placeholder={hint}
        placeholderTextColor={t.textSecondary}
        multiline
        maxLength={MAX_FEEDBACK}
        textAlignVertical="top"
        style={[
          styles.input,
          { backgroundColor: t.backgroundElement, borderColor: t.border, color: t.text, fontFamily: Fonts.rounded },
        ]}
      />
      <Button
        label={send.isPending ? 'Sending…' : kind === 'bug' ? 'Report bug' : 'Send idea'}
        icon="📨"
        onPress={submit}
        disabled={!message.trim() || send.isPending}
        testID="feedback-send"
      />

      <ErrorNote error={mine.error} />
      {(mine.data?.length ?? 0) > 0 && (
        <Card style={{ gap: Spacing.two }}>
          <Txt variant="caption" muted>
            You’ve sent
          </Txt>
          {mine.data!.map((f) => (
            <View key={f.id} style={styles.sentRow} testID="my-feedback">
              <Txt>{f.kind === 'bug' ? '🐞' : '💡'}</Txt>
              <Txt variant="small" style={{ flex: 1 }} numberOfLines={2}>
                {f.message}
              </Txt>
              <Txt variant="caption" muted={f.status === 'new'}>
                {f.status === 'done' ? '✅ Done' : 'Sent'}
              </Txt>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: Radius.pill, padding: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: Radius.pill },
  input: { minHeight: 140, borderWidth: 1.5, borderRadius: Radius.md, padding: Spacing.three, fontSize: 16 },
  sentRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
