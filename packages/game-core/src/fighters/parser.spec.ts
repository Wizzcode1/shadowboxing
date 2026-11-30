import { describe, expect, it } from 'vitest';
import { formatIssuePath } from './parser';

describe('formatIssuePath', () => {
  it('formats array indices in brackets and keys with dots', () => {
    expect(formatIssuePath(['fighters', 3, 'punchMix'])).toBe('fighters[3].punchMix');
    expect(formatIssuePath(['fighters', 0, 'params', 'tempo'])).toBe('fighters[0].params.tempo');
  });

  it('names the root for an empty path', () => {
    expect(formatIssuePath([])).toBe('(root)');
  });
});
