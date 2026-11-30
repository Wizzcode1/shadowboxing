export const PUNCH_TYPES = [
  'JAB',
  'CROSS',
  'LEAD_HOOK',
  'REAR_HOOK',
  'LEAD_UPPERCUT',
  'REAR_UPPERCUT',
  'OVERHAND',
] as const;
export type PunchType = (typeof PUNCH_TYPES)[number];

export const HANDS = ['LEAD', 'REAR'] as const;
/** Opponent hand relative to their stance: LEAD = front hand, REAR = back hand. */
export type Hand = (typeof HANDS)[number];

export const PUNCH_HAND: Readonly<Record<PunchType, Hand>> = {
  JAB: 'LEAD',
  CROSS: 'REAR',
  LEAD_HOOK: 'LEAD',
  REAR_HOOK: 'REAR',
  LEAD_UPPERCUT: 'LEAD',
  REAR_UPPERCUT: 'REAR',
  OVERHAND: 'REAR',
};
