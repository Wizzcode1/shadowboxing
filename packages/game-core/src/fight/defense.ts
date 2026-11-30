export const DEFENSE_STATES = ['NONE', 'DODGE_LEFT', 'DODGE_RIGHT', 'DUCK'] as const;
/** User defense as seen by the fight; apps/web maps the detector state into it. */
export type DefenseState = (typeof DEFENSE_STATES)[number];

export const PUNCH_SIDES = ['LEFT', 'RIGHT', 'CENTER'] as const;
/** Side the punch arrives from, always from the user's perspective. */
export type PunchSide = (typeof PUNCH_SIDES)[number];
