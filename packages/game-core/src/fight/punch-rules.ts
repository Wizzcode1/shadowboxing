import { PUNCH_HAND, type PunchType } from '../fighters/punch';
import type { Stance } from '../fighters/schema';
import type { FightConfig } from './config';
import type { DefenseState, PunchSide } from './defense';

const STRAIGHT_PUNCHES: ReadonlySet<PunchType> = new Set(['JAB', 'CROSS']);

/**
 * Side the punch arrives from, from the user's perspective: straights come from the center,
 * other punches from the side of the throwing hand (orthodox lead hand = user's right).
 */
export function punchSide(type: PunchType, stance: Stance): PunchSide {
  if (STRAIGHT_PUNCHES.has(type)) return 'CENTER';
  const lead = PUNCH_HAND[type] === 'LEAD';
  return lead === (stance === 'orthodox') ? 'RIGHT' : 'LEFT';
}

/** Defense states that dodge the punch arriving from `side`. */
export function correctDefenses(
  type: PunchType,
  side: PunchSide,
  config: FightConfig,
): readonly DefenseState[] {
  return config.correctDefenses[type][side];
}
