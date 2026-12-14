import { describe, expect, it } from '@jest/globals';

import {
  addDays,
  combineDateTime,
  entrySeconds,
  findOverlaps,
  formatClock,
  formatDuration,
  secondsByTask,
  submitStreak,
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

describe('submitStreak', () => {
  // 2026-12-14 is a Monday
  it('skips weekends and tolerates today not yet submitted', () => {
    expect(submitStreak(['2026-12-11', '2026-12-10', '2026-12-09'], '2026-12-14')).toBe(3);
  });
  it('includes today when submitted', () => {
    expect(submitStreak(['2026-12-14', '2026-12-11'], '2026-12-14')).toBe(2);
  });
  it('breaks on a missed weekday', () => {
    expect(submitStreak(['2026-12-11', '2026-12-09'], '2026-12-14')).toBe(1);
  });
  it('is zero with nothing submitted', () => {
    expect(submitStreak([], '2026-12-14')).toBe(0);
  });
});
