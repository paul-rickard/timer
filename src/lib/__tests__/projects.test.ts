import { describe, expect, it } from '@jest/globals';

import {
  addTag,
  completeTag,
  hasTag,
  isValidTag,
  lastUsedLabel,
  noteTags,
  rankSuggestions,
  removeTag,
  tagAtCaret,
  tagOptions,
  toggleTag,
} from '../projects';
import type { ProjectStats } from '../types';

describe('noteTags', () => {
  it('matches the server rules', () => {
    expect(noteTags('Walk #SYD5-Fitout, #syd5-fitout C# #123 #a x#y #-Max-Roll- (#Lab)')).toEqual([
      'SYD5-Fitout',
      'Max-Roll',
      'Lab',
    ]);
    expect(noteTags(null)).toEqual([]);
    expect(noteTags('#ab#cd')).toEqual(['ab']);
  });

  it('validates a single tag', () => {
    expect(isValidTag('SYD5-Fitout')).toBe(true);
    expect(isValidTag('-x1')).toBe(false);
    expect(isValidTag('12')).toBe(false);
    expect(isValidTag('a b')).toBe(false);
  });
});

describe('editing tags in a note', () => {
  it('adds, detects and removes', () => {
    expect(addTag('', 'Lab')).toBe('#Lab');
    expect(addTag('Call  ', 'Lab')).toBe('Call #Lab');
    expect(addTag('Call #lab', 'Lab')).toBe('Call #lab');
    expect(hasTag('Call #LAB.', 'lab')).toBe(true);
    expect(removeTag('Call #lab about #Lab-2 and #LAB', 'Lab')).toBe('Call about #Lab-2 and');
    expect(toggleTag(toggleTag('Call', 'Lab'), 'Lab')).toBe('Call');
  });

  it('finds the tag being typed', () => {
    expect(tagAtCaret('Call #SY', 8)).toEqual({ start: 5, query: 'SY' });
    expect(tagAtCaret('#', 1)).toEqual({ start: 0, query: '' });
    expect(tagAtCaret('C#', 2)).toBeNull();
    expect(tagAtCaret('Call #SY done', 13)).toBeNull();
  });

  it('completes the tag at the caret', () => {
    expect(completeTag('Call #sy', 8, 'SYD5-Fitout')).toEqual({ text: 'Call #SYD5-Fitout ', caret: 18 });
    // caret in the middle of a tag: the rest of the word is replaced
    expect(completeTag('Call #syXX about', 8, 'SYD5')).toEqual({ text: 'Call #SYD5 about', caret: 11 });
    expect(completeTag('Call', 4, 'Lab')).toEqual({ text: 'Call #Lab ', caret: 10 });
  });
});

const stat = (id: string, s: Partial<ProjectStats>): ProjectStats => ({
  id,
  name: id,
  my_score: 0,
  my_last_days: null,
  role_people: 0,
  role_hours: 0,
  all_people: 0,
  all_hours: 0,
  ...s,
});

describe('rankSuggestions', () => {
  const stats = [
    stat('Mine-Old', { my_score: 0.2, my_last_days: 40 }),
    stat('Mine-New', { my_score: 1.5, my_last_days: 0, role_people: 9, all_people: 9 }),
    stat('Role-Big', { role_people: 3, role_hours: 5, all_people: 3, all_hours: 5 }),
    stat('Role-Small', { role_people: 3, role_hours: 2, all_people: 4, all_hours: 9 }),
    stat('Everywhere', { all_people: 6, all_hours: 30 }),
    stat('Nobody', {}),
  ];

  it('tiers: mine by score, then role, then all, without repeats', () => {
    const r = rankSuggestions(stats);
    expect(r.yours.map((s) => s.name)).toEqual(['Mine-New', 'Mine-Old']);
    expect(r.yours.map((s) => s.why)).toEqual(['today', '6 wks ago']);
    expect(r.role.map((s) => s.name)).toEqual(['Role-Big', 'Role-Small']);
    expect(r.role[0].why).toBe('3 people');
    expect(r.all.map((s) => s.name)).toEqual(['Everywhere']);
  });

  it('caps each tier', () => {
    const many = Array.from({ length: 9 }, (_, i) => stat(`P${i}`, { all_people: 1 + i }));
    expect(rankSuggestions(many, 4).all).toHaveLength(4);
    expect(rankSuggestions(many, 4).all[0]).toEqual({ id: 'P8', name: 'P8', why: '9 people' });
    expect(rankSuggestions([stat('One', { all_people: 1 })]).all[0].why).toBe('1 person');
  });

  it('labels last use', () => {
    expect(lastUsedLabel(1)).toBe('yesterday');
    expect(lastUsedLabel(5)).toBe('5 days ago');
    expect(lastUsedLabel(null)).toBe('');
  });
});

describe('tagOptions', () => {
  const ranked = rankSuggestions([stat('SYD5-Fitout', { my_score: 1, my_last_days: 1 }), stat('SG3-Cooling', { all_people: 2 })]);
  const projects = [
    { id: 'SYD5-Fitout', name: 'SYD5-Fitout', archived: false, merged_into: null },
    { id: 'SG3-Cooling', name: 'SG3-Cooling', archived: false, merged_into: null },
    { id: 'Alpha', name: 'Alpha', archived: false, merged_into: null },
    { id: 'Old', name: 'Old-Thing', archived: true, merged_into: null },
  ];

  it('ranked first, then A–Z, filtered', () => {
    expect(tagOptions('', ranked, projects).map((o) => o.name)).toEqual(['SYD5-Fitout', 'SG3-Cooling', 'Alpha']);
    expect(tagOptions('s', ranked, projects)[0]).toEqual({ kind: 'project', id: 'SYD5-Fitout', name: 'SYD5-Fitout', hint: 'Yours · yesterday' });
    expect(tagOptions('cool', ranked, projects).map((o) => o.name)).toEqual(['SG3-Cooling', 'cool']);
  });

  it('offers a new project only when valid and new', () => {
    expect(tagOptions('NewOne', ranked, projects).at(-1)).toEqual({ kind: 'create', name: 'NewOne' });
    expect(tagOptions('alpha', ranked, projects).some((o) => o.kind === 'create')).toBe(false);
    expect(tagOptions('old-thing', ranked, projects)).toEqual([]);
    expect(tagOptions('1', ranked, projects).some((o) => o.kind === 'create')).toBe(false);
  });
});
