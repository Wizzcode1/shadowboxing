import { describe, expect, it } from 'vitest';
import { HANDS, PUNCH_HAND, PUNCH_TYPES } from './punch';

describe('PUNCH_HAND', () => {
  it('maps every punch type to the hand from the spec', () => {
    expect(PUNCH_HAND).toEqual({
      JAB: 'LEAD',
      CROSS: 'REAR',
      LEAD_HOOK: 'LEAD',
      REAR_HOOK: 'REAR',
      LEAD_UPPERCUT: 'LEAD',
      REAR_UPPERCUT: 'REAR',
      OVERHAND: 'REAR',
    });
  });

  it('covers exactly the punch types with valid hands', () => {
    expect(Object.keys(PUNCH_HAND).sort()).toEqual([...PUNCH_TYPES].sort());
    for (const type of PUNCH_TYPES) {
      expect(HANDS).toContain(PUNCH_HAND[type]);
    }
  });
});
