import type { Profile } from './types';

export type OrgRow = {
  profile: Profile;
  /** 0 = top of the visible tree (or my direct reports when viewing from `rootId`). */
  depth: number;
  /** The supervisor's profile, if it's visible to me. */
  manager: Profile | null;
};

const nameOf = (p: Profile) => (p.display_name || p.email || '').toLowerCase();

/** Normalise an email the way the database stores supervisor emails. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
}

/**
 * Order profiles as an org chart (depth-first, names A–Z within a level).
 * With `rootId`, shows the people under that person (excluding them).
 * Without it, every person whose supervisor isn't visible starts a tree.
 * Anyone left over (a reporting loop) is appended at depth 0.
 */
export function orgTree(profiles: Profile[], rootId?: string): OrgRow[] {
  const byEmail = new Map<string, Profile>();
  for (const p of profiles) if (p.email) byEmail.set(p.email.toLowerCase(), p);
  const managerOf = (p: Profile) => (p.supervisor_email ? byEmail.get(p.supervisor_email) ?? null : null);

  const children = new Map<string, Profile[]>();
  for (const p of profiles) {
    const m = managerOf(p);
    if (m && m.id !== p.id) children.set(m.id, [...(children.get(m.id) ?? []), p]);
  }
  for (const list of children.values()) list.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  const out: OrgRow[] = [];
  const seen = new Set<string>();
  const visit = (p: Profile, depth: number) => {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    out.push({ profile: p, depth, manager: managerOf(p) });
    for (const c of children.get(p.id) ?? []) visit(c, depth + 1);
  };

  if (rootId) {
    seen.add(rootId);
    for (const c of children.get(rootId) ?? []) visit(c, 0);
  } else {
    const roots = profiles.filter((p) => !managerOf(p)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    for (const r of roots) visit(r, 0);
  }
  for (const p of [...profiles].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) {
    if (!seen.has(p.id)) visit(p, 0);
  }
  return out;
}
