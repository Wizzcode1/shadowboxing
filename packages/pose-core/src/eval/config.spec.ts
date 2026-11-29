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
  ])('rejects %s', (_name, raw) => {
    expect(() => resolveEvalConfig(raw)).toThrow(/Eval config/);
  });
});
