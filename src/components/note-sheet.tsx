import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, MaxContentWidth, Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useDeleteEntry, useRecentEntries, useSetNote } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { success } from '@/lib/haptics';
import { ASK_NOTE_MIN_SECONDS, recentNotes } from '@/lib/notes';
import { addTag, noteTags } from '@/lib/projects';
import { formatDuration } from '@/lib/time';
import type { TaskType } from '@/lib/types';

import { NoteChips } from './note-chips';
import { ProjectChips, ProjectNoteInput } from './project-tags';
import { Button, Txt } from './ui';

export type JustStopped = { entryId: string; task: TaskType; seconds: number; note: string | null };

/**
 * After a timer stops: "What was it?" Optional, with recent notes to pick from.
 * Under a minute it was probably a mis-tap, so offer to delete it instead.
 */
export function NoteSheet({ stopped, onClose }: { stopped: JustStopped | null; onClose: () => void }) {
  return (
    <Modal visible={stopped != null} transparent animationType="fade" onRequestClose={onClose}>
      {stopped &&
        (stopped.seconds < ASK_NOTE_MIN_SECONDS ? (
          <ShortSheetBody key={stopped.entryId} stopped={stopped} onClose={onClose} />
        ) : (
          <NoteSheetBody key={stopped.entryId} stopped={stopped} onClose={onClose} />
        ))}
    </Modal>
  );
}

function ShortSheetBody({ stopped, onClose }: { stopped: JustStopped; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const del = useDeleteEntry();

  const remove = () => {
    onClose();
    success();
    del.mutate(stopped.entryId, {
      onError: (e) => notify('Couldn’t delete it', e instanceof Error ? e.message : String(e)),
    });
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Keep it" />
      <Animated.View
        entering={SlideInDown.springify().damping(18)}
        testID="short-sheet"
        style={[styles.sheet, { backgroundColor: t.backgroundElement, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={[styles.handle, { backgroundColor: t.border }]} />
        <View style={styles.header}>
          <View style={[styles.bubble, { backgroundColor: withAlpha(stopped.task.color, 0.18) }]}>
            <Txt style={styles.emoji}>{stopped.task.emoji}</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" muted>
              That was quick: {stopped.seconds < 1 ? 'under a second' : formatDuration(stopped.seconds)}
            </Txt>
            <Txt variant="heading" numberOfLines={2}>
              {stopped.task.name}
            </Txt>
          </View>
        </View>
        <Txt variant="bodyBold">Delete it? <Txt muted>Handy if it was a mis-tap.</Txt></Txt>
        <View style={styles.row}>
          <Button label="Delete it" icon="🗑️" kind="danger" onPress={remove} style={{ flex: 1 }} testID="short-delete" />
          <Button label="Keep it" kind="ghost" onPress={onClose} testID="short-keep" />
        </View>
      </Animated.View>
    </View>
  );
}

function NoteSheetBody({ stopped, onClose }: { stopped: JustStopped; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const recent = useRecentEntries();
  const setNote = useSetNote();
  const [text, setText] = useState(stopped.note ?? '');
  const notes = recentNotes(recent.data ?? [], stopped.task.id, 6, stopped.entryId);

  const save = (note: string) => {
    const value = note.trim() || null;
    onClose();
    if (value === (stopped.note ?? null)) return;
    success();
    // Close straight away; the save finishes in the background.
    setNote.mutate(
      { id: stopped.entryId, note: value },
      { onError: (e) => notify('Couldn’t save the note', e instanceof Error ? e.message : String(e)) },
    );
  };

  return (
    <KeyboardAvoidingView style={StyleSheet.absoluteFill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Skip" />
      <Animated.View
        entering={SlideInDown.springify().damping(18)}
        testID="note-sheet"
        style={[styles.sheet, { backgroundColor: t.backgroundElement, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={[styles.handle, { backgroundColor: t.border }]} />
        <View style={styles.header}>
          <View style={[styles.bubble, { backgroundColor: withAlpha(stopped.task.color, 0.18) }]}>
            <Txt style={styles.emoji}>{stopped.task.emoji}</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" muted>
              Nice! {formatDuration(stopped.seconds)} logged
            </Txt>
            <Txt variant="heading" numberOfLines={2}>
              {stopped.task.name}
            </Txt>
          </View>
        </View>

        <ScrollView
          style={{ flexGrow: 0, maxHeight: 360 }}
          contentContainerStyle={{ gap: Spacing.three }}
          keyboardShouldPersistTaps="handled">
          {stopped.task.project_based && (
            <>
              <Txt variant="bodyBold">Which project? <Txt muted>(optional)</Txt></Txt>
              <ProjectChips note={text} onChange={setText} />
            </>
          )}
          <Txt variant="bodyBold">What was it? <Txt muted>(optional)</Txt></Txt>
          {/* A recent note keeps any projects already picked. */}
          <NoteChips notes={notes} color={stopped.task.color} onPick={(n) => save(noteTags(text).reduce(addTag, n))} />
        </ScrollView>
        <ProjectNoteInput
          testID="note-sheet-input"
          value={text}
          onChangeText={setText}
          placeholder={notes.length ? 'Or type something new… (# for a project)' : 'e.g. Vendor call #SYD5-Fitout'}
          placeholderTextColor={t.textSecondary}
          returnKeyType="done"
          onSubmitEditing={() => save(text)}
          style={[
            styles.input,
            { backgroundColor: t.backgroundSelected, borderColor: t.border, color: t.text, fontFamily: Fonts.rounded },
          ]}
        />
        <View style={styles.row}>
          <Button label="Save" icon="📝" onPress={() => save(text)} disabled={!text.trim()} style={{ flex: 1 }} testID="note-save" />
          <Button label="Skip" kind="ghost" onPress={onClose} testID="note-skip" />
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,8,30,0.45)' },
  sheet: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.four,
    paddingTop: Spacing.two,
    gap: Spacing.three,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  bubble: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24, lineHeight: 30 },
  input: { borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: Spacing.three, paddingVertical: Spacing.three, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
