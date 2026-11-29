import { describe, expect, it } from 'vitest';
import type { Cue, Mark } from '@shadowboxing/pose-recording';
import type { PoseEvent } from '../detector';
import { DEFAULT_EVAL_CONFIG } from './config';
import {
  evaluate,
  isNeutralScenario,
  mergeEvaluations,
  type EvaluateOptions,
  type EvaluationResult,
} from './evaluate';

const options: EvaluateOptions = { ...DEFAULT_EVAL_CONFIG.matching, durationMs: 60_000 };

const left = (t: number): PoseEvent => ({ type: 'DODGE_LEFT', t });
const right = (t: number): PoseEvent => ({ type: 'DODGE_RIGHT', t });
const duck = (t: number): PoseEvent => ({ type: 'DUCK', t });
const cue = (t: number, label: Cue['label'] = 'DODGE_LEFT'): Cue => ({ t, label });
const mark = (t: number, label: Mark['label'] = 'DODGE_LEFT'): Mark => ({
  t,
  label,
  src: 'hotkey',
});

function counts(result: EvaluationResult) {
  const { tp, fp, fn } = result.total;
  return { tp, fp, fn };
}

describe('evaluate', () => {
  it('matches an event inside the cue window and measures latency', () => {
    const result = evaluate([left(1100)], [cue(1000)], [], options);
    expect(counts(result)).toEqual({ tp: 1, fp: 0, fn: 0 });
    expect(result.total.precision).toBe(1);
    expect(result.total.recall).toBe(1);
    expect(result.latenciesMs).toEqual([100]);
  });

  it('treats the cue window as inclusive at both ends', () => {
    expect(counts(evaluate([left(1100)], [cue(1000)], [], options)).tp).toBe(1);
    expect(counts(evaluate([left(2500)], [cue(1000)], [], options)).tp).toBe(1);
  });

  it.each([
    ['too early', 1099],
    ['too late', 2501],
  ])('counts an event outside the cue window (%s) as FP and the cue as FN', (_name, t) => {
    const result = evaluate([left(t)], [cue(1000)], [], options);
    expect(counts(result)).toEqual({ tp: 0, fp: 1, fn: 1 });
    expect(result.latenciesMs).toEqual([]);
  });

  it('counts a wrong label as FP for the event type and FN for the cue label', () => {
    const result = evaluate([right(1200)], [cue(1000, 'DODGE_LEFT')], [], options);
    expect(counts(result)).toEqual({ tp: 0, fp: 1, fn: 1 });
    expect(result.perLabel.DODGE_RIGHT.fp).toBe(1);
    expect(result.perLabel.DODGE_LEFT.fn).toBe(1);
  });

  it('matches a double detection once and counts the duplicate as FP', () => {
    const result = evaluate([left(1200), left(1300)], [cue(1000)], [], options);
    expect(counts(result)).toEqual({ tp: 1, fp: 1, fn: 0 });
    expect(result.latenciesMs).toEqual([200]);
    expect(result.total.precision).toBe(0.5);
  });

  it('reports all labels as FN when there are no events', () => {
    const result = evaluate([], [cue(1000), cue(5000, 'DUCK')], [mark(9000)], options);
    expect(counts(result)).toEqual({ tp: 0, fp: 0, fn: 3 });
    expect(result.total.precision).toBeNull();
    expect(result.total.recall).toBe(0);
    expect(result.latency).toEqual({ count: 0, medianMs: null, p90Ms: null });
  });

  it('reports all events as FP when there are no labels', () => {
    const result = evaluate([left(100), duck(200)], [], [], options);
    expect(counts(result)).toEqual({ tp: 0, fp: 2, fn: 0 });
    expect(result.total.recall).toBeNull();
    expect(result.falseAlarmsPerMinute).toBe(2);
  });

  it('matches marks within the symmetric tolerance without measuring latency', () => {
    expect(counts(evaluate([left(750)], [], [mark(1000)], options)).tp).toBe(1);
    expect(counts(evaluate([left(1250)], [], [mark(1000)], options)).tp).toBe(1);
    expect(counts(evaluate([left(1251)], [], [mark(1000)], options))).toEqual({
      tp: 0,
      fp: 1,
      fn: 1,
    });
    expect(evaluate([left(1000)], [], [mark(1000)], options).latenciesMs).toEqual([]);
  });

  it('uses each event for at most one label (close cues compete for events)', () => {
    const result = evaluate([left(1200)], [cue(1000), cue(1100)], [], options);
    expect(counts(result)).toEqual({ tp: 1, fp: 0, fn: 1 });
  });

  it('finds a maximum matching for overlapping windows', () => {
    // Event 1200 fits both cues, event 2550 fits only the later one: the first event must take the
    // earlier cue.
    const result = evaluate([left(1200), left(2550)], [cue(1000), cue(1100)], [], options);
    expect(counts(result)).toEqual({ tp: 2, fp: 0, fn: 0 });
  });

  it('ignores NEUTRAL labels and non-dodge events', () => {
    const events: PoseEvent[] = [
      { type: 'RETURN_NEUTRAL', t: 1500 },
      { type: 'TRACKING_LOST', t: 2000 },
      { type: 'TRACKING_RESTORED', t: 2500 },
    ];
    const result = evaluate(events, [cue(1000, 'NEUTRAL')], [mark(2000, 'NEUTRAL')], options);
    expect(counts(result)).toEqual({ tp: 0, fp: 0, fn: 0 });
  });

  it('does not depend on the order of the input events', () => {
    const result = evaluate([left(3300), left(1200)], [cue(1000), cue(3000)], [], options);
    expect(counts(result)).toEqual({ tp: 2, fp: 0, fn: 0 });
    expect(result.latenciesMs).toEqual([200, 300]);
  });

  it('counts every dodge as a false alarm in neutral scenarios, ignoring labels', () => {
    const result = evaluate(
      [left(1000), right(2000), duck(3000), { type: 'RETURN_NEUTRAL', t: 4000 }],
      [cue(900)],
      [],
      { ...options, durationMs: 120_000, neutral: true },
    );
    expect(counts(result)).toEqual({ tp: 0, fp: 3, fn: 0 });
    expect(result.falseAlarmsPerMinute).toBe(1.5);
  });

  it('returns null false-alarm rate for zero duration', () => {
    expect(
      evaluate([left(1)], [], [], { ...options, durationMs: 0 }).falseAlarmsPerMinute,
    ).toBeNull();
  });

  it('respects custom windows', () => {
    const custom = { ...options, cueWindowStartMs: 0, cueWindowEndMs: 200, markToleranceMs: 10 };
    expect(counts(evaluate([left(1200)], [cue(1000)], [], custom)).tp).toBe(1);
    expect(counts(evaluate([left(1201)], [cue(1000)], [], custom)).tp).toBe(0);
    expect(counts(evaluate([left(1011)], [], [mark(1000)], custom)).tp).toBe(0);
  });

  it('computes median and p90 of the latencies', () => {
    const cues = [0, 3000, 6000, 9000].map((t) => cue(t));
    const events = [left(200), left(3400), left(6200), left(9300)];
    const { latency } = evaluate(events, cues, [], options);
    expect(latency).toEqual({ count: 4, medianMs: 250, p90Ms: 400 });
  });

  it('breaks results down per label', () => {
    const result = evaluate(
      [left(1200), duck(3200), right(5000)],
      [cue(1000), cue(3000, 'DUCK'), cue(7000, 'DODGE_RIGHT')],
      [],
      options,
    );
    expect(result.perLabel.DODGE_LEFT).toMatchObject({ tp: 1, fp: 0, fn: 0 });
    expect(result.perLabel.DUCK).toMatchObject({ tp: 1, fp: 0, fn: 0 });
    expect(result.perLabel.DODGE_RIGHT).toMatchObject({ tp: 0, fp: 1, fn: 1 });
  });
});

describe('mergeEvaluations', () => {
  it('sums counts, pools latencies and durations, and recomputes ratios', () => {
    const a = evaluate([left(1200)], [cue(1000)], [], { ...options, durationMs: 30_000 });
    const b = evaluate([left(100), left(200)], [], [], { ...options, durationMs: 90_000 });
    const merged = mergeEvaluations([a, b]);
    expect(counts(merged)).toEqual({ tp: 1, fp: 2, fn: 0 });
    expect(merged.total.precision).toBeCloseTo(1 / 3);
    expect(merged.latenciesMs).toEqual([200]);
    expect(merged.durationMs).toBe(120_000);
    expect(merged.falseAlarmsPerMinute).toBe(1);
  });

  it('returns an empty result for no inputs', () => {
    const merged = mergeEvaluations([]);
    expect(counts(merged)).toEqual({ tp: 0, fp: 0, fn: 0 });
    expect(merged.falseAlarmsPerMinute).toBeNull();
  });
});

describe('isNeutralScenario', () => {
  it.each([
    ['neutral_idle', true],
    ['neutral-idle', true],
    ['Neutral_Walk', true],
    ['dodges_cued', false],
    ['_synthetic', false],
    [undefined, false],
  ])('%s -> %s', (name, expected) => {
    expect(isNeutralScenario(name)).toBe(expected);
  });
});
