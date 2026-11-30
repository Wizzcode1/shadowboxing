/** Matching windows between detector events and recording labels (docs/mvp1-spec.md §7). */
export interface MatchingOptions {
  /** A cue is matched by an event in `[cue.t + cueWindowStartMs, cue.t + cueWindowEndMs]`. */
  cueWindowStartMs: number;
  cueWindowEndMs: number;
  /** A mark is matched by an event in `mark.t ± markToleranceMs`. */
  markToleranceMs: number;
}

/** Target metric values, checked on the control set (false alarms: on `neutral_*` scenarios). */
export interface MetricTargets {
  recall: number;
  precision: number;
  /** Maximum false alarms per minute in `neutral_*` scenarios. */
  maxNeutralFalseAlarmsPerMinute: number;
}

/**
 * Scenario → number of its first recordings (in file name order) that form the tuning set. Every
 * other recording belongs to the control set.
 */
export type TuningSet = Record<string, number>;

export interface EvalConfig {
  matching: MatchingOptions;
  targets: MetricTargets;
  tuningSet: TuningSet;
}

export const DEFAULT_EVAL_CONFIG: EvalConfig = {
  matching: { cueWindowStartMs: 100, cueWindowEndMs: 1500, markToleranceMs: 250 },
  targets: { recall: 0.9, precision: 0.9, maxNeutralFalseAlarmsPerMinute: 1 },
  tuningSet: { dodges_cued: 1, neutral_idle: 1 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeSection<T extends object>(
  name: string,
  defaults: T,
  raw: unknown,
  isValid: (key: keyof T, value: number) => boolean,
): T {
  const result = { ...defaults };
  if (raw === undefined) {
    return result;
  }
  if (!isRecord(raw)) {
    throw new Error(`Eval config: "${name}" must be an object`);
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!(key in defaults)) {
      throw new Error(`Eval config: unknown key "${name}.${key}"`);
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || !isValid(key as keyof T, value)) {
      throw new Error(`Eval config: invalid value for "${name}.${key}"`);
    }
    result[key as keyof T] = value as T[keyof T];
  }
  return result;
}

/** A given tuning set replaces the default one as a whole. */
function resolveTuningSet(raw: unknown): TuningSet {
  if (raw === undefined) {
    return { ...DEFAULT_EVAL_CONFIG.tuningSet };
  }
  if (!isRecord(raw)) {
    throw new Error('Eval config: "tuningSet" must be an object');
  }
  for (const [scenario, count] of Object.entries(raw)) {
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      throw new Error(`Eval config: invalid value for "tuningSet.${scenario}"`);
    }
  }
  return { ...(raw as TuningSet) };
}

/** Merges a parsed JSON config over the defaults and validates it. */
export function resolveEvalConfig(raw: unknown = {}): EvalConfig {
  if (!isRecord(raw)) {
    throw new Error('Eval config: root must be an object');
  }
  for (const key of Object.keys(raw)) {
    if (key !== 'matching' && key !== 'targets' && key !== 'tuningSet') {
      throw new Error(`Eval config: unknown key "${key}"`);
    }
  }

  const matching = mergeSection(
    'matching',
    DEFAULT_EVAL_CONFIG.matching,
    raw['matching'],
    (_key, value) => value >= 0,
  );
  if (matching.cueWindowStartMs > matching.cueWindowEndMs) {
    throw new Error('Eval config: "matching.cueWindowStartMs" must not exceed "cueWindowEndMs"');
  }

  const targets = mergeSection(
    'targets',
    DEFAULT_EVAL_CONFIG.targets,
    raw['targets'],
    (key, value) =>
      key === 'maxNeutralFalseAlarmsPerMinute' ? value >= 0 : value >= 0 && value <= 1,
  );

  return { matching, targets, tuningSet: resolveTuningSet(raw['tuningSet']) };
}
