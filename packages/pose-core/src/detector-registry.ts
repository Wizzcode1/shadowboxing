import type { PoseFrame, RecordingHeader } from '@shadowboxing/pose-recording';
import type { PoseDetector } from './detector';

/** Whole recording given to a factory, so detectors can calibrate from its beginning. */
export interface DetectorContext {
  header: RecordingHeader;
  frames: readonly PoseFrame[];
}

export type DetectorFactory = (context: DetectorContext) => PoseDetector;

/**
 * Thrown by a factory when its detector cannot run on the given recording (e.g. the calibration
 * failed). The message says why; callers skip the recording instead of treating it as a crash.
 */
export class DetectorUnavailableError extends Error {
  override readonly name = 'DetectorUnavailableError';
}

const factories = new Map<string, DetectorFactory>();

export function registerDetector(name: string, factory: DetectorFactory): void {
  if (factories.has(name)) {
    throw new Error(`Detector "${name}" is already registered`);
  }
  factories.set(name, factory);
}

export function createDetector(name: string, context: DetectorContext): PoseDetector {
  const factory = factories.get(name);
  if (!factory) {
    const available = listDetectors().join(', ') || '(none)';
    throw new Error(`Unknown detector "${name}". Registered detectors: ${available}`);
  }
  return factory(context);
}

export function listDetectors(): string[] {
  return [...factories.keys()].sort();
}
