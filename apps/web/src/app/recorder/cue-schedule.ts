import {
  CUE_DISPLAY_MS,
  CUE_FREE_START_MS,
  MAX_RECORDING_MS,
  type CueLabel,
} from './recorder-config';

export interface ScheduledCue {
  /** Ms since recording start. */
  t: number;
  label: CueLabel;
}

export interface CueScheduleOptions {
  seed: number;
  labels: readonly CueLabel[];
  minGapMs: number;
  maxGapMs: number;
  /** No cue is scheduled before `startMs` plus the first gap. */
  startMs?: number;
  durationMs?: number;
}

/** mulberry32: small seedable PRNG returning floats in [0, 1). */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic cue sequence: the same options always give the same schedule. */
export function buildCueSchedule(options: CueScheduleOptions): ScheduledCue[] {
  const { seed, labels, minGapMs, maxGapMs } = options;
  const startMs = options.startMs ?? CUE_FREE_START_MS;
  const durationMs = options.durationMs ?? MAX_RECORDING_MS;
  if (labels.length === 0 || minGapMs <= 0 || maxGapMs < minGapMs) {
    throw new RangeError('Cue schedule needs labels and 0 < minGapMs <= maxGapMs.');
  }

  const random = createRng(seed);
  const schedule: ScheduledCue[] = [];
  let t = startMs;
  for (;;) {
    t += minGapMs + Math.floor(random() * (maxGapMs - minGapMs + 1));
    if (t > durationMs - CUE_DISPLAY_MS) {
      return schedule;
    }
    schedule.push({ t, label: labels[Math.floor(random() * labels.length)] as CueLabel });
  }
}
