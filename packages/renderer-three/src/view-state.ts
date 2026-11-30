/** Figure states the renderer can show; mirrors the dodge detector states without importing them. */
export const POSE_VIEW_STATES = [
  'NEUTRAL',
  'DODGE_LEFT',
  'DODGE_RIGHT',
  'DUCK',
  'TRACKING_LOST',
] as const;

export type PoseViewDodgeState = (typeof POSE_VIEW_STATES)[number];

/** Plain data the app maps from the detector; the renderer holds no detection logic. */
export interface PoseViewState {
  state: PoseViewDodgeState;
  /** Whole-body shift in calibrated shoulder widths; positive = towards the user's left. */
  lateral: number;
  /** Whole-body shift in calibrated shoulder widths; positive = down. */
  vertical: number;
}

export const NEUTRAL_VIEW_STATE: PoseViewState = { state: 'NEUTRAL', lateral: 0, vertical: 0 };

/** Dodge states light up the figure for as long as they last. */
export function isHighlighted(state: PoseViewDodgeState): boolean {
  return state === 'DODGE_LEFT' || state === 'DODGE_RIGHT' || state === 'DUCK';
}
