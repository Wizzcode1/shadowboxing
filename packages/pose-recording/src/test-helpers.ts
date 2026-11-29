import { LM_LENGTH, LM_PRESENCE_OFFSET, LM_STRIDE, WLM_LENGTH } from './landmarks';
import type { PoseFrame, RecordingHeader } from './schema';

export function makeHeader(overrides: Partial<RecordingHeader> = {}): RecordingHeader {
  return {
    format: 'sbx-pose',
    v: 1,
    landmarkSchema: 'mediapipe-pose-33',
    model: 'pose_landmarker_lite',
    mpVersion: '0.10.22',
    fps: 30,
    w: 1280,
    h: 720,
    displayMirrored: true,
    stance: 'orthodox',
    created: '2026-11-29T21:00:00.000Z',
    ...overrides,
  };
}

/** Deterministic, unquantized landmark data with `null` presence values when requested. */
export function makeFrame(t: number, seed = 1, nullPresence = false): PoseFrame {
  const lm = Array.from({ length: LM_LENGTH }, (_, i) =>
    nullPresence && i % LM_STRIDE === LM_PRESENCE_OFFSET
      ? null
      : Math.sin(seed * (i + 1)) * 0.987654321,
  );
  const wlm = Array.from({ length: WLM_LENGTH }, (_, i) => Math.cos(seed * (i + 1)) * 0.123456789);
  return { t, lm, wlm };
}
