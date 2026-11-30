import { PUNCH_TYPES, type PunchType } from '../fighters/punch';
import type { DefenseState, PunchSide } from './defense';

export type DefenseMatrix = Readonly<
  Record<PunchType, Readonly<Record<PunchSide, readonly DefenseState[]>>>
>;

/** All tunable fight values; "start" values from docs/mvp2-spec.md §6.2–§6.5. Times in ms of game time. */
export interface FightConfig {
  /** Telegraph time of the first punch: lerp(slow, fast, accuracy). */
  readonly telegraphSlowMs: number;
  readonly telegraphFastMs: number;
  readonly strikeMs: number;
  readonly recoverMs: number;
  /** Rest between attacks: lerp(slow, fast, tempo) · (1 ± restJitter). */
  readonly restSlowMs: number;
  readonly restFastMs: number;
  readonly restJitter: number;
  /** P(series ≥ 2 punches) = lerp(min, max, aggression). */
  readonly comboChanceMin: number;
  readonly comboChanceMax: number;
  /** P(3 punches | series ≥ 2) = lerp(min, max, aggression). */
  readonly tripleChanceMin: number;
  readonly tripleChanceMax: number;
  /** Time from impact of a punch to the telegraph of the next punch in the series. */
  readonly comboGapMs: number;
  readonly comboTelegraphMinMs: number;
  readonly comboTelegraphFactor: number;
  readonly startDelayMs: number;
  readonly lateGraceMs: number;
  readonly campingToleranceMs: number;
  readonly resumeDelayMs: number;
  readonly punchPowerWeight: Readonly<Record<PunchType, number>>;
  readonly correctDefenses: DefenseMatrix;
}

const BOTH_DODGES: readonly DefenseState[] = ['DODGE_LEFT', 'DODGE_RIGHT'];
const STRAIGHT: readonly DefenseState[] = ['DODGE_LEFT', 'DODGE_RIGHT', 'DUCK'];
const HOOK: readonly DefenseState[] = ['DUCK'];

function sameForAllSides(defenses: readonly DefenseState[]) {
  return { LEFT: defenses, RIGHT: defenses, CENTER: defenses };
}

export const DEFAULT_FIGHT_CONFIG: FightConfig = {
  telegraphSlowMs: 1400,
  telegraphFastMs: 900,
  strikeMs: 150,
  recoverMs: 350,
  restSlowMs: 3500,
  restFastMs: 1500,
  restJitter: 0.2,
  comboChanceMin: 0.1,
  comboChanceMax: 0.6,
  tripleChanceMin: 0.1,
  tripleChanceMax: 0.5,
  comboGapMs: 250,
  comboTelegraphMinMs: 650,
  comboTelegraphFactor: 0.75,
  startDelayMs: 2000,
  lateGraceMs: 150,
  campingToleranceMs: 300,
  resumeDelayMs: 2000,
  punchPowerWeight: {
    JAB: 0.5,
    CROSS: 1,
    LEAD_HOOK: 1,
    REAR_HOOK: 1,
    LEAD_UPPERCUT: 0.9,
    REAR_UPPERCUT: 0.9,
    OVERHAND: 1,
  },
  correctDefenses: {
    JAB: sameForAllSides(STRAIGHT),
    CROSS: sameForAllSides(STRAIGHT),
    LEAD_HOOK: sameForAllSides(HOOK),
    REAR_HOOK: sameForAllSides(HOOK),
    LEAD_UPPERCUT: sameForAllSides(BOTH_DODGES),
    REAR_UPPERCUT: sameForAllSides(BOTH_DODGES),
    // Sideways dodge away from the side the overhand comes from.
    OVERHAND: { LEFT: ['DODGE_RIGHT'], RIGHT: ['DODGE_LEFT'], CENTER: BOTH_DODGES },
  },
};

export type FightConfigOverrides = Partial<
  Omit<FightConfig, 'punchPowerWeight' | 'correctDefenses'>
> & {
  readonly punchPowerWeight?: Partial<Record<PunchType, number>>;
  readonly correctDefenses?: {
    readonly [P in PunchType]?: Partial<Record<PunchSide, readonly DefenseState[]>>;
  };
};

/** Merges overrides over the defaults; the per-punch records are merged entry by entry. */
export function resolveFightConfig(overrides: FightConfigOverrides = {}): FightConfig {
  const { punchPowerWeight, correctDefenses, ...scalars } = overrides;
  const base = DEFAULT_FIGHT_CONFIG;

  const matrix = {} as Record<PunchType, Record<PunchSide, readonly DefenseState[]>>;
  for (const type of PUNCH_TYPES) {
    matrix[type] = { ...base.correctDefenses[type], ...correctDefenses?.[type] };
  }

  const definedScalars = Object.fromEntries(
    Object.entries(scalars).filter(([, value]) => value !== undefined),
  );

  return {
    ...base,
    ...definedScalars,
    punchPowerWeight: { ...base.punchPowerWeight, ...punchPowerWeight },
    correctDefenses: matrix,
  };
}
