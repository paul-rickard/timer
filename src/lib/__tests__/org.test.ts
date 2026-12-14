import { describe, expect, it } from '@jest/globals';

import { isEmail, orgTree } from '../org';
import type { Profile } from '../types';

const p = (id: string, email: string, supervisor: string | null = null): Profile => ({
  id,
  email,
  display_name: id,
  is_admin: false,
  role_id: null,
  supervisor_email: supervisor,
});

// a -> b -> c, d -> c, e has no supervisor
const a = p('a', 'a@x.com', 'b@x.com');
const b = p('b', 'B@x.com', 'c@x.com');
const c = p('c', 'c@x.com');
const d = p('d', 'd@x.com', 'c@x.com');
const e = p('e', 'e@x.com');

const shape = (rows: ReturnType<typeof orgTree>) => rows.map((r) => `${'-'.repeat(r.depth)}${r.profile.id}`);

describe('orgTree', () => {
  it('shows everyone under the viewer, depth-first', () => {
    expect(shape(orgTree([c, a, b, d], 'c'))).toEqual(['b', '-a', 'd']);
  });

  it('links supervisors case-insensitively and reports the manager', () => {
    const rows = orgTree([c, a, b, d], 'c');
    expect(rows.find((r) => r.profile.id === 'a')?.manager?.id).toBe('b');
  });

  it('builds the whole forest for admins', () => {
    expect(shape(orgTree([a, b, c, d, e]))).toEqual(['c', '-b', '--a', '-d', 'e']);
  });

  it('treats people whose supervisor is not visible as roots', () => {
    expect(shape(orgTree([a, b]))).toEqual(['b', '-a']);
  });

  it('survives reporting loops', () => {
    const x = p('x', 'x@x.com', 'y@x.com');
    const y = p('y', 'y@x.com', 'x@x.com');
    expect(shape(orgTree([x, y]))).toEqual(['x', '-y']);
  });
});

describe('isEmail', () => {
  it('accepts normal addresses and rejects junk', () => {
    expect(isEmail(' boss@company.com ')).toBe(true);
    expect(isEmail('boss@company')).toBe(false);
    expect(isEmail('not an email')).toBe(false);
  });
});
