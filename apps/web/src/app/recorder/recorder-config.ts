import type { RecordingLabel, Stance } from '@shadowboxing/pose-recording';

export const RECORDER_MODES = ['cue', 'hotkey'] as const;
export type RecorderMode = (typeof RECORDER_MODES)[number];

/** Labels the recorder can prompt for (`NEUTRAL` is only a hotkey mark). */
export const CUE_LABELS = [
  'DODGE_LEFT',
  'DODGE_RIGHT',
  'DUCK',
] as const satisfies readonly RecordingLabel[];
export type CueLabel = (typeof CUE_LABELS)[number];

export const CUE_TEXT: Record<CueLabel, string> = {
  DODGE_LEFT: 'UNIK W LEWO',
  DODGE_RIGHT: 'UNIK W PRAWO',
  DUCK: 'DUCK',
};

/** Recording timeline (ms since recording start); docs/mvp1-spec.md §4. */
export const COUNTDOWN_MS = 3000;
export const HOLD_STILL_MS = 3000;
/** No cues or marks before this moment: countdown plus the still-in-guard calibration segment. */
export const CUE_FREE_START_MS = COUNTDOWN_MS + HOLD_STILL_MS;
export const CUE_DISPLAY_MS = 800;
export const MAX_RECORDING_MS = 5 * 60 * 1000;

export const DEFAULT_MIN_GAP_MS = 2000;
export const DEFAULT_MAX_GAP_MS = 4000;

export const SCENARIO_PATTERN = /^[a-z0-9_]+$/;

export interface RecorderConfig {
  scenario: string;
  stance: Stance;
  mode: RecorderMode;
  /** Cue mode only. */
  labels: readonly CueLabel[];
  minGapMs: number;
  maxGapMs: number;
  seed: number;
}

/** Returns user-facing (Polish) validation errors; empty when the config is usable. */
export function validateRecorderConfig(config: RecorderConfig): string[] {
  const errors: string[] = [];
  if (!SCENARIO_PATTERN.test(config.scenario)) {
    errors.push('Nazwa scenariusza: tylko małe litery a–z, cyfry i znak _.');
  }
  if (config.mode === 'cue') {
    if (config.labels.length === 0) {
      errors.push('Wybierz co najmniej jedną etykietę podpowiedzi.');
    }
    if (!Number.isInteger(config.minGapMs) || config.minGapMs < CUE_DISPLAY_MS) {
      errors.push(`Minimalny odstęp musi być liczbą całkowitą ≥ ${CUE_DISPLAY_MS} ms.`);
    } else if (!Number.isInteger(config.maxGapMs) || config.maxGapMs < config.minGapMs) {
      errors.push('Maksymalny odstęp musi być liczbą całkowitą ≥ minimalnego.');
    }
    if (!Number.isInteger(config.seed)) {
      errors.push('Ziarno RNG musi być liczbą całkowitą.');
    }
  }
  return errors;
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** `<scenario>_<yyyyMMdd-HHmmss>.pose.jsonl.gz`, in the local time of `date`. */
export function buildRecordingFileName(scenario: string, date: Date): string {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${scenario}_${day}-${time}.pose.jsonl.gz`;
}
