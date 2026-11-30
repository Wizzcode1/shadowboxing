import { describe, expect, it } from 'vitest';
import { PUNCH_TYPES, type PunchType } from '../fighters/punch';
import type { Stance } from '../fighters/schema';
import { DEFAULT_FIGHT_CONFIG, resolveFightConfig } from './config';
import { PUNCH_SIDES, type DefenseState, type PunchSide } from './defense';
import { correctDefenses, punchSide } from './punch-rules';

describe('punchSide (spec §3)', () => {
  const table: Record<PunchType, Record<Stance, PunchSide>> = {
    JAB: { orthodox: 'CENTER', southpaw: 'CENTER' },
    CROSS: { orthodox: 'CENTER', southpaw: 'CENTER' },
    LEAD_HOOK: { orthodox: 'RIGHT', southpaw: 'LEFT' },
    LEAD_UPPERCUT: { orthodox: 'RIGHT', southpaw: 'LEFT' },
    REAR_HOOK: { orthodox: 'LEFT', southpaw: 'RIGHT' },
    REAR_UPPERCUT: { orthodox: 'LEFT', southpaw: 'RIGHT' },
    OVERHAND: { orthodox: 'LEFT', southpaw: 'RIGHT' },
  };

  for (const type of PUNCH_TYPES) {
    for (const stance of ['orthodox', 'southpaw'] as const) {
      it(`${type} from ${stance} arrives from ${table[type][stance]}`, () => {
        expect(punchSide(type, stance)).toBe(table[type][stance]);
      });
    }
  }
});

describe('correctDefenses (spec §6.3)', () => {
  const config = DEFAULT_FIGHT_CONFIG;
  const straight: DefenseState[] = ['DODGE_LEFT', 'DODGE_RIGHT', 'DUCK'];
  const sorted = (defenses: readonly DefenseState[]) => [...defenses].sort();

  it.each(['JAB', 'CROSS'] as const)('%s: any dodge or duck', (type) => {
    expect(sorted(correctDefenses(type, 'CENTER', config))).toEqual(sorted(straight));
  });

  it.each(['LEAD_HOOK', 'REAR_HOOK'] as const)('%s: only duck on both sides', (type) => {
    for (const side of ['LEFT', 'RIGHT'] as const) {
      expect(correctDefenses(type, side, config)).toEqual(['DUCK']);
    }
  });

  it.each(['LEAD_UPPERCUT', 'REAR_UPPERCUT'] as const)('%s: only side dodges', (type) => {
    for (const side of ['LEFT', 'RIGHT'] as const) {
      expect(sorted(correctDefenses(type, side, config))).toEqual(['DODGE_LEFT', 'DODGE_RIGHT']);
    }
  });

  it('OVERHAND: dodge away from the side of arrival', () => {
    expect(correctDefenses('OVERHAND', 'LEFT', config)).toEqual(['DODGE_RIGHT']);
    expect(correctDefenses('OVERHAND', 'RIGHT', config)).toEqual(['DODGE_LEFT']);
  });

  it('never accepts NONE as a defense', () => {
    for (const type of PUNCH_TYPES) {
      for (const side of PUNCH_SIDES) {
        expect(correctDefenses(type, side, config)).not.toContain('NONE');
        expect(correctDefenses(type, side, config).length).toBeGreaterThan(0);
      }
    }
  });
});

describe('resolveFightConfig', () => {
  it('returns the defaults without overrides', () => {
    expect(resolveFightConfig()).toEqual(DEFAULT_FIGHT_CONFIG);
  });

  it('carries the spec §6.2–§6.5 start values', () => {
    const config = resolveFightConfig();
    expect(config).toMatchObject({
      telegraphSlowMs: 1400,
      telegraphFastMs: 900,
      strikeMs: 150,
      recoverMs: 350,
      restSlowMs: 3500,
      restFastMs: 1500,
      restJitter: 0.2,
      comboGapMs: 250,
      comboTelegraphMinMs: 650,
      comboTelegraphFactor: 0.75,
      startDelayMs: 2000,
      lateGraceMs: 150,
      campingToleranceMs: 300,
      resumeDelayMs: 2000,
    });
    expect(config.punchPowerWeight).toEqual({
      JAB: 0.5,
      CROSS: 1,
      LEAD_HOOK: 1,
      REAR_HOOK: 1,
      LEAD_UPPERCUT: 0.9,
      REAR_UPPERCUT: 0.9,
      OVERHAND: 1,
    });
  });

  it('applies scalar overrides and ignores undefined ones', () => {
    const config = resolveFightConfig({ strikeMs: 200, recoverMs: undefined });
    expect(config.strikeMs).toBe(200);
    expect(config.recoverMs).toBe(DEFAULT_FIGHT_CONFIG.recoverMs);
  });

  it('merges per-punch records entry by entry', () => {
    const config = resolveFightConfig({
      punchPowerWeight: { JAB: 0.7 },
      correctDefenses: { LEAD_HOOK: { LEFT: ['DUCK', 'DODGE_LEFT'] } },
    });
    expect(config.punchPowerWeight.JAB).toBe(0.7);
    expect(config.punchPowerWeight.CROSS).toBe(1);
    expect(config.correctDefenses.LEAD_HOOK.LEFT).toEqual(['DUCK', 'DODGE_LEFT']);
    expect(config.correctDefenses.LEAD_HOOK.RIGHT).toEqual(['DUCK']);
    expect(config.correctDefenses.JAB).toEqual(DEFAULT_FIGHT_CONFIG.correctDefenses.JAB);
  });

  it('does not mutate the defaults', () => {
    resolveFightConfig({ punchPowerWeight: { JAB: 0.9 } });
    expect(DEFAULT_FIGHT_CONFIG.punchPowerWeight.JAB).toBe(0.5);
  });
});
