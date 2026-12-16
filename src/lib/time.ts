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

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const dow = (fromDateKey(key).getDay() + 6) % 7;
  return addDays(key, -dow);
}

/** First day of the month containing `key`. */
export function monthStart(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

export type DateRange = { id: string; label: string; from: string; to: string };

/** Ready-made ranges for "download my time". Current periods run up to today. */
export function exportRanges(today = toDateKey()): DateRange[] {
  const thisWeek = weekStart(today);
  const thisMonth = monthStart(today);
  return [
    { id: 'this-week', label: 'This week', from: thisWeek, to: today },
    { id: 'last-week', label: 'Last week', from: addDays(thisWeek, -7), to: addDays(thisWeek, -1) },
    { id: 'this-month', label: 'This month', from: thisMonth, to: today },
    { id: 'last-month', label: 'Last month', from: monthStart(addDays(thisMonth, -1)), to: addDays(thisMonth, -1) },
  ];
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
 * Consecutive working days (Mon–Fri) with time logged, counting back from today.
 * Today doesn't break the streak if nothing is logged yet.
 */
export function loggedStreak(loggedDates: string[], today = toDateKey()): number {
  const set = new Set(loggedDates);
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

/** Epoch ms of the local midnight that ends `dateKey`. */
export function endOfDay(dateKey: string): number {
  return fromDateKey(addDays(dateKey, 1)).getTime();
}

/** How long a running timer may go without a heartbeat before we ask (web: the tab heartbeats while open). */
export const IDLE_LIMIT_MS = 5 * 60_000;
/** Native apps can't heartbeat in the background, so allow a long meeting with the phone locked. */
export const NATIVE_IDLE_LIMIT_MS = 3 * 60 * 60_000;
/** Heartbeats within this long before midnight count as "the app was open at midnight". */
export const MIDNIGHT_GRACE_MS = 3 * 60_000;

export type RunningCheck =
  | { kind: 'ok' }
  /** The app was open at midnight: stop at midnight without asking. */
  | { kind: 'midnight'; stopAt: number }
  /** Nobody was watching: ask the user when they really stopped. */
  | { kind: 'ask'; lastSeen: number; latest: number; crossedMidnight: boolean };

/**
 * Decide what to do with a running timer.
 * `idleLimitMs` is how long without a heartbeat counts as "nobody was watching" (null = never).
 */
export function checkRunning(
  entry: Pick<TimeEntry, 'started_at' | 'work_date' | 'last_seen_at'>,
  now: number,
  idleLimitMs: number | null = IDLE_LIMIT_MS,
): RunningCheck {
  const started = Date.parse(entry.started_at);
  const lastSeen = Math.max(started, Date.parse(entry.last_seen_at ?? entry.started_at));
  const midnight = endOfDay(entry.work_date);
  if (now >= midnight) {
    if (lastSeen >= midnight - MIDNIGHT_GRACE_MS) return { kind: 'midnight', stopAt: midnight };
    return { kind: 'ask', lastSeen, latest: midnight, crossedMidnight: true };
  }
  if (idleLimitMs != null && now - lastSeen > idleLimitMs) {
    return { kind: 'ask', lastSeen, latest: now, crossedMidnight: false };
  }
  return { kind: 'ok' };
}

/** Combine a date key with HH:MM into an ISO timestamp (local time). */
export function combineDateTime(dateKey: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromDateKey(dateKey);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

/**
 * End time for an entry on `dateKey`. "00:00" as an end time means the midnight
 * that closes the day (timers stopped at midnight end there).
 */
export function combineEndTime(dateKey: string, hhmm: string): string {
  if (hhmm === '00:00') return new Date(endOfDay(dateKey)).toISOString();
  return combineDateTime(dateKey, hhmm);
}

/** Local HH:MM for a moment. */
export function toHHMM(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Default times for a new entry: today, the last half hour; a past day, the hour after
 * its last finished entry (else 09:00–10:00).
 */
export function newEntryTimes(
  dayEntries: Pick<TimeEntry, 'ended_at'>[],
  past: boolean,
  now: number,
): { start: string; end: string } {
  if (!past) return { start: toHHMM(now - 30 * 60_000), end: toHHMM(now) };
  const last = dayEntries
    .map((e) => e.ended_at)
    .filter((x): x is string => !!x)
    .sort()
    .at(-1);
  const start = last ? formatTimeOfDay(last) : '09:00';
  if (start === '00:00' && last) return { start: '23:00', end: '00:00' };
  const [h, m] = start.split(':').map(Number);
  const end = h >= 23 ? '00:00' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return { start, end };
}
