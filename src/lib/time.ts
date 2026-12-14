import type { TimeEntry } from './types';

/** Local calendar date as YYYY-MM-DD. */
export function toDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parse YYYY-MM-DD as a local date at midnight. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}

/** Seconds an entry has run (running entries count up to `now`). */
export function entrySeconds(entry: Pick<TimeEntry, 'started_at' | 'ended_at'>, now = Date.now()): number {
  const start = Date.parse(entry.started_at);
  const end = entry.ended_at ? Date.parse(entry.ended_at) : now;
  return Math.max(0, Math.floor((end - start) / 1000));
}

export function totalSeconds(entries: Pick<TimeEntry, 'started_at' | 'ended_at'>[], now = Date.now()): number {
  return entries.reduce((sum, e) => sum + entrySeconds(e, now), 0);
}

/** Seconds per task type, in first-seen order. */
export function secondsByTask(entries: TimeEntry[], now = Date.now()): Map<string, number> {
  const map = new Map<string, number>();
  for (const e of entries) map.set(e.task_type_id, (map.get(e.task_type_id) ?? 0) + entrySeconds(e, now));
  return map;
}

/** 01:02:03 */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

/** 1h 05m / 12m / 45s */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** Decimal hours, e.g. 1.75 */
export function toHours(seconds: number): number {
  return Math.round((seconds / 3600) * 100) / 100;
}

export function formatTimeOfDay(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDayLabel(key: string, today = toDateKey()): string {
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  return fromDateKey(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** IDs of entries whose time ranges overlap another entry. */
export function findOverlaps(entries: Pick<TimeEntry, 'id' | 'started_at' | 'ended_at'>[], now = Date.now()): Set<string> {
  const ranges = entries
    .map((e) => ({ id: e.id, start: Date.parse(e.started_at), end: e.ended_at ? Date.parse(e.ended_at) : now }))
    .sort((a, b) => a.start - b.start);
  const out = new Set<string>();
  let latest: { id: string; end: number } | null = null;
  for (const r of ranges) {
    if (latest && r.start < latest.end) {
      out.add(r.id);
      out.add(latest.id);
    }
    if (!latest || r.end > latest.end) latest = { id: r.id, end: r.end };
  }
  return out;
}

const isWeekend = (key: string) => [0, 6].includes(fromDateKey(key).getDay());

/**
 * Consecutive working days (Mon–Fri) submitted, counting back from today.
 * Today doesn't break the streak if it isn't submitted yet.
 */
export function submitStreak(submittedDates: string[], today = toDateKey()): number {
  const set = new Set(submittedDates);
  let streak = 0;
  let day = today;
  if (!set.has(day)) day = addDays(day, -1);
  for (let i = 0; i < 366; i++) {
    if (isWeekend(day)) {
      day = addDays(day, -1);
      continue;
    }
    if (!set.has(day)) break;
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

/** Combine a date key with HH:MM into an ISO timestamp (local time). */
export function combineDateTime(dateKey: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromDateKey(dateKey);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
