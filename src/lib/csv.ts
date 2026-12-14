import { entrySeconds, formatTimeOfDay, toHours } from './time';
import type { Profile, TaskType, TimeEntry } from './types';

function cell(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

/** One row per time entry, suitable for payroll/spreadsheets. */
export function entriesCsv(entries: TimeEntry[], tasks: TaskType[], profiles: Profile[]): string {
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const sorted = [...entries].sort(
    (a, b) => a.work_date.localeCompare(b.work_date) || a.user_id.localeCompare(b.user_id) || a.started_at.localeCompare(b.started_at),
  );
  const header = ['Date', 'Person', 'Email', 'Task', 'Start', 'End', 'Hours', 'Note'];
  return toCsv([
    header,
    ...sorted.map((e) => {
      const p = profileById.get(e.user_id);
      return [
        e.work_date,
        p?.display_name ?? '',
        p?.email ?? '',
        taskById.get(e.task_type_id)?.name ?? 'Unknown',
        formatTimeOfDay(e.started_at),
        e.ended_at ? formatTimeOfDay(e.ended_at) : '',
        toHours(entrySeconds(e)),
        e.note ?? '',
      ];
    }),
  ]);
}
