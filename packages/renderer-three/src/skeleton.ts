import {
  LANDMARK_COUNT,
  LM_STRIDE,
  WLM_STRIDE,
  type PoseFrame,
} from '@shadowboxing/pose-recording';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Connection = readonly [from: number, to: number];

/** Bones between landmark indices; the same list as MediaPipe `PoseLandmarker.POSE_CONNECTIONS`. */
export const POSE_CONNECTIONS: readonly Connection[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10],
  [11, 12],
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  [17, 19],
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  [18, 20],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [24, 26],
  [25, 27],
  [26, 28],
  [27, 29],
  [28, 30],
  [29, 31],
  [30, 32],
  [27, 31],
  [28, 32],
];

export interface SkeletonSegment {
  from: number;
  to: number;
  /** World position of `from` (meters, `wlm` axes). */
  start: Vec3;
  /** World position of `to` (meters, `wlm` axes). */
  end: Vec3;
}

/** Offset of `visibility` within one `lm` landmark. */
const LM_VISIBILITY_OFFSET = 3;

/** `wlm` carries no visibility, so it is read from the matching `lm` landmark. */
export function isJointVisible(lm: PoseFrame['lm'], index: number, minVisibility: number): boolean {
  if (!lm || index < 0 || index >= LANDMARK_COUNT) {
    return false;
  }
  return (lm[index * LM_STRIDE + LM_VISIBILITY_OFFSET] ?? 0) >= minVisibility;
}

export function readWorldJoint(wlm: readonly number[], index: number): Vec3 {
  const offset = index * WLM_STRIDE;
  return { x: wlm[offset] ?? 0, y: wlm[offset + 1] ?? 0, z: wlm[offset + 2] ?? 0 };
}

/** Bones of `POSE_CONNECTIONS` whose both joints are visible; empty without a person. */
export function buildSkeletonSegments(
  wlm: PoseFrame['wlm'],
  lm: PoseFrame['lm'],
  minVisibility: number,
): SkeletonSegment[] {
  if (!wlm) {
    return [];
  }
  return POSE_CONNECTIONS.filter(
    ([from, to]) =>
      isJointVisible(lm, from, minVisibility) && isJointVisible(lm, to, minVisibility),
  ).map(([from, to]) => ({
    from,
    to,
    start: readWorldJoint(wlm, from),
    end: readWorldJoint(wlm, to),
  }));
}
