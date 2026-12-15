import { describe, expect, it } from '@jest/globals';

import {
  addDays,
  combineDateTime,
  exportRanges,
  monthStart,
  weekStart,
  entrySeconds,
  findOverlaps,
  formatClock,
  formatDuration,
  secondsByTask,
  checkRunning,
  combineEndTime,
  endOfDay,
  loggedStreak,
  NATIVE_IDLE_LIMIT_MS,
  toDateKey,
  toHours,
  totalSeconds,
} from '../time';
import type { TimeEntry } from '../types';

const e = (id: string, start: string, end: string | null, task = 'a'): TimeEntry => ({
  id,
  user_id: 'u',
  task_type_id: task,
  work_date: '2026-12-14',
  started_at: start,
  ended_at: end,
  note: null,
});

describe('durations', () => {
  it('counts finished entries', () => {
    expect(entrySeconds(e('1', '2026-12-14T09:00:00Z', '2026-12-14T10:30:00Z'))).toBe(5400);
  });
  it('counts running entries up to now', () => {
    const now = Date.parse('2026-12-14T09:00:45Z');
    expect(entrySeconds(e('1', '2026-12-14T09:00:00Z', null), now)).toBe(45);
  });
  it('never goes negative', () => {
    expect(entrySeconds(e('1', '2026-12-14T10:00:00Z', null), Date.parse('2026-12-14T09:00:00Z'))).toBe(0);
  });
  it('totals and groups by task', () => {
    const list = [
      e('1', '2026-12-14T09:00:00Z', '2026-12-14T10:00:00Z', 'a'),
      e('2', '2026-12-14T10:00:00Z', '2026-12-14T10:30:00Z', 'b'),
      e('3', '2026-12-14T11:00:00Z', '2026-12-14T11:15:00Z', 'a'),
    ];
    expect(totalSeconds(list)).toBe(6300);
    expect(secondsByTask(list)).toEqual(new Map([['a', 4500], ['b', 1800]]));
  });
});

describe('formatting', () => {
  it('formats clocks and durations', () => {
    expect(formatClock(3723)).toBe('01:02:03');
    expect(formatDuration(3723)).toBe('1h 02m');
    expect(formatDuration(600)).toBe('10m');
    expect(formatDuration(42)).toBe('42s');
    expect(toHours(5400)).toBe(1.5);
  });
});

describe('dates', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('round-trips local date keys', () => {
    expect(toDateKey(new Date(2026, 11, 14, 23, 59))).toBe('2026-12-14');
  });
  it('combines date and time in local time', () => {
    const iso = combineDateTime('2026-12-14', '09:30');
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 14, 9, 30]);
  });
});

describe('findOverlaps', () => {
  it('flags overlapping entries only', () => {
    const list = [
      e('a', '2026-12-14T09:00:00Z', '2026-12-14T10:00:00Z'),
      e('b', '2026-12-14T09:30:00Z', '2026-12-14T09:45:00Z'),
      e('c', '2026-12-14T10:00:00Z', '2026-12-14T11:00:00Z'),
      e('d', '2026-12-14T12:00:00Z', null),
    ];
    expect([...findOverlaps(list, Date.parse('2026-12-14T13:00:00Z'))].sort()).toEqual(['a', 'b']);
  });
  it('detects a short entry overlapping a long earlier one', () => {
    const list = [
      e('long', '2026-12-14T08:00:00Z', '2026-12-14T12:00:00Z'),
      e('x', '2026-12-14T08:30:00Z', '2026-12-14T09:00:00Z'),
      e('y', '2026-12-14T11:00:00Z', '2026-12-14T11:30:00Z'),
    ];
    expect([...findOverlaps(list)].sort()).toEqual(['long', 'x', 'y']);
  });
});

describe('loggedStreak', () => {
  // 2026-12-14 is a Monday
  it('skips weekends and tolerates today has nothing logged yet', () => {
    expect(loggedStreak(['2026-12-11', '2026-12-10', '2026-12-09'], '2026-12-14')).toBe(3);
  });
  it('includes today when logged', () => {
    expect(loggedStreak(['2026-12-14', '2026-12-11'], '2026-12-14')).toBe(2);
  });
  it('breaks on a missed weekday', () => {
    expect(loggedStreak(['2026-12-11', '2026-12-09'], '2026-12-14')).toBe(1);
  });
  it('is zero with nothing logged', () => {
    expect(loggedStreak([], '2026-12-14')).toBe(0);
  });
});

describe('combineEndTime', () => {
  it('treats 00:00 as the midnight that ends the day', () => {
    expect(combineEndTime('2026-12-14', '00:00')).toBe(new Date(2026, 11, 15).toISOString());
    expect(combineEndTime('2026-12-14', '17:30')).toBe(new Date(2026, 11, 14, 17, 30).toISOString());
  });
});

describe('checkRunning', () => {
  const day = '2026-12-14';
  const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m).getTime();
  const entry = (startH: number, seenH: number, seenM = 0) => ({
    work_date: day,
    started_at: new Date(at(startH)).toISOString(),
    last_seen_at: new Date(at(seenH, seenM)).toISOString(),
  });

  it('is fine while the app keeps sending heartbeats', () => {
    expect(checkRunning(entry(9, 11, 59), at(12))).toEqual({ kind: 'ok' });
  });

  it('asks after the app went quiet (web)', () => {
    expect(checkRunning(entry(9, 11), at(14))).toEqual({ kind: 'ask', lastSeen: at(11), latest: at(14), crossedMidnight: false });
  });

  it('on native, allows up to 3 hours in the background, then asks', () => {
    expect(checkRunning(entry(9, 11), at(13, 59), NATIVE_IDLE_LIMIT_MS)).toEqual({ kind: 'ok' });
    expect(checkRunning(entry(9, 11), at(14, 1), NATIVE_IDLE_LIMIT_MS)).toEqual({
      kind: 'ask',
      lastSeen: at(11),
      latest: at(14, 1),
      crossedMidnight: false,
    });
  });

  it('stops at midnight without asking if the app was open', () => {
    const tomorrow = new Date(2026, 11, 15, 0, 0, 30).getTime();
    expect(checkRunning(entry(20, 23, 59), tomorrow)).toEqual({ kind: 'midnight', stopAt: endOfDay(day) });
  });

  it('asks (capped at midnight) if nobody was watching at midnight', () => {
    const nextMorning = new Date(2026, 11, 15, 8).getTime();
    expect(checkRunning(entry(15, 17), nextMorning, null)).toEqual({
      kind: 'ask',
      lastSeen: at(17),
      latest: endOfDay(day),
      crossedMidnight: true,
    });
  });
});

describe('export ranges', () => {
  it('weekStart is the Monday', () => {
    expect(weekStart('2026-12-15')).toBe('2026-12-14'); // Tue → Mon
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Sun
  });
  it('monthStart', () => expect(monthStart('2026-12-15')).toBe('2026-12-01'));
  it('builds this/last week and month', () => {
    const r = Object.fromEntries(exportRanges('2026-01-07').map((x) => [x.id, [x.from, x.to]]));
    expect(r['this-week']).toEqual(['2026-01-05', '2026-01-07']);
    expect(r['last-week']).toEqual(['2025-12-29', '2026-01-04']);
    expect(r['this-month']).toEqual(['2026-01-01', '2026-01-07']);
    expect(r['last-month']).toEqual(['2025-12-01', '2025-12-31']);
  });
});
