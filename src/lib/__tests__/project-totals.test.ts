import { describe, expect, it } from '@jest/globals';

import { projectTotals } from '../project-totals';

const link = (project_id: string, user_id: string, task_type_id: string, start: string, end: string | null) => ({
  project_id,
  entry: { id: `${project_id}-${user_id}-${start}`, user_id, task_type_id, work_date: start.slice(0, 10), started_at: start, ended_at: end },
});

describe('projectTotals', () => {
  it('adds up per project, person and role, biggest first', () => {
    const tasks = [
      { id: 'elec', role_id: 'R-elec' },
      { id: 'mech', role_id: 'R-mech' },
    ];
    const totals = projectTotals(
      [
        link('A', 'me', 'elec', '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z'),
        link('A', 'bob', 'mech', '2026-12-10T09:00:00Z', '2026-12-10T12:00:00Z'),
        link('A', 'bob', 'gone', '2026-12-11T09:00:00Z', '2026-12-11T09:30:00Z'),
        link('B', 'me', 'elec', '2026-12-10T09:00:00Z', null),
      ],
      tasks,
      'me',
      Date.parse('2026-12-10T09:10:00Z'),
    );
    expect(totals.map((x) => x.projectId)).toEqual(['A', 'B']);
    expect(totals[0]).toEqual({
      projectId: 'A',
      seconds: 4.5 * 3600,
      mySeconds: 3600,
      people: 2,
      roles: [
        { roleId: 'R-mech', seconds: 3 * 3600 },
        { roleId: 'R-elec', seconds: 3600 },
        { roleId: null, seconds: 1800 },
      ],
    });
    expect(totals[1].seconds).toBe(600); // running: counts up to now
  });
});
