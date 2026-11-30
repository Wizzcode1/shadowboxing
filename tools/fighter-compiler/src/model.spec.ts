import type { Archetype, FighterParams } from '@shadowboxing/game-core';
import { describe, expect, it } from 'vitest';
import { makeRow } from '../test/helpers';
import { resolveCompilerConfig } from './config';
import {
  classifyArchetype,
  computeParams,
  computePunchMix,
  computeTargets,
  deriveFeatures,
  distanceShare,
  jabShare,
  skipReason,
  toStance,
} from './model';

const config = resolveCompilerConfig();

const params = (overrides: Partial<FighterParams> = {}): FighterParams => ({
  tempo: 0.5,
  accuracy: 0.5,
  power: 0.5,
  defense: 0.5,
  aggression: 0.5,
  ...overrides,
});

describe('skipReason (§5.2)', () => {
  it('keeps a fighter that passes every filter', () => {
    expect(skipReason(makeRow(), true, config)).toBeNull();
  });

  it('skips a fighter without alias', () => {
    expect(skipReason(makeRow(), false, config)?.code).toBe('NO_ALIAS');
  });

  it('skips too few fight minutes but keeps the exact limit', () => {
    expect(skipReason(makeRow({ fightMinutes: 44.9 }), true, config)?.code).toBe(
      'LOW_FIGHT_MINUTES',
    );
    expect(skipReason(makeRow({ fightMinutes: 45 }), true, config)).toBeNull();
  });

  it('skips a low share of distance strikes but keeps the exact limit', () => {
    const wrestler = makeRow({ sigDistance: 39, sigClinch: 31, sigGround: 30 });
    expect(skipReason(wrestler, true, config)?.code).toBe('LOW_DISTANCE_SHARE');
    expect(
      skipReason(makeRow({ sigDistance: 40, sigClinch: 30, sigGround: 30 }), true, config),
    ).toBeNull();
  });

  it('treats a fighter without any strike by position as a wrestler', () => {
    const row = makeRow({ sigDistance: 0, sigClinch: 0, sigGround: 0 });
    expect(distanceShare(row)).toBe(0);
    expect(skipReason(row, true, config)?.code).toBe('LOW_DISTANCE_SHARE');
  });

  it('skips a fighter without strikes by target', () => {
    const row = makeRow({ sigHead: 0, sigBody: 0, sigLeg: 0 });
    expect(skipReason(row, true, config)?.code).toBe('NO_TARGET_STRIKES');
  });

  it('reports the first failing rule in spec order', () => {
    const row = makeRow({ fightMinutes: 10, sigHead: 0, sigBody: 0, sigLeg: 0 });
    expect(skipReason(row, false, config)?.code).toBe('NO_ALIAS');
    expect(skipReason(row, true, config)?.code).toBe('LOW_FIGHT_MINUTES');
  });

  it('uses configured thresholds', () => {
    const strict = resolveCompilerConfig({ filters: { minFightMinutes: 200 } });
    expect(skipReason(makeRow({ fightMinutes: 150 }), true, strict)?.code).toBe(
      'LOW_FIGHT_MINUTES',
    );
  });

  it('describes the reason', () => {
    expect(skipReason(makeRow({ fightMinutes: 10 }), true, config)?.reason).toContain('10 < 45');
  });
});

describe('deriveFeatures (§5.3)', () => {
  it('computes kdPer15, koShare and exchangeRatio', () => {
    const features = deriveFeatures(
      makeRow({ kd: 4, fightMinutes: 60, wins: 8, winsKo: 2, slpm: 6, sapm: 3 }),
      config,
    );
    expect(features).toEqual({ kdPer15: 1, koShare: 0.25, exchangeRatio: 2 });
  });

  it('gives koShare 0 without wins', () => {
    expect(deriveFeatures(makeRow({ wins: 0, winsKo: 0 }), config).koShare).toBe(0);
  });

  it('floors sapm at 0.1 in exchangeRatio', () => {
    expect(deriveFeatures(makeRow({ slpm: 3, sapm: 0 }), config).exchangeRatio).toBeCloseTo(30);
    expect(deriveFeatures(makeRow({ slpm: 3, sapm: 0.05 }), config).exchangeRatio).toBeCloseTo(30);
  });
});

describe('computeParams (§5.3)', () => {
  // Rows A < B < C by slpm, strAcc and exchange ratio; defense in reverse order.
  // kdPer15 ranks: A 0, B 1, C 0.5; koShare ranks: A 0, B 0.5, C 1.
  const rows = [
    makeRow({
      slpm: 1,
      strAcc: 30,
      strDef: 60,
      sapm: 2,
      kd: 0,
      wins: 4,
      winsKo: 0,
      fightMinutes: 30,
    }),
    makeRow({
      slpm: 2,
      strAcc: 40,
      strDef: 50,
      sapm: 1,
      kd: 3,
      wins: 4,
      winsKo: 2,
      fightMinutes: 30,
    }),
    makeRow({
      slpm: 3,
      strAcc: 50,
      strDef: 40,
      sapm: 0.5,
      kd: 1,
      wins: 4,
      winsKo: 4,
      fightMinutes: 30,
    }),
  ];
  const result = computeParams(rows, config);

  it('tempo is the percentile of slpm', () => {
    expect(result.map((p) => p.tempo)).toEqual([0, 0.5, 1]);
  });

  it('accuracy is the percentile of strAcc', () => {
    expect(result.map((p) => p.accuracy)).toEqual([0, 0.5, 1]);
  });

  it('defense is the percentile of strDef', () => {
    expect(result.map((p) => p.defense)).toEqual([1, 0.5, 0]);
  });

  it('aggression is the percentile of the exchange ratio', () => {
    expect(result.map((p) => p.aggression)).toEqual([0, 0.5, 1]);
  });

  it('power is the percentile of the mean of the kd and ko percentiles, with ties', () => {
    // scores 0, 0.75, 0.75 -> ranks 0, 1.5, 1.5 -> 0, 0.75, 0.75
    expect(result.map((p) => p.power)).toEqual([0, 0.75, 0.75]);
  });

  it('gives 0.5 for every parameter of a single fighter', () => {
    expect(computeParams([makeRow()], config)[0]).toEqual(params());
  });

  it('does not depend on the order of the rows', () => {
    const reversed = computeParams([...rows].reverse(), config).reverse();
    expect(reversed).toEqual(result);
  });
});

describe('classifyArchetype (§5.4)', () => {
  const cases: [string, Partial<FighterParams>, Archetype][] = [
    ['power at the limit', { power: 0.7 }, 'power'],
    ['power wins over volume', { power: 0.9, tempo: 0.9 }, 'power'],
    ['power wins over pressure', { power: 0.9, aggression: 0.9 }, 'power'],
    ['volume at the limit', { tempo: 0.7 }, 'volume'],
    ['volume wins over pressure', { tempo: 0.8, aggression: 0.9 }, 'volume'],
    ['pressure at the limit', { aggression: 0.65 }, 'pressure'],
    ['counter at the limits', { defense: 0.65, aggression: 0.4 }, 'counter'],
    ['no counter above the aggression limit', { defense: 0.9, aggression: 0.41 }, 'technician'],
    ['no counter below the defense limit', { defense: 0.64, aggression: 0.1 }, 'technician'],
    ['technician otherwise', {}, 'technician'],
    [
      'just below power, volume and pressure',
      { power: 0.69, tempo: 0.69, aggression: 0.64 },
      'technician',
    ],
  ];
  it.each(cases)('%s', (_name, overrides, expected) => {
    expect(classifyArchetype(params(overrides), config)).toBe(expected);
  });

  it('uses configured thresholds', () => {
    const lax = resolveCompilerConfig({ archetypes: { powerMin: 0.4 } });
    expect(classifyArchetype(params({ power: 0.5 }), lax)).toBe('power');
  });
});

describe('computeTargets', () => {
  it('splits strikes by target into shares summing to 1', () => {
    const targets = computeTargets(makeRow({ sigHead: 70, sigBody: 20, sigLeg: 10 }));
    expect(targets).toEqual({ head: 0.7, body: 0.2, legs: 0.1 });
  });
});

describe('jabShare (§5.5)', () => {
  it('is 0.30 when tempo equals power', () => {
    expect(jabShare(params({ tempo: 0.6, power: 0.6 }), config)).toBeCloseTo(0.3);
  });

  it('follows 0.30 + 0.15 · (tempo − power)', () => {
    expect(jabShare(params({ tempo: 1, power: 0 }), config)).toBeCloseTo(0.45);
    expect(jabShare(params({ tempo: 0.2, power: 0.6 }), config)).toBeCloseTo(0.24);
  });

  it('is clamped to the configured range', () => {
    const steep = resolveCompilerConfig({ jab: { tempoPowerSlope: 1 } });
    expect(jabShare(params({ tempo: 1, power: 0 }), steep)).toBe(0.45);
    expect(jabShare(params({ tempo: 0, power: 1 }), steep)).toBe(0.15);
  });
});

describe('computePunchMix (§5.5)', () => {
  const neutral = params({ tempo: 0.5, power: 0.5 });
  const archetypes: Archetype[] = ['power', 'volume', 'pressure', 'counter', 'technician'];

  it.each(archetypes)('sums to 1 for %s', (archetype) => {
    const mix = computePunchMix(archetype, neutral, config);
    expect(Object.values(mix).reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 10);
  });

  it('keeps the jab share and spreads the rest by prior × multiplier (technician)', () => {
    const mix = computePunchMix('technician', neutral, config);
    const weights = {
      CROSS: 0.29 * 1.1,
      LEAD_HOOK: 0.27,
      REAR_HOOK: 0.24,
      LEAD_UPPERCUT: 0.06 * 1.2,
      REAR_UPPERCUT: 0.07,
      OVERHAND: 0.07,
    };
    const total = Object.values(weights).reduce((sum, w) => sum + w, 0);
    expect(mix.JAB).toBeCloseTo(0.3);
    for (const [type, weight] of Object.entries(weights)) {
      expect(mix[type as keyof typeof mix]).toBeCloseTo((0.7 * weight) / total, 10);
    }
  });

  it.each([
    ['power', 'REAR_HOOK', 'LEAD_HOOK', (1.3 * 0.24) / 0.27],
    ['power', 'OVERHAND', 'REAR_UPPERCUT', (1.6 * 0.07) / (1.2 * 0.07)],
    ['volume', 'CROSS', 'REAR_HOOK', (1.2 * 0.29) / 0.24],
    ['volume', 'LEAD_HOOK', 'REAR_HOOK', (1.1 * 0.27) / 0.24],
    ['pressure', 'LEAD_UPPERCUT', 'OVERHAND', 1.3 * (0.06 / 0.07)],
    ['pressure', 'REAR_HOOK', 'CROSS', (1.2 * 0.24) / 0.29],
    ['counter', 'CROSS', 'REAR_HOOK', (1.3 * 0.29) / 0.24],
    ['counter', 'LEAD_HOOK', 'REAR_HOOK', (1.2 * 0.27) / 0.24],
  ] as const)('%s multiplies %s relative to %s', (archetype, a, b, ratio) => {
    const mix = computePunchMix(archetype, neutral, config);
    expect(mix[a] / mix[b]).toBeCloseTo(ratio, 10);
  });

  it('uses the clamped jab share', () => {
    const mix = computePunchMix(
      'power',
      params({ tempo: 0, power: 1 }),
      resolveCompilerConfig({ jab: { tempoPowerSlope: 1 } }),
    );
    expect(mix.JAB).toBe(0.15);
  });
});

describe('toStance', () => {
  it('maps Orthodox and Southpaw directly', () => {
    expect(toStance(makeRow({ stance: 'Orthodox' }), config)).toBe('orthodox');
    expect(toStance(makeRow({ stance: 'Southpaw' }), config)).toBe('southpaw');
  });

  it('maps Switch to the configured stance (orthodox by default)', () => {
    expect(toStance(makeRow({ stance: 'Switch' }), config)).toBe('orthodox');
    const southpaw = resolveCompilerConfig({ switchStance: 'southpaw' });
    expect(toStance(makeRow({ stance: 'Switch' }), southpaw)).toBe('southpaw');
  });
});
