import type { DodgeState, Features } from '@shadowboxing/pose-core';
import type { PoseViewDodgeState, PoseViewState } from '@shadowboxing/renderer-three';

// Explicit so a new detector state fails to compile until the renderer knows it.
const VIEW_STATE: Record<DodgeState, PoseViewDodgeState> = {
  NEUTRAL: 'NEUTRAL',
  DODGE_LEFT: 'DODGE_LEFT',
  DODGE_RIGHT: 'DODGE_RIGHT',
  DUCK: 'DUCK',
  TRACKING_LOST: 'TRACKING_LOST',
};

/** Detector output → renderer input; without features the figure stays at its neutral place. */
export function toPoseViewState(state: DodgeState, features: Features | null): PoseViewState {
  if (!features || state === 'TRACKING_LOST') {
    return { state: VIEW_STATE[state], lateral: 0, vertical: 0 };
  }
  return { state: VIEW_STATE[state], lateral: features.lateral, vertical: features.vertical };
}
