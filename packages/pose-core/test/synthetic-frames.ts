import {
  LM_LENGTH,
  LM_STRIDE,
  POSE_LANDMARK,
  WLM_LENGTH,
  WLM_STRIDE,
  type PoseFrame,
} from '@shadowboxing/pose-recording';

export const SYNTHETIC_DIMS = { w: 1280, h: 720 } as const;

export interface SyntheticPoseOptions {
  /** Frame timestamp in ms. */
  t: number;
  /** Head point (nose; ears are placed symmetrically around it) in image pixels. */
  head?: { px: number; py: number };
  /** Shoulder midpoint in image pixels. */
  shoulderCenter?: { px: number; py: number };
  shoulderWidthPx?: number;
  /** World-space trunk lean in degrees; positive = towards the user's left (image +x). */
  leanDeg?: number;
  /** Per-landmark `visibility` overrides; defaults to 1. */
  visibility?: Partial<Record<number, number>>;
  /** Produce a frame without a person. */
  noPerson?: boolean;
}

const EAR_OFFSET_PX = 40;
const TRUNK_LENGTH_M = 0.5;
const HALF_SHOULDER_M = 0.2;

/** Builds a frame in which only the nose, ears, shoulders and hips carry meaningful data. */
export function makeSyntheticFrame(options: SyntheticPoseOptions): PoseFrame {
  if (options.noPerson) {
    return { t: options.t, lm: null, wlm: null };
  }
  const { w, h } = SYNTHETIC_DIMS;
  const head = options.head ?? { px: 640, py: 200 };
  const center = options.shoulderCenter ?? { px: 640, py: 330 };
  const halfWidth = (options.shoulderWidthPx ?? 200) / 2;
  const lean = ((options.leanDeg ?? 0) * Math.PI) / 180;

  const lm = Array.from({ length: LM_LENGTH / LM_STRIDE }, (_, index) => [
    0.5,
    0.5,
    0,
    options.visibility?.[index] ?? 1,
    1,
  ]).flat();
  const place = (index: number, px: number, py: number) => {
    lm[index * LM_STRIDE] = px / w;
    lm[index * LM_STRIDE + 1] = py / h;
  };
  place(POSE_LANDMARK.NOSE, head.px, head.py);
  place(POSE_LANDMARK.LEFT_EAR, head.px + EAR_OFFSET_PX, head.py);
  place(POSE_LANDMARK.RIGHT_EAR, head.px - EAR_OFFSET_PX, head.py);
  place(POSE_LANDMARK.LEFT_SHOULDER, center.px + halfWidth, center.py);
  place(POSE_LANDMARK.RIGHT_SHOULDER, center.px - halfWidth, center.py);

  const wlm = new Array<number>(WLM_LENGTH).fill(0);
  const placeWorld = (index: number, x: number, y: number) => {
    wlm[index * WLM_STRIDE] = x;
    wlm[index * WLM_STRIDE + 1] = y;
  };
  const shoulderX = TRUNK_LENGTH_M * Math.sin(lean);
  const shoulderY = -TRUNK_LENGTH_M * Math.cos(lean);
  placeWorld(POSE_LANDMARK.LEFT_SHOULDER, shoulderX + HALF_SHOULDER_M, shoulderY);
  placeWorld(POSE_LANDMARK.RIGHT_SHOULDER, shoulderX - HALF_SHOULDER_M, shoulderY);
  placeWorld(POSE_LANDMARK.LEFT_HIP, 0.1, 0);
  placeWorld(POSE_LANDMARK.RIGHT_HIP, -0.1, 0);

  return { t: options.t, lm, wlm };
}

/** Frames at a fixed rate from t = 0; `perFrame` may vary the pose (e.g. to add head movement). */
export function makeSyntheticFrames(
  durationMs: number,
  perFrame: (t: number, index: number) => Omit<SyntheticPoseOptions, 't'> = () => ({}),
  fps = 30,
): PoseFrame[] {
  const count = Math.floor((durationMs / 1000) * fps) + 1;
  return Array.from({ length: count }, (_, index) => {
    const t = (index * 1000) / fps;
    return makeSyntheticFrame({ t, ...perFrame(t, index) });
  });
}
