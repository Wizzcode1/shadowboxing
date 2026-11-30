import { describe, expect, it } from 'vitest';
import { DEFAULT_EVAL_CONFIG, resolveEvalConfig } from './config';

describe('resolveEvalConfig', () => {
  it('returns the defaults for an empty config', () => {
    expect(resolveEvalConfig({})).toEqual(DEFAULT_EVAL_CONFIG);
    expect(resolveEvalConfig()).toEqual(DEFAULT_EVAL_CONFIG);
  });

  it('overrides only the given values', () => {
    const config = resolveEvalConfig({
      matching: { markToleranceMs: 300 },
      targets: { recall: 0.8 },
    });
    expect(config.matching).toEqual({ ...DEFAULT_EVAL_CONFIG.matching, markToleranceMs: 300 });
    expect(config.targets).toEqual({ ...DEFAULT_EVAL_CONFIG.targets, recall: 0.8 });
  });

  it('does not mutate the defaults', () => {
    resolveEvalConfig({ matching: { markToleranceMs: 1 } });
    expect(DEFAULT_EVAL_CONFIG.matching.markToleranceMs).toBe(250);
  });

  it('uses the first dodges_cued and neutral_idle recordings for tuning by default', () => {
    expect(resolveEvalConfig().tuningSet).toEqual({ dodges_cued: 1, neutral_idle: 1 });
  });

  it('replaces the tuning set as a whole', () => {
    expect(resolveEvalConfig({ tuningSet: { low_light: 2 } }).tuningSet).toEqual({ low_light: 2 });
    expect(resolveEvalConfig({ tuningSet: {} }).tuningSet).toEqual({});
    expect(DEFAULT_EVAL_CONFIG.tuningSet).toEqual({ dodges_cued: 1, neutral_idle: 1 });
  });

  it.each([
    ['non-object root', []],
    ['unknown root key', { foo: 1 }],
    ['unknown nested key', { matching: { foo: 1 } }],
    ['non-numeric value', { matching: { markToleranceMs: '250' } }],
    ['negative window', { matching: { cueWindowStartMs: -1 } }],
    ['inverted cue window', { matching: { cueWindowStartMs: 2000, cueWindowEndMs: 100 } }],
    ['ratio above 1', { targets: { recall: 1.5 } }],
    ['negative false-alarm limit', { targets: { maxNeutralFalseAlarmsPerMinute: -1 } }],
    ['non-object section', { targets: 5 }],
    ['non-object tuning set', { tuningSet: ['dodges_cued'] }],
    ['fractional tuning count', { tuningSet: { dodges_cued: 1.5 } }],
    ['negative tuning count', { tuningSet: { dodges_cued: -1 } }],
    ['non-numeric tuning count', { tuningSet: { dodges_cued: true } }],
  ])('rejects %s', (_name, raw) => {
    expect(() => resolveEvalConfig(raw)).toThrow(/Eval config/);
  });
});
