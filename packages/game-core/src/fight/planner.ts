import { PUNCH_HAND, PUNCH_TYPES, type Hand, type PunchType } from '../fighters/punch';
import type { FighterProfile } from '../fighters/schema';
import type { FightConfig } from './config';
import type { PunchSide } from './defense';
import { punchSide } from './punch-rules';
import { pickWeighted, type Rng } from './rng';

export interface PlannedPunch {
  readonly punch: PunchType;
  readonly hand: Hand;
  readonly side: PunchSide;
  readonly telegraphMs: number;
  /** Time from impact of the previous punch to this telegraph; 0 for the first punch of the series. */
  readonly gapBeforeMs: number;
}

export interface PlannedAttack {
  /** Rest after the attack (from the end of the last RECOVER to the next attack's telegraph). */
  readonly restMs: number;
  readonly punches: readonly PlannedPunch[];
}

export interface AttackPlanner {
  nextAttack(): PlannedAttack;
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function createAttackPlanner(
  fighter: FighterProfile,
  config: FightConfig,
  rng: Rng,
): AttackPlanner {
  const { tempo, accuracy, aggression } = fighter.params;
  const mixWeights = PUNCH_TYPES.map((type) => fighter.punchMix[type]);
  const firstTelegraphMs = lerp(config.telegraphSlowMs, config.telegraphFastMs, accuracy);
  const comboTelegraphMs = Math.max(
    config.comboTelegraphMinMs,
    firstTelegraphMs * config.comboTelegraphFactor,
  );
  const baseRestMs = lerp(config.restSlowMs, config.restFastMs, tempo);
  const comboChance = lerp(config.comboChanceMin, config.comboChanceMax, aggression);
  const tripleChance = lerp(config.tripleChanceMin, config.tripleChanceMax, aggression);

  function seriesLength(): number {
    if (rng.next() >= comboChance) return 1;
    return rng.next() < tripleChance ? 3 : 2;
  }

  return {
    nextAttack(): PlannedAttack {
      const length = seriesLength();
      const punches: PlannedPunch[] = [];
      for (let index = 0; index < length; index++) {
        // pickWeighted returns a valid index: the profile schema guarantees a positive mix sum.
        const punch = PUNCH_TYPES[pickWeighted(rng, mixWeights)] as PunchType;
        punches.push({
          punch,
          hand: PUNCH_HAND[punch],
          side: punchSide(punch, fighter.stance),
          telegraphMs: index === 0 ? firstTelegraphMs : comboTelegraphMs,
          gapBeforeMs: index === 0 ? 0 : config.comboGapMs,
        });
      }
      const restMs = baseRestMs * (1 + config.restJitter * (2 * rng.next() - 1));
      return { restMs, punches };
    },
  };
}
