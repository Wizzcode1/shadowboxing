import { describe, expect, it } from 'vitest';
import { PUNCH_HAND, PUNCH_TYPES, type PunchType } from '../fighters/punch';
import type { FighterProfile, PunchMix } from '../fighters/schema';
import { DEFAULT_FIGHT_CONFIG, resolveFightConfig } from './config';
import { createAttackPlanner, type PlannedAttack } from './planner';
import { punchSide } from './punch-rules';
import { createRng } from './rng';

const MIX: PunchMix = {
  JAB: 0.25,
  CROSS: 0.19,
  LEAD_HOOK: 0.16,
  REAR_HOOK: 0.2,
  LEAD_UPPERCUT: 0.04,
  REAR_UPPERCUT: 0.06,
  OVERHAND: 0.1,
};

function fighter(
  params: Partial<FighterProfile['params']> = {},
  overrides: Partial<FighterProfile> = {},
): FighterProfile {
  return {
    id: 'test-fighter',
    name: 'Test Fighter',
    stance: 'orthodox',
    archetype: 'technician',
    params: { tempo: 0.5, accuracy: 0.5, power: 0.5, defense: 0.5, aggression: 0.5, ...params },
    targets: { head: 0.6, body: 0.3, legs: 0.1 },
    punchMix: MIX,
    ...overrides,
  };
}

function plan(profile: FighterProfile, seed: number, count: number, config = DEFAULT_FIGHT_CONFIG) {
  const planner = createAttackPlanner(profile, config, createRng(seed));
  return Array.from({ length: count }, () => planner.nextAttack());
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const ATTACKS = 10_000;

describe('createAttackPlanner', () => {
  it('is deterministic for the same seed and differs between seeds', () => {
    const profile = fighter();
    expect(plan(profile, 99, 200)).toEqual(plan(profile, 99, 200));
    expect(plan(profile, 99, 200)).not.toEqual(plan(profile, 100, 200));
  });

  it('plans 1–3 punches, first without gap and the rest with comboGapMs', () => {
    for (const attack of plan(fighter({ aggression: 1 }), 1, 2000)) {
      expect(attack.punches.length).toBeGreaterThanOrEqual(1);
      expect(attack.punches.length).toBeLessThanOrEqual(3);
      attack.punches.forEach((punch, index) => {
        expect(punch.gapBeforeMs).toBe(index === 0 ? 0 : DEFAULT_FIGHT_CONFIG.comboGapMs);
      });
    }
  });

  it('derives hand and side from the punch type and stance', () => {
    for (const stance of ['orthodox', 'southpaw'] as const) {
      for (const attack of plan(fighter({}, { stance }), 3, 500)) {
        for (const punch of attack.punches) {
          expect(punch.hand).toBe(PUNCH_HAND[punch.punch]);
          expect(punch.side).toBe(punchSide(punch.punch, stance));
        }
      }
    }
  });

  it('draws punch types in proportion to punchMix (± 0.02)', () => {
    const counts = Object.fromEntries(PUNCH_TYPES.map((type) => [type, 0])) as Record<
      PunchType,
      number
    >;
    let total = 0;
    for (const attack of plan(fighter(), 2024, ATTACKS)) {
      for (const punch of attack.punches) {
        counts[punch.punch]++;
        total++;
      }
    }
    for (const type of PUNCH_TYPES) {
      expect(Math.abs(counts[type] / total - MIX[type])).toBeLessThan(0.02);
    }
  });

  it('never plans a punch with zero share', () => {
    const profile = fighter(
      {},
      { punchMix: { ...MIX, OVERHAND: 0, JAB: MIX.JAB + MIX.OVERHAND } },
    );
    for (const attack of plan(profile, 8, 2000)) {
      for (const punch of attack.punches) expect(punch.punch).not.toBe('OVERHAND');
    }
  });

  it('lengthens series with aggression, matching the configured probabilities', () => {
    const lengths = (aggression: number) =>
      plan(fighter({ aggression }), 11, ATTACKS).map((attack) => attack.punches.length);
    const low = mean(lengths(0));
    const mid = mean(lengths(0.5));
    const high = mean(lengths(1));
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(high);

    const c = DEFAULT_FIGHT_CONFIG;
    const expected = (p2: number, p3: number) => 1 + p2 + p2 * p3;
    expect(low).toBeCloseTo(expected(c.comboChanceMin, c.tripleChanceMin), 1);
    expect(high).toBeCloseTo(expected(c.comboChanceMax, c.tripleChanceMax), 1);
  });

  it('shortens restMs with tempo and keeps it within the jitter range', () => {
    const c = DEFAULT_FIGHT_CONFIG;
    const rests = (tempo: number) => plan(fighter({ tempo }), 21, ATTACKS).map((a) => a.restMs);
    let previous = Infinity;
    for (const tempo of [0, 0.25, 0.5, 0.75, 1]) {
      const values = rests(tempo);
      const base = c.restSlowMs + (c.restFastMs - c.restSlowMs) * tempo;
      expect(Math.min(...values)).toBeGreaterThanOrEqual(base * (1 - c.restJitter));
      expect(Math.max(...values)).toBeLessThanOrEqual(base * (1 + c.restJitter));
      expect(Math.min(...values)).toBeLessThan(base * (1 - c.restJitter * 0.9));
      expect(Math.max(...values)).toBeGreaterThan(base * (1 + c.restJitter * 0.9));
      expect(mean(values)).toBeCloseTo(base, -2);
      expect(mean(values)).toBeLessThan(previous);
      previous = mean(values);
    }
  });

  it('sets telegraphMs per spec §6.2 (first punch) and the combo rule (following punches)', () => {
    const c = DEFAULT_FIGHT_CONFIG;
    for (const accuracy of [0, 0.3, 1]) {
      const first = c.telegraphSlowMs + (c.telegraphFastMs - c.telegraphSlowMs) * accuracy;
      const combo = Math.max(c.comboTelegraphMinMs, first * c.comboTelegraphFactor);
      let seenCombo = false;
      for (const attack of plan(fighter({ accuracy, aggression: 1 }), 4, 500)) {
        attack.punches.forEach((punch, index) => {
          expect(punch.telegraphMs).toBeCloseTo(index === 0 ? first : combo, 9);
          seenCombo ||= index > 0;
        });
      }
      expect(seenCombo).toBe(true);
    }
  });

  it('applies the comboTelegraphMinMs floor', () => {
    const config = resolveFightConfig({ comboTelegraphMinMs: 1000 });
    const attacks: PlannedAttack[] = plan(fighter({ accuracy: 1, aggression: 1 }), 6, 200, config);
    const followers = attacks.flatMap((attack) => attack.punches.slice(1));
    expect(followers.length).toBeGreaterThan(0);
    for (const punch of followers) expect(punch.telegraphMs).toBe(1000);
  });
});
