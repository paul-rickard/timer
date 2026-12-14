import { describe, expect, it } from '@jest/globals';

import { entriesCsv, toCsv } from '../csv';

describe('csv', () => {
  it('escapes commas, quotes and newlines', () => {
    expect(toCsv([['a,b', 'say "hi"', 'line\nbreak', null, 3]])).toBe('"a,b","say ""hi""","line\nbreak",,3\n');
  });

  it('builds one row per entry with names and hours', () => {
    const csv = entriesCsv(
      [
        {
          id: '1',
          user_id: 'u1',
          task_type_id: 't1',
          work_date: '2026-12-14',
          started_at: '2026-12-14T09:00:00Z',
          ended_at: '2026-12-14T10:30:00Z',
          note: 'Standup, planning',
        },
      ],
      [{ id: 't1', role_id: 'r1', name: 'Meeting', description: '', emoji: '💬', color: '#000', sort_order: 1, active: true }],
      [{ id: 'u1', email: 'a@x.com', display_name: 'Alice', is_admin: false, role_id: 'r1', supervisor_email: 'boss@x.com' }],
      [{ id: 'r1', name: 'Compliance', sort_order: 1, active: true }],
    );
    const [header, row] = csv.trim().split('\n');
    expect(header).toBe('Date,Person,Email,Reports to,Role,Task,Start,End,Hours,Note');
    expect(row).toMatch(/^2026-12-14,Alice,a@x.com,boss@x.com,Compliance,Meeting,\d\d:\d\d,\d\d:\d\d,1.5,"Standup, planning"$/);
  });
});
