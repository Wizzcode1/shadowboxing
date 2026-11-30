import {
  PUNCH_TYPES,
  type Archetype,
  type FighterParams,
  type FighterTargets,
  type PunchMix,
  type Stance,
} from '@shadowboxing/game-core';
import { NON_JAB_PUNCHES, type CompilerConfig } from './config';
import type { FighterRow } from './rows';
import { clamp, percentileRank } from './stats';

export type SkipCode =
  'NO_ALIAS' | 'LOW_FIGHT_MINUTES' | 'LOW_DISTANCE_SHARE' | 'NO_TARGET_STRIKES';

export interface SkippedFighter {
  sourceId: string;
  name: string;
  code: SkipCode;
  reason: string;
}

/** Share of significant strikes landed at distance; 0 when no strikes were landed at all. */
export function distanceShare(row: FighterRow): number {
  const total = row.sigDistance + row.sigClinch + row.sigGround;
  return total === 0 ? 0 : row.sigDistance / total;
}

/** Returns why the fighter is excluded (docs/mvp2-spec.md §5.2), or `null` to keep. */
export function skipReason(
  row: FighterRow,
  hasAlias: boolean,
  config: CompilerConfig,
): Pick<SkippedFighter, 'code' | 'reason'> | null {
  if (!hasAlias) {
    return { code: 'NO_ALIAS', reason: 'no alias' };
  }
  const { minFightMinutes, minDistanceShare } = config.filters;
  if (row.fightMinutes < minFightMinutes) {
    return {
      code: 'LOW_FIGHT_MINUTES',
      reason: `fightMinutes ${row.fightMinutes} < ${minFightMinutes}`,
    };
  }
  const share = distanceShare(row);
  if (share < minDistanceShare) {
    return {
      code: 'LOW_DISTANCE_SHARE',
      reason: `distance share ${share.toFixed(3)} < ${minDistanceShare}`,
    };
  }
  if (row.sigHead + row.sigBody + row.sigLeg === 0) {
    return { code: 'NO_TARGET_STRIKES', reason: 'no significant strikes by target' };
  }
  return null;
}

export interface DerivedFeatures {
  kdPer15: number;
  koShare: number;
  exchangeRatio: number;
}

export function deriveFeatures(row: FighterRow, config: CompilerConfig): DerivedFeatures {
  return {
    kdPer15: (row.kd / row.fightMinutes) * 15,
    koShare: row.wins === 0 ? 0 : row.winsKo / row.wins,
    exchangeRatio: row.slpm / Math.max(row.sapm, config.minSapm),
  };
}

/** Percentile-rank parameters of the whole (already filtered) population, in input order. */
export function computeParams(
  rows: readonly FighterRow[],
  config: CompilerConfig,
): FighterParams[] {
  const features = rows.map((row) => deriveFeatures(row, config));
  const kdRank = percentileRank(features.map((f) => f.kdPer15));
  const koRank = percentileRank(features.map((f) => f.koShare));
  const powerRank = percentileRank(kdRank.map((kd, i) => 0.5 * kd + 0.5 * koRank[i]!));
  const tempo = percentileRank(rows.map((row) => row.slpm));
  const accuracy = percentileRank(rows.map((row) => row.strAcc));
  const defense = percentileRank(rows.map((row) => row.strDef));
  const aggression = percentileRank(features.map((f) => f.exchangeRatio));
  return rows.map((_, i) => ({
    tempo: tempo[i]!,
    accuracy: accuracy[i]!,
    power: powerRank[i]!,
    defense: defense[i]!,
    aggression: aggression[i]!,
  }));
}

/** First matching rule wins (docs/mvp2-spec.md §5.4). */
export function classifyArchetype(params: FighterParams, config: CompilerConfig): Archetype {
  const rules = config.archetypes;
  if (params.power >= rules.powerMin) {
    return 'power';
  }
  if (params.tempo >= rules.volumeTempoMin) {
    return 'volume';
  }
  if (params.aggression >= rules.pressureAggressionMin) {
    return 'pressure';
  }
  if (
    params.defense >= rules.counterDefenseMin &&
    params.aggression <= rules.counterAggressionMax
  ) {
    return 'counter';
  }
  return 'technician';
}

export function computeTargets(row: FighterRow): FighterTargets {
  const total = row.sigHead + row.sigBody + row.sigLeg;
  return {
    head: row.sigHead / total,
    body: row.sigBody / total,
    legs: row.sigLeg / total,
  };
}

export function jabShare(params: FighterParams, config: CompilerConfig): number {
  const { base, tempoPowerSlope, min, max } = config.jab;
  return clamp(base + tempoPowerSlope * (params.tempo - params.power), min, max);
}

/** Punch shares summing to 1 (docs/mvp2-spec.md §5.5). */
export function computePunchMix(
  archetype: Archetype,
  params: FighterParams,
  config: CompilerConfig,
): PunchMix {
  const jab = jabShare(params, config);
  const multipliers = config.archetypeMultipliers[archetype];
  const weights = NON_JAB_PUNCHES.map((type) => config.punchPrior[type] * (multipliers[type] ?? 1));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const mix = Object.fromEntries(PUNCH_TYPES.map((type) => [type, 0])) as PunchMix;
  mix.JAB = jab;
  NON_JAB_PUNCHES.forEach((type, i) => {
    mix[type] = ((1 - jab) * weights[i]!) / totalWeight;
  });
  return mix;
}

export function toStance(row: FighterRow, config: CompilerConfig): Stance {
  if (row.stance === 'Switch') {
    return config.switchStance;
  }
  return row.stance === 'Southpaw' ? 'southpaw' : 'orthodox';
}
