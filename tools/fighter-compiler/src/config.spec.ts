import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPILER_CONFIG, resolveCompilerConfig } from './config';

describe('resolveCompilerConfig', () => {
  it('returns the spec start values by default', () => {
    const config = resolveCompilerConfig();
    expect(config).toEqual(DEFAULT_COMPILER_CONFIG);
    expect(config.filters).toEqual({ minFightMinutes: 45, minDistanceShare: 0.4 });
    expect(config.archetypes.powerMin).toBe(0.7);
    expect(config.jab).toEqual({ base: 0.3, tempoPowerSlope: 0.15, min: 0.15, max: 0.45 });
  });

  it('merges overrides section by section without mutating the defaults', () => {
    const config = resolveCompilerConfig({
      filters: { minFightMinutes: 60 },
      punchPrior: { CROSS: 0.5 },
      archetypeMultipliers: { power: { OVERHAND: 2 } },
    });
    expect(config.filters).toEqual({ minFightMinutes: 60, minDistanceShare: 0.4 });
    expect(config.punchPrior.CROSS).toBe(0.5);
    expect(config.punchPrior.LEAD_HOOK).toBe(0.27);
    expect(config.archetypeMultipliers.power).toEqual({
      REAR_HOOK: 1.3,
      OVERHAND: 2,
      REAR_UPPERCUT: 1.2,
    });
    expect(config.archetypeMultipliers.volume).toEqual({ CROSS: 1.2, LEAD_HOOK: 1.1 });
    expect(DEFAULT_COMPILER_CONFIG.filters.minFightMinutes).toBe(45);
    expect(DEFAULT_COMPILER_CONFIG.archetypeMultipliers.power.OVERHAND).toBe(1.6);
  });
});
