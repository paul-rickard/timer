import type { Project, ProjectStats } from './types';

// Projects are #tags in notes. The server parses them the same way (private.note_tags):
// '#' then letters, digits and dashes, not straight after a letter or digit ("C#"),
// 2–40 characters once outer dashes are trimmed, with at least one letter ("#123" is a ticket).

export const TAG_MAX = 40;
const TAG_RE = /(^|[^A-Za-z0-9_&#])#([A-Za-z0-9-]+)/g;

function cleanTag(raw: string): string | null {
  const tag = raw.replace(/^-+|-+$/g, '');
  return tag.length >= 2 && tag.length <= TAG_MAX && /[A-Za-z]/.test(tag) ? tag : null;
}

/** Distinct tags in a note, as typed (first spelling wins), in order of appearance. */
export function noteTags(note: string | null | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of (note ?? '').matchAll(TAG_RE)) {
    const tag = cleanTag(m[2]);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

export function isValidTag(tag: string): boolean {
  return /^[A-Za-z0-9-]+$/.test(tag) && cleanTag(tag) === tag;
}

export function hasTag(note: string, name: string): boolean {
  const slug = name.toLowerCase();
  return noteTags(note).some((t) => t.toLowerCase() === slug);
}

/** Add #name to the end of a note (no-op if it's already there). */
export function addTag(note: string, name: string): string {
  if (hasTag(note, name)) return note;
  const base = note.replace(/\s+$/, '');
  return base ? `${base} #${name}` : `#${name}`;
}

/** Remove every #name (any case) from a note. */
export function removeTag(note: string, name: string): string {
  const escaped = name.replace(/[-]/g, '\\-');
  const re = new RegExp(`(^|[^A-Za-z0-9_&#])#-*${escaped}-*(?![A-Za-z0-9-])`, 'gi');
  return note
    .replace(re, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Toggle #name in a note. */
export function toggleTag(note: string, name: string): string {
  return hasTag(note, name) ? removeTag(note, name) : addTag(note, name);
}

/** The #tag being typed at the caret, if any: where its '#' is and what follows so far. */
export function tagAtCaret(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = before.match(/(^|[^A-Za-z0-9_&#])#([A-Za-z0-9-]*)$/);
  if (!m) return null;
  return { start: before.length - m[2].length - 1, query: m[2] };
}

/** Replace the tag being typed at the caret with #name and a space. */
export function completeTag(text: string, caret: number, name: string): { text: string; caret: number } {
  const at = tagAtCaret(text, caret);
  if (!at) {
    const next = addTag(text, name) + ' ';
    return { text: next, caret: next.length };
  }
  const rest = text.slice(caret).replace(/^[A-Za-z0-9-]*/, '').replace(/^ /, '');
  const head = `${text.slice(0, at.start)}#${name} `;
  return { text: head + rest, caret: head.length };
}

// ---- Ranking ------------------------------------------------------------------

export type Suggestion = { id: string; name: string; why: string };
export type RankedSuggestions = { yours: Suggestion[]; role: Suggestion[]; all: Suggestion[] };

export function lastUsedLabel(days: number | null): string {
  if (days == null) return '';
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return `${Math.round(days / 7)} wks ago`;
}

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/**
 * Stop-sheet tiers: projects I use (recency-weighted), then popular in my role,
 * then popular everywhere (other people in the last 15 days, then hours). A project
 * appears in one tier only.
 */
export function rankSuggestions(stats: ProjectStats[], perTier = 4): RankedSuggestions {
  const seen = new Set<string>();
  const take = (list: ProjectStats[], why: (s: ProjectStats) => string) => {
    const out: Suggestion[] = [];
    for (const s of list) {
      if (out.length >= perTier) break;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      out.push({ id: s.id, name: s.name, why: why(s) });
    }
    return out;
  };
  const byName = (a: ProjectStats, b: ProjectStats) => a.name.localeCompare(b.name);
  const yours = take(
    stats.filter((s) => s.my_score > 0).sort((a, b) => b.my_score - a.my_score || byName(a, b)),
    (s) => lastUsedLabel(s.my_last_days),
  );
  const role = take(
    stats.filter((s) => s.role_people > 0).sort((a, b) => b.role_people - a.role_people || b.role_hours - a.role_hours || byName(a, b)),
    (s) => people(s.role_people),
  );
  const all = take(
    stats.filter((s) => s.all_people > 0).sort((a, b) => b.all_people - a.all_people || b.all_hours - a.all_hours || byName(a, b)),
    (s) => people(s.all_people),
  );
  return { yours, role, all };
}

export type TagOption =
  | { kind: 'project'; id: string; name: string; hint: string }
  | { kind: 'create'; name: string };

/**
 * "#" autocomplete: the stop-sheet order (yours, your role, popular), then every other live
 * project A–Z, filtered by what's typed; plus "New project" when nothing matches exactly.
 */
export function tagOptions(
  query: string,
  ranked: RankedSuggestions,
  projects: Pick<Project, 'id' | 'name' | 'archived' | 'merged_into'>[],
  limit = 5,
): TagOption[] {
  const q = query.toLowerCase();
  const ordered: TagOption[] = [];
  const seen = new Set<string>();
  const push = (id: string, name: string, hint: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    ordered.push({ kind: 'project', id, name, hint });
  };
  ranked.yours.forEach((s) => push(s.id, s.name, ['Yours', s.why].filter(Boolean).join(' · ')));
  ranked.role.forEach((s) => push(s.id, s.name, `Your role · ${s.why}`));
  ranked.all.forEach((s) => push(s.id, s.name, `Popular · ${s.why}`));
  projects
    .filter((p) => !p.archived && !p.merged_into)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((p) => push(p.id, p.name, ''));

  const matches = ordered
    .filter((o) => {
      const n = (o as { name: string }).name.toLowerCase();
      return n.startsWith(q) || (q.length > 1 && n.includes(q));
    })
    .slice(0, limit);
  // A merged or archived project still counts as "exists": its tag works, it just isn't offered.
  const exact = projects.some((p) => p.name.toLowerCase() === q);
  const clean = cleanTag(query);
  if (clean === query && !exact) matches.push({ kind: 'create', name: query });
  return matches;
}
