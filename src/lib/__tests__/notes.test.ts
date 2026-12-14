import { describe, expect, it } from '@jest/globals';

import { recentNotes } from '../notes';
import type { TimeEntry } from '../types';

const e = (id: string, task: string, started: string, note: string | null): TimeEntry => ({
  id,
  user_id: 'u',
  task_type_id: task,
  work_date: started.slice(0, 10),
  started_at: started,
  ended_at: null,
  note,
});

describe('recentNotes', () => {
  const entries = [
    e('1', 'meet', '2026-12-10T09:00:00Z', 'Weekly sync'),
    e('2', 'meet', '2026-12-12T09:00:00Z', 'Vendor call'),
    e('3', 'meet', '2026-12-13T09:00:00Z', 'weekly SYNC '),
    e('4', 'audit', '2026-12-14T09:00:00Z', 'ISO prep'),
    e('5', 'meet', '2026-12-14T10:00:00Z', null),
    e('6', 'meet', '2026-12-14T11:00:00Z', '  '),
  ];

  it('lists distinct notes for the task, newest first', () => {
    expect(recentNotes(entries, 'meet')).toEqual(['weekly SYNC', 'Vendor call']);
  });

  it('respects the limit and can skip the entry being edited', () => {
    expect(recentNotes(entries, 'meet', 1)).toEqual(['weekly SYNC']);
    expect(recentNotes(entries, 'meet', 6, '3')).toEqual(['Vendor call', 'Weekly sync']);
  });

  it('is empty for a task with no notes', () => {
    expect(recentNotes(entries, 'other')).toEqual([]);
  });
});
