import type { ProjectLink } from './api';
import type { TaskType } from './types';

export type ProjectTotal = {
  projectId: string;
  seconds: number;
  mySeconds: number;
  people: number;
  /** Time by the role of the task it was logged on, biggest first. */
  roles: { roleId: string | null; seconds: number }[];
};

/** Add up tagged entries per project (running entries count up to `now`). Biggest first. */
export function projectTotals(links: ProjectLink[], tasks: Pick<TaskType, 'id' | 'role_id'>[], myId: string, now = Date.now()): ProjectTotal[] {
  const roleOf = new Map(tasks.map((t) => [t.id, t.role_id]));
  const by = new Map<string, { seconds: number; mySeconds: number; people: Set<string>; roles: Map<string | null, number> }>();
  for (const { project_id, entry } of links) {
    const end = entry.ended_at ? Date.parse(entry.ended_at) : now;
    const seconds = Math.max(0, (end - Date.parse(entry.started_at)) / 1000);
    let x = by.get(project_id);
    if (!x) by.set(project_id, (x = { seconds: 0, mySeconds: 0, people: new Set(), roles: new Map() }));
    x.seconds += seconds;
    if (entry.user_id === myId) x.mySeconds += seconds;
    x.people.add(entry.user_id);
    const role = roleOf.get(entry.task_type_id) ?? null;
    x.roles.set(role, (x.roles.get(role) ?? 0) + seconds);
  }
  return [...by.entries()]
    .map(([projectId, x]) => ({
      projectId,
      seconds: x.seconds,
      mySeconds: x.mySeconds,
      people: x.people.size,
      roles: [...x.roles.entries()].map(([roleId, seconds]) => ({ roleId, seconds })).sort((a, b) => b.seconds - a.seconds),
    }))
    .sort((a, b) => b.seconds - a.seconds);
}
