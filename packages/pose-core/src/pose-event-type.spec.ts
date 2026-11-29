import { describe, expect, it } from 'vitest';
import type { PoseEventType } from './index';

const EXPECTED_EVENT_TYPES = [
  'DODGE_LEFT',
  'DODGE_RIGHT',
  'DUCK',
  'RETURN_NEUTRAL',
  'TRACKING_LOST',
  'TRACKING_RESTORED',
] as const satisfies readonly PoseEventType[];

// Compile-time check in the other direction: every PoseEventType member must be listed above.
type Missing = Exclude<PoseEventType, (typeof EXPECTED_EVENT_TYPES)[number]>;
const noMissingEventTypes: [Missing] extends [never] ? true : never = true;

describe('PoseEventType', () => {
  it('covers exactly the 6 events from the MVP 1 spec', () => {
    expect(noMissingEventTypes).toBe(true);
    expect(new Set(EXPECTED_EVENT_TYPES).size).toBe(6);
  });
});
