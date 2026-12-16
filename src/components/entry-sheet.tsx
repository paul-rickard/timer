import { type ComponentRef, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, MaxContentWidth, Radius, readableOn, Spacing, withAlpha } from '@/constants/theme';
import { sheetEnter } from '@/constants/motion';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useDeleteEntry, useRecentEntries, useSaveEntry, useTaskTypes } from '@/lib/api';
import { confirm, notify } from '@/lib/confirm';
import { light, success, warn } from '@/lib/haptics';
import { ASK_NOTE_MIN_SECONDS, recentNotes } from '@/lib/notes';
import { addTag, noteTags } from '@/lib/projects';
import { combineDateTime, combineEndTime, formatDayLabel, formatDuration, formatTimeOfDay, toDateKey } from '@/lib/time';
import type { TaskType, TimeEntry } from '@/lib/types';

import { NoteChips } from './note-chips';
import { ProjectChips, ProjectNoteInput } from './project-tags';
import { Definition } from './task-info-sheet';
import { TimeField } from './time-field';
import { Button, Txt } from './ui';

/** What the sheet is for. */
export type EntryRequest =
  /** A timer just stopped (or was switched away from): keep it or not, then fill in the details. */
  | { kind: 'stopped'; entry: TimeEntry; endedAt: string; seconds: number }
  /** Fix an existing entry. */
  | { kind: 'edit'; entry: TimeEntry }
  /** Add time by hand. */
  | { kind: 'new'; date: string; taskId: string | null; start: string; end: string };

const requestKey = (r: EntryRequest) => (r.kind === 'new' ? `new-${r.date}-${r.taskId}` : `${r.kind}-${r.entry.id}`);

/**
 * The one place time gets edited: after stopping a timer, tapping a timeline entry, or adding time.
 * Stopping asks "keep it?" first (delete is the default under a minute), then shows the details.
 */
export function EntrySheet({ request, onClose }: { request: EntryRequest | null; onClose: () => void }) {
  return (
    <Modal visible={request != null} transparent animationType="fade" onRequestClose={onClose}>
      {request && <SheetBody key={requestKey(request)} request={request} onClose={onClose} />}
    </Modal>
  );
}

function SheetBody({ request, onClose }: { request: EntryRequest; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { height: windowHeight } = useWindowDimensions();
  const allTasks = useAllTaskTypes();
  const [stage, setStage] = useState<'decide' | 'details'>(request.kind === 'stopped' ? 'decide' : 'details');
  const taskOf = (id: string | null) => (id ? allTasks.data?.find((x) => x.id === id) : undefined);

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Tapping outside keeps the entry as it is. */}
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        entering={sheetEnter()}
        testID="entry-sheet"
        style={[
          styles.sheet,
          {
            backgroundColor: t.backgroundElement,
            // Sit on top of the keyboard, and shrink so the top stays on screen.
            bottom: keyboard,
            paddingBottom: (keyboard ? 0 : insets.bottom) + Spacing.three,
            maxHeight: windowHeight - keyboard - insets.top - Spacing.three,
          },
        ]}>
        <View style={[styles.handle, { backgroundColor: t.border }]} />
        {stage === 'decide' && request.kind === 'stopped' ? (
          <Decide request={request} task={taskOf(request.entry.task_type_id)} onKeep={() => setStage('details')} onClose={onClose} />
        ) : (
          <Details request={request} onClose={onClose} />
        )}
      </Animated.View>
    </View>
  );
}

function TaskHeader({ task, caption }: { task: TaskType | undefined; caption: string }) {
  const color = task?.color ?? '#999';
  return (
    <View style={styles.header}>
      <View style={[styles.bubble, { backgroundColor: withAlpha(color, 0.18) }]}>
        <Txt style={styles.emoji}>{task?.emoji ?? '⏱️'}</Txt>
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="caption" muted>
          {caption}
        </Txt>
        <Txt variant="heading" numberOfLines={2}>
          {task?.name ?? 'Pick a task'}
        </Txt>
      </View>
    </View>
  );
}

/** Step 1 after a stop: keep it (the default) or delete it (the default when it was a quick mis-tap). */
function Decide({
  request,
  task,
  onKeep,
  onClose,
}: {
  request: Extract<EntryRequest, { kind: 'stopped' }>;
  task: TaskType | undefined;
  onKeep: () => void;
  onClose: () => void;
}) {
  const del = useDeleteEntry();
  const quick = request.seconds < ASK_NOTE_MIN_SECONDS;

  const remove = () => {
    onClose();
    success();
    del.mutate(request.entry.id, {
      onError: (e) => notify('Couldn’t delete it', e instanceof Error ? e.message : String(e)),
    });
  };
  const keep = () => {
    light();
    onKeep();
  };

  return (
    <View style={{ gap: Spacing.three }} testID={quick ? 'decide-quick' : 'decide'}>
      <TaskHeader
        task={task}
        caption={
          quick
            ? `That was quick: ${request.seconds < 1 ? 'under a second' : formatDuration(request.seconds)}`
            : `Nice! ${formatDuration(request.seconds)} logged`
        }
      />
      {quick ? (
        <>
          <Txt variant="bodyBold">
            Delete it? <Txt muted>Handy if it was a mis-tap.</Txt>
          </Txt>
          <View style={styles.row}>
            <Button label="Delete it" icon="🗑️" kind="danger" onPress={remove} style={{ flex: 1 }} testID="discard-entry" />
            <Button label="Keep it" kind="secondary" onPress={keep} testID="keep-entry" />
          </View>
        </>
      ) : (
        <>
          <Txt variant="bodyBold">
            Keep this time? <Txt muted>Next you can add a project or note.</Txt>
          </Txt>
          <View style={styles.row}>
            <Button label="Keep it" icon="✅" onPress={keep} style={{ flex: 1 }} testID="keep-entry" />
            <Button label="Delete" kind="ghost" onPress={remove} testID="discard-entry" />
          </View>
        </>
      )}
    </View>
  );
}

/** Step 2 (or the whole sheet when editing/adding): task, times, project and note. */
function Details({ request, onClose }: { request: EntryRequest; onClose: () => void }) {
  const t = useTheme();
  const roleTasks = useTaskTypes();
  const allTasks = useAllTaskTypes();
  const recent = useRecentEntries();
  const save = useSaveEntry();
  const del = useDeleteEntry();

  const entry = request.kind === 'new' ? null : request.entry;
  const date = request.kind === 'new' ? request.date : request.entry.work_date;
  // Stored times, so an untouched field keeps its seconds. A just-stopped entry ends at the tap.
  const origStart = entry?.started_at ?? null;
  const origEnd = request.kind === 'stopped' ? request.endedAt : (entry?.ended_at ?? null);
  const initial = {
    taskId: request.kind === 'new' ? (request.taskId ?? roleTasks.data?.[0]?.id ?? null) : request.entry.task_type_id,
    start: origStart ? formatTimeOfDay(origStart) : (request as { start: string }).start,
    end: origEnd ? formatTimeOfDay(origEnd) : (request as { end: string }).end,
  };

  const [taskId, setTaskId] = useState(initial.taskId);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [note, setNote] = useState(entry?.note ?? '');
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [noteFocused, setNoteFocused] = useState(false);
  // The note is last: keep it (and its # suggestions) in view above the keyboard.
  const showNote = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);

  // Tasks for my role, plus the entry's own task if it's from another role (or retired).
  const mine = roleTasks.data ?? [];
  const original = allTasks.data?.find((x) => x.id === entry?.task_type_id);
  const taskList = original && !mine.some((x) => x.id === original.id) ? [original, ...mine] : mine;
  const task = allTasks.data?.find((x) => x.id === taskId) ?? taskList.find((x) => x.id === taskId);

  const startChanged = !origStart || start !== initial.start;
  const endChanged = !origEnd || end !== initial.end;
  const startIso = startChanged ? combineDateTime(date, start) : origStart!;
  const endIso = endChanged ? combineEndTime(date, end) : origEnd!;
  const seconds = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 1000);

  const title =
    request.kind === 'stopped' ? 'Add the details' : request.kind === 'edit' ? 'Edit time' : 'Add time';
  const today = toDateKey();

  const onSave = async () => {
    setError(null);
    if (!taskId) return setError('Pick a task');
    if (seconds <= 0) return setError('End time must be after start time');
    if (endChanged && Date.parse(endIso) > Date.now() + 60_000) return setError('End time can’t be in the future');
    try {
      await save.mutateAsync({
        id: entry?.id,
        task_type_id: taskId,
        work_date: date,
        note: note.trim() || null,
        ...(startChanged && { started_at: startIso }),
        ...(endChanged && { ended_at: endIso }),
      });
      success();
      onClose();
    } catch (e) {
      warn();
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onDelete = async () => {
    if (!entry) return;
    if (!(await confirm('Delete this entry?', 'This can’t be undone.', 'Delete', true))) return;
    try {
      await del.mutateAsync(entry.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Animated.View entering={FadeIn} style={{ flexShrink: 1 }} testID="entry-details">
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => noteFocused && showNote()}
        onLayout={() => noteFocused && showNote()}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: Spacing.three }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <TaskHeader
          task={task}
          caption={`${t.spooky ? '👻 ' : ''}${title} · ${formatDayLabel(date, today)}`}
        />

        {/* Task: a dropdown, not tiles */}
        <View style={{ gap: Spacing.one }}>
          <Txt variant="caption" muted>
            Task
          </Txt>
          <Pressable
            testID="task-select"
            accessibilityRole="button"
            accessibilityLabel={`Task: ${task?.name ?? 'none'}. Change`}
            onPress={() => {
              light();
              setPicking((p) => !p);
            }}
            style={[styles.select, { backgroundColor: t.backgroundSelected, borderColor: picking ? t.primary : t.border }]}>
            <Txt variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
              {task ? `${task.emoji} ${task.name}` : 'Pick a task'}
            </Txt>
            <Txt muted>{picking ? '▴' : '▾'}</Txt>
          </Pressable>
          {picking && (
            <View style={[styles.options, { borderColor: t.border, backgroundColor: t.background }]} testID="task-options">
              <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {taskList.map((x) => {
                  const on = x.id === taskId;
                  return (
                    <Pressable
                      key={x.id}
                      testID={`task-option-${x.name}`}
                      onPress={() => {
                        light();
                        setTaskId(x.id);
                        setPicking(false);
                      }}
                      style={({ pressed, hovered }) => [
                        styles.option,
                        {
                          backgroundColor: on ? x.color : pressed || hovered ? t.backgroundSelected : 'transparent',
                        },
                      ]}>
                      <Txt variant="small" color={on ? readableOn(x.color) : t.text} numberOfLines={1}>
                        {x.emoji} {x.name}
                        {x.project_based ? '  🏷️' : ''}
                      </Txt>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}
          {picking && task?.description ? <Definition text={task.description} /> : null}
        </View>

        {/* Times */}
        <View style={[styles.times, { backgroundColor: t.background, borderColor: t.border }]}>
          <View style={styles.timeCol}>
            <Txt variant="caption" muted>
              Start
            </Txt>
            <TimeField value={start} onChange={setStart} testID="start-time" />
          </View>
          <Txt variant="heading" muted>
            →
          </Txt>
          <View style={styles.timeCol}>
            <Txt variant="caption" muted>
              End
            </Txt>
            <TimeField value={end} onChange={setEnd} testID="end-time" />
          </View>
          <View style={[styles.timeCol, { alignItems: 'flex-end', flex: 1 }]}>
            <Txt variant="caption" muted>
              Duration
            </Txt>
            <Txt variant="heading" color={seconds > 0 ? t.text : t.danger} testID="entry-duration">
              {seconds > 0 ? formatDuration(seconds) : '—'}
            </Txt>
          </View>
        </View>

        {task?.project_based && (
          <>
            <Txt variant="bodyBold">
              Which project? <Txt muted>(optional)</Txt>
            </Txt>
            <ProjectChips note={note} onChange={setNote} />
          </>
        )}

        <Txt variant="bodyBold">
          What was it? <Txt muted>(optional)</Txt>
        </Txt>
        {taskId && (
          <NoteChips
            notes={recentNotes(recent.data ?? [], taskId, 6, entry?.id).filter((n) => n !== note.trim())}
            color={task?.color}
            // A recent note keeps any projects already picked.
            onPick={(n) => setNote(noteTags(note).reduce(addTag, n))}
          />
        )}
        <ProjectNoteInput
          testID="note-input"
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Vendor call · type # for a project"
          onFocus={() => {
            setNoteFocused(true);
            showNote();
          }}
          onBlur={() => setNoteFocused(false)}
          placeholderTextColor={t.textSecondary}
          multiline
          style={[
            styles.note,
            { backgroundColor: t.backgroundSelected, borderColor: t.border, color: t.text, fontFamily: Fonts.rounded },
          ]}
        />
      </ScrollView>

      <View style={{ gap: Spacing.two, paddingTop: Spacing.three }}>
        {!!error && (
          <Txt variant="small" color={t.danger} testID="entry-error">
            {error}
          </Txt>
        )}
        <View style={styles.row}>
          <Button
            label={request.kind === 'new' ? 'Add entry' : 'Save'}
            icon="💾"
            onPress={onSave}
            loading={save.isPending}
            style={{ flex: 1 }}
            testID="save-entry"
          />
          {entry ? (
            <Button label="Delete" kind="ghost" onPress={onDelete} loading={del.isPending} testID="delete-entry" />
          ) : (
            <Button label="Cancel" kind="ghost" onPress={onClose} testID="cancel-entry" />
          )}
        </View>
      </View>
    </Animated.View>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  options: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  option: { paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  times: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  timeCol: { gap: Spacing.one },
  note: { minHeight: 70, borderRadius: Radius.md, borderWidth: 1.5, padding: Spacing.three, fontSize: 16, textAlignVertical: 'top' },
});
