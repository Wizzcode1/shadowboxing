import type { RecordingLabel } from '@shadowboxing/pose-recording';

/** Left/right are from the user's perspective (ADR-0007). */
const HOTKEY_LABELS: Readonly<Record<string, RecordingLabel>> = {
  ArrowLeft: 'DODGE_LEFT',
  ArrowRight: 'DODGE_RIGHT',
  ArrowDown: 'DUCK',
  ' ': 'NEUTRAL',
};

export function keyToLabel(key: string): RecordingLabel | null {
  return Object.hasOwn(HOTKEY_LABELS, key) ? (HOTKEY_LABELS[key] ?? null) : null;
}
