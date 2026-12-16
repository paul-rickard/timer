import type { TimeEntry } from './types';

/**
 * Distinct notes recently used for a task, newest first.
 * Case-insensitive duplicates collapse to the most recent spelling.
 */
export function recentNotes(entries: TimeEntry[], taskId: string, limit = 6, excludeId?: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const sorted = [...entries].sort((a, b) => b.started_at.localeCompare(a.started_at));
  for (const e of sorted) {
    if (e.task_type_id !== taskId || e.id === excludeId) continue;
    const note = e.note?.trim();
    if (!note) continue;
    const key = note.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(note);
    if (out.length >= limit) break;
  }
  return out;
}

/** Below this, a stopped entry is probably a mis-tap: the sheet suggests deleting it. */
export const ASK_NOTE_MIN_SECONDS = 60;
