import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { NoteChips } from '@/components/note-chips';
import { ProjectChips, ProjectNoteInput } from '@/components/project-tags';
import { Definition } from '@/components/task-info-sheet';
import { TimeField } from '@/components/time-field';
import { Button, Card, ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { Fonts, Radius, readableOn, Spacing, withAlpha } from '@/constants/theme';
import { SpookyContext, useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useDayEntries, useDeleteEntry, useEntry, useRecentEntries, useSaveEntry, useTaskTypes } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { light, success, warn } from '@/lib/haptics';
import { recentNotes } from '@/lib/notes';
import { addTag, noteTags } from '@/lib/projects';
import { combineDateTime, combineEndTime, formatDayLabel, formatDuration, formatTimeOfDay, toDateKey } from '@/lib/time';
import type { TimeEntry } from '@/lib/types';

function nowHHMM(offsetMin = 0) {
  const d = new Date(Date.now() + offsetMin * 60_000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Default times for a new entry on a past day: right after the day's last entry, else 09:00. */
function pastDefaults(dayEntries: TimeEntry[]) {
  const ends = dayEntries.filter((e) => e.ended_at).map((e) => e.ended_at!).sort();
  const last = ends.at(-1);
  const start = last ? formatTimeOfDay(last) : '09:00';
  if (start === '00:00' && last) return { start: '23:00', end: '00:00' };
  const [h, m] = start.split(':').map(Number);
  const end = h >= 23 ? '00:00' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return { start, end };
}

export default function EntryEditor() {
  const params = useLocalSearchParams<{ id: string; date?: string; task?: string }>();
  const isNew = params.id === 'new';
  const entry = useEntry(isNew ? undefined : params.id);
  const tasks = useTaskTypes();
  const today = toDateKey();
  const date = entry.data?.work_date ?? params.date ?? today;
  const dayEntries = useDayEntries(date);
  const past = date < today;

  if ((!isNew && entry.isLoading) || tasks.isLoading || (isNew && past && dayEntries.isLoading)) return <Loading />;

  const e = entry.data;
  const defaults = past ? pastDefaults(dayEntries.data ?? []) : { start: nowHHMM(-30), end: nowHHMM() };
  return (
    <SpookyContext value={past}>
      <EntryForm
        key={e?.id ?? 'new'}
        id={isNew ? undefined : params.id}
        date={date}
        initial={{
          taskId: e?.task_type_id ?? params.task ?? tasks.data?.[0]?.id ?? null,
          start: e ? formatTimeOfDay(e.started_at) : defaults.start,
          end: e?.ended_at ? formatTimeOfDay(e.ended_at) : defaults.end,
          note: e?.note ?? '',
        }}
        loadError={entry.error ?? tasks.error}
      />
    </SpookyContext>
  );
}

function EntryForm({
  id,
  date,
  initial,
  loadError,
}: {
  id: string | undefined;
  date: string;
  initial: { taskId: string | null; start: string; end: string; note: string };
  loadError: unknown;
}) {
  const t = useTheme();
  const isNew = !id;
  const tasks = useTaskTypes();
  const allTasks = useAllTaskTypes();
  const save = useSaveEntry();
  const del = useDeleteEntry();
  const recent = useRecentEntries();

  const [taskId, setTaskId] = useState(initial.taskId);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [note, setNote] = useState(initial.note);
  const [error, setError] = useState<string | null>(null);

  const startIso = combineDateTime(date, start);
  const endIso = combineEndTime(date, end);
  const seconds = (Date.parse(endIso) - Date.parse(startIso)) / 1000;

  const onSave = async () => {
    setError(null);
    if (!taskId) return setError('Pick a task');
    if (seconds <= 0) return setError('End time must be after start time');
    if (Date.parse(endIso) > Date.now() + 60_000) return setError('End time can’t be in the future');
    try {
      await save.mutateAsync({
        id,
        task_type_id: taskId,
        work_date: date,
        started_at: startIso,
        ended_at: endIso,
        note: note.trim() || null,
      });
      success();
      router.back();
    } catch (e) {
      warn();
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onDelete = async () => {
    if (!(await confirm('Delete this entry?', 'This can’t be undone.', 'Delete', true))) return;
    try {
      await del.mutateAsync(id!);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // Tasks for my role, plus the entry's own task if it came from another role (or was retired).
  const roleTasks = tasks.data ?? [];
  const original = allTasks.data?.find((x) => x.id === initial.taskId);
  const taskList = original && !roleTasks.some((x) => x.id === original.id) ? [original, ...roleTasks] : roleTasks;
  const selectedTask = taskList.find((x) => x.id === taskId);

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: isNew ? 'Add time' : 'Edit time',
          ...(t.spooky && {
            headerStyle: { backgroundColor: t.backgroundElement },
            headerTintColor: t.text,
            title: isNew ? '👻 Add time' : '👻 Edit time',
          }),
        }}
      />
      <Txt variant="caption" muted>
        {t.spooky ? '🦇 Back in time · ' : ''}
        {formatDayLabel(date)}
      </Txt>

      <Txt variant="heading">Task</Txt>
      <View style={styles.chips}>
        {taskList.map((task) => {
          const selected = task.id === taskId;
          return (
            <Pressable
              key={task.id}
              testID={`pick-${task.name}`}
              onPress={() => {
                light();
                setTaskId(task.id);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? task.color : withAlpha(task.color, 0.14),
                  borderColor: selected ? task.color : 'transparent',
                },
              ]}>
              <Txt variant="small" color={selected ? readableOn(task.color) : t.text}>
                {task.emoji} {task.name}
              </Txt>
            </Pressable>
          );
        })}
      </View>

      {selectedTask && (
        <Card style={{ gap: Spacing.one }}>
          <Txt variant="caption" muted>
            {selectedTask.emoji} What belongs in {selectedTask.name}
          </Txt>
          <Definition text={selectedTask.description} />
        </Card>
      )}

      <Card style={styles.times}>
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
          <Txt variant="heading" color={seconds > 0 ? t.text : t.danger}>
            {seconds > 0 ? formatDuration(seconds) : '—'}
          </Txt>
        </View>
      </Card>

      <Txt variant="heading">Note</Txt>
      {selectedTask?.project_based && <ProjectChips note={note} onChange={setNote} />}
      <ProjectNoteInput
        testID="note-input"
        value={note}
        onChangeText={setNote}
        placeholder="Optional: what were you working on? Type # for a project"
        placeholderTextColor={t.textSecondary}
        multiline
        style={[
          styles.note,
          { backgroundColor: t.backgroundElement, borderColor: t.border, color: t.text, fontFamily: Fonts.rounded },
        ]}
      />

      {taskId && (
        <NoteChips
          notes={recentNotes(recent.data ?? [], taskId, 6, id).filter((n) => n !== note.trim())}
          color={selectedTask?.color}
          onPick={(n) => setNote(noteTags(note).reduce(addTag, n))}
        />
      )}

      <ErrorNote error={error ?? loadError} />
      <Button label={isNew ? 'Add entry' : 'Save changes'} icon="💾" onPress={onSave} loading={save.isPending} testID="save-entry" />
      {!isNew && <Button label="Delete entry" kind="ghost" onPress={onDelete} loading={del.isPending} testID="delete-entry" />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three, borderRadius: Radius.pill, borderWidth: 2 },
  times: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, flexWrap: 'wrap' },
  timeCol: { gap: Spacing.one },
  note: { minHeight: 90, borderRadius: Radius.md, borderWidth: 1, padding: Spacing.three, fontSize: 16, textAlignVertical: 'top' },
});
