import type { DodgeState, PoseEvent, PoseEventType } from '@shadowboxing/pose-core';

/** Number of events kept in the on-screen history. */
export const MAX_EVENTS = 20;

export interface DodgeStateView {
  symbol: string;
  label: string;
}

// The preview is mirrored, so the arrows point where the user sees themselves move.
export const STATE_VIEW: Record<DodgeState, DodgeStateView> = {
  NEUTRAL: { symbol: '●', label: 'Pozycja neutralna' },
  DODGE_LEFT: { symbol: '←', label: 'Unik w lewo' },
  DODGE_RIGHT: { symbol: '→', label: 'Unik w prawo' },
  DUCK: { symbol: '↓', label: 'Unik w dół' },
  TRACKING_LOST: { symbol: '✕', label: 'Utrata śledzenia' },
};

/** Shown instead of the detector state while a critical frame quality warning is active. */
export const PAUSED_VIEW: DodgeStateView = { symbol: '‖', label: 'Wstrzymane' };

export const EVENT_TEXT: Record<PoseEventType, string> = {
  DODGE_LEFT: 'Unik w lewo',
  DODGE_RIGHT: 'Unik w prawo',
  DUCK: 'Unik w dół',
  RETURN_NEUTRAL: 'Powrót do pozycji neutralnej',
  TRACKING_LOST: 'Utrata śledzenia',
  TRACKING_RESTORED: 'Odzyskanie śledzenia',
};

/** Prepends `events` (given in emission order) to a newest-first log capped at `MAX_EVENTS`. */
export function appendEvents(
  log: readonly PoseEvent[],
  events: readonly PoseEvent[],
): readonly PoseEvent[] {
  return [...events].reverse().concat(log).slice(0, MAX_EVENTS);
}
