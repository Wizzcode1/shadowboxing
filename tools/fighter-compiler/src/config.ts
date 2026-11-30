import { PUNCH_TYPES, type Archetype, type PunchType, type Stance } from '@shadowboxing/game-core';

export type NonJabPunch = Exclude<PunchType, 'JAB'>;
export const NON_JAB_PUNCHES: readonly NonJabPunch[] = PUNCH_TYPES.filter(
  (type): type is NonJabPunch => type !== 'JAB',
);

/** All values are the *(start)* values from docs/mvp2-spec.md §5.2–§5.5. */
export interface CompilerConfig {
  /** Fighters outside these limits are skipped (§5.2). */
  filters: {
    minFightMinutes: number;
    /** Minimum share of significant strikes landed at distance (below = wrestler). */
    minDistanceShare: number;
  };
  /** Stance used for `Switch` fighters (§5.1). */
  switchStance: Stance;
  /** Floor of the `sapm` denominator in `exchangeRatio` (§5.3). */
  minSapm: number;
  /** First matching rule wins, in this order: power, volume, pressure, counter (§5.4). */
  archetypes: {
    powerMin: number;
    volumeTempoMin: number;
    pressureAggressionMin: number;
    counterDefenseMin: number;
    counterAggressionMax: number;
  };
  /** `jab = clamp(base + tempoPowerSlope · (tempo − power), min, max)` (§5.5). */
  jab: {
    base: number;
    tempoPowerSlope: number;
    min: number;
    max: number;
  };
  /** Relative weights of the non-jab punches before archetype multipliers (§5.5). */
  punchPrior: Record<NonJabPunch, number>;
  archetypeMultipliers: Record<Archetype, Partial<Record<NonJabPunch, number>>>;
}

export interface CompilerConfigOverrides {
  filters?: Partial<CompilerConfig['filters']>;
  switchStance?: Stance;
  minSapm?: number;
  archetypes?: Partial<CompilerConfig['archetypes']>;
  jab?: Partial<CompilerConfig['jab']>;
  punchPrior?: Partial<CompilerConfig['punchPrior']>;
  archetypeMultipliers?: Partial<Record<Archetype, Partial<Record<NonJabPunch, number>>>>;
}

export const DEFAULT_COMPILER_CONFIG: CompilerConfig = {
  filters: { minFightMinutes: 45, minDistanceShare: 0.4 },
  switchStance: 'orthodox',
  minSapm: 0.1,
  archetypes: {
    powerMin: 0.7,
    volumeTempoMin: 0.7,
    pressureAggressionMin: 0.65,
    counterDefenseMin: 0.65,
    counterAggressionMax: 0.4,
  },
  jab: { base: 0.3, tempoPowerSlope: 0.15, min: 0.15, max: 0.45 },
  punchPrior: {
    CROSS: 0.29,
    LEAD_HOOK: 0.27,
    REAR_HOOK: 0.24,
    LEAD_UPPERCUT: 0.06,
    REAR_UPPERCUT: 0.07,
    OVERHAND: 0.07,
  },
  archetypeMultipliers: {
    power: { REAR_HOOK: 1.3, OVERHAND: 1.6, REAR_UPPERCUT: 1.2 },
    volume: { CROSS: 1.2, LEAD_HOOK: 1.1 },
    pressure: { LEAD_HOOK: 1.2, REAR_HOOK: 1.2, LEAD_UPPERCUT: 1.3, REAR_UPPERCUT: 1.3 },
    counter: { CROSS: 1.3, LEAD_HOOK: 1.2 },
    technician: { CROSS: 1.1, LEAD_UPPERCUT: 1.2 },
  },
};

/** Merges overrides section by section over {@link DEFAULT_COMPILER_CONFIG}. */
export function resolveCompilerConfig(overrides: CompilerConfigOverrides = {}): CompilerConfig {
  const base = DEFAULT_COMPILER_CONFIG;
  const multipliers = { ...base.archetypeMultipliers };
  for (const archetype of Object.keys(overrides.archetypeMultipliers ?? {}) as Archetype[]) {
    multipliers[archetype] = {
      ...base.archetypeMultipliers[archetype],
      ...overrides.archetypeMultipliers?.[archetype],
    };
  }
  return {
    filters: { ...base.filters, ...overrides.filters },
    switchStance: overrides.switchStance ?? base.switchStance,
    minSapm: overrides.minSapm ?? base.minSapm,
    archetypes: { ...base.archetypes, ...overrides.archetypes },
    jab: { ...base.jab, ...overrides.jab },
    punchPrior: { ...base.punchPrior, ...overrides.punchPrior },
    archetypeMultipliers: multipliers,
  };
}
