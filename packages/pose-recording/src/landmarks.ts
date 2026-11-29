/** MediaPipe Pose landmark indices (33 points). Left/right refer to the user's own body side. */
export const POSE_LANDMARK = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export type PoseLandmarkName = keyof typeof POSE_LANDMARK;

export const LANDMARK_COUNT = 33;

/** Values per normalized landmark in `lm`: x, y, z, visibility, presence. */
export const LM_STRIDE = 5;

/** Values per world landmark in `wlm`: x, y, z (meters). */
export const WLM_STRIDE = 3;

export const LM_LENGTH = LANDMARK_COUNT * LM_STRIDE;
export const WLM_LENGTH = LANDMARK_COUNT * WLM_STRIDE;

/** Offset of `presence` within one `lm` landmark; the only slot that may be `null`. */
export const LM_PRESENCE_OFFSET = 4;
