import type { Cue, Mark, RecordingLabel } from '@shadowboxing/pose-recording';
import type { PoseEvent } from '../detector';
import type { PoseEventType } from '../pose-event-type';
import type { MatchingOptions } from './config';

/** Labels that a detector is expected to reproduce; `NEUTRAL` labels are never matched. */
export const DETECTABLE_LABELS = [
  'DODGE_LEFT',
  'DODGE_RIGHT',
  'DUCK',
] as const satisfies readonly (RecordingLabel & PoseEventType)[];

export type DetectableLabel = (typeof DETECTABLE_LABELS)[number];

export interface EvaluateOptions extends MatchingOptions {
  /** Recording duration in ms, used for the false-alarm rate. */
  durationMs: number;
  /** `neutral_*` scenario: every detected dodge is a false alarm and labels are ignored. */
  neutral?: boolean;
}

export interface LabelMetrics {
  tp: number;
  fp: number;
  fn: number;
  /** `null` when there were no detections / no expected labels. */
  precision: number | null;
  recall: number | null;
}

export interface LatencyStats {
  count: number;
  medianMs: number | null;
  p90Ms: number | null;
}

export interface EvaluationResult {
  perLabel: Record<DetectableLabel, LabelMetrics>;
  total: LabelMetrics;
  /** Sorted `cue → matched event` delays in ms. */
  latenciesMs: number[];
  latency: LatencyStats;
  durationMs: number;
  /** `null` when the duration is zero. */
  falseAlarmsPerMinute: number | null;
}

type Counts = Pick<LabelMetrics, 'tp' | 'fp' | 'fn'>;

interface Target {
  label: DetectableLabel;
  start: number;
  end: number;
  /** Cue timestamp; `null` for marks (no latency measured). */
  cueT: number | null;
  /** Tie-breaker for equally early deadlines. */
  t: number;
  matched: boolean;
}

function isDetectable(label: string): label is DetectableLabel {
  return (DETECTABLE_LABELS as readonly string[]).includes(label);
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

function toMetrics({ tp, fp, fn }: Counts): LabelMetrics {
  return { tp, fp, fn, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) };
}

function emptyCounts(): Record<DetectableLabel, Counts> {
  return {
    DODGE_LEFT: { tp: 0, fp: 0, fn: 0 },
    DODGE_RIGHT: { tp: 0, fp: 0, fn: 0 },
    DUCK: { tp: 0, fp: 0, fn: 0 },
  };
}

/** Median (mean of the two middle values for even counts) of an ascending array. */
function median(sorted: readonly number[]): number | null {
  const n = sorted.length;
  if (n === 0) return null;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Nearest-rank percentile of an ascending array. */
function percentile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null;
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]!;
}

function latencyStats(sortedLatencies: readonly number[]): LatencyStats {
  return {
    count: sortedLatencies.length,
    medianMs: median(sortedLatencies),
    p90Ms: percentile(sortedLatencies, 0.9),
  };
}

function buildResult(
  counts: Record<DetectableLabel, Counts>,
  latenciesMs: number[],
  durationMs: number,
): EvaluationResult {
  const total: Counts = { tp: 0, fp: 0, fn: 0 };
  const perLabel = {} as Record<DetectableLabel, LabelMetrics>;
  for (const label of DETECTABLE_LABELS) {
    const c = counts[label];
    total.tp += c.tp;
    total.fp += c.fp;
    total.fn += c.fn;
    perLabel[label] = toMetrics(c);
  }
  return {
    perLabel,
    total: toMetrics(total),
    latenciesMs,
    latency: latencyStats(latenciesMs),
    durationMs,
    falseAlarmsPerMinute: durationMs > 0 ? total.fp / (durationMs / 60_000) : null,
  };
}

function buildTargets(
  cues: readonly Cue[],
  marks: readonly Mark[],
  options: MatchingOptions,
): Target[] {
  const targets: Target[] = [];
  for (const cue of cues) {
    if (isDetectable(cue.label)) {
      targets.push({
        label: cue.label,
        start: cue.t + options.cueWindowStartMs,
        end: cue.t + options.cueWindowEndMs,
        cueT: cue.t,
        t: cue.t,
        matched: false,
      });
    }
  }
  for (const mark of marks) {
    if (isDetectable(mark.label)) {
      targets.push({
        label: mark.label,
        start: mark.t - options.markToleranceMs,
        end: mark.t + options.markToleranceMs,
        cueT: null,
        t: mark.t,
        matched: false,
      });
    }
  }
  return targets;
}

/**
 * Matches detector events with `cue`/`mark` labels (docs/mvp1-spec.md §7).
 *
 * An event matches a label of the same type whose window contains the event time; every event and
 * every label is used at most once. Events are processed in time order and each takes the free
 * label with the earliest window end, which yields a maximum matching. Unmatched events are false
 * positives (including duplicates and wrong labels), unmatched labels are false negatives. Events
 * other than dodges (e.g. `RETURN_NEUTRAL`) are ignored.
 */
export function evaluate(
  events: readonly PoseEvent[],
  cues: readonly Cue[],
  marks: readonly Mark[],
  options: EvaluateOptions,
): EvaluationResult {
  const counts = emptyCounts();
  const latencies: number[] = [];
  const dodgeEvents = events
    .filter((event): event is PoseEvent & { type: DetectableLabel } => isDetectable(event.type))
    .sort((a, b) => a.t - b.t);

  if (options.neutral) {
    for (const event of dodgeEvents) counts[event.type].fp += 1;
    return buildResult(counts, latencies, options.durationMs);
  }

  const targets = buildTargets(cues, marks, options);
  for (const event of dodgeEvents) {
    let best: Target | undefined;
    for (const target of targets) {
      if (target.matched || target.label !== event.type) continue;
      if (event.t < target.start || event.t > target.end) continue;
      if (!best || target.end < best.end || (target.end === best.end && target.t < best.t)) {
        best = target;
      }
    }
    if (best) {
      best.matched = true;
      counts[event.type].tp += 1;
      if (best.cueT !== null) latencies.push(event.t - best.cueT);
    } else {
      counts[event.type].fp += 1;
    }
  }
  for (const target of targets) {
    if (!target.matched) counts[target.label].fn += 1;
  }

  return buildResult(
    counts,
    latencies.sort((a, b) => a - b),
    options.durationMs,
  );
}

/** Pools several evaluations (counts, latencies and durations are summed, ratios recomputed). */
export function mergeEvaluations(results: readonly EvaluationResult[]): EvaluationResult {
  const counts = emptyCounts();
  const latencies: number[] = [];
  let durationMs = 0;
  for (const result of results) {
    for (const label of DETECTABLE_LABELS) {
      const { tp, fp, fn } = result.perLabel[label];
      counts[label].tp += tp;
      counts[label].fp += fp;
      counts[label].fn += fn;
    }
    latencies.push(...result.latenciesMs);
    durationMs += result.durationMs;
  }
  return buildResult(
    counts,
    latencies.sort((a, b) => a - b),
    durationMs,
  );
}

/** `neutral_*` scenarios (also accepts the kebab-case directory spelling `neutral-*`). */
export function isNeutralScenario(scenario: string | undefined): boolean {
  return scenario !== undefined && /^neutral[_-]/i.test(scenario);
}
