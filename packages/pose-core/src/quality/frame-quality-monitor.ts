import type { PoseFrame } from '@shadowboxing/pose-recording';
import type { Calibration } from '../calibration/calibration';
import type { ImageDimensions } from '../geometry';
import {
  assessFrame,
  FRAME_WARNING_CODES,
  FRAME_WARNING_LEVEL,
  type FrameWarning,
  type FrameWarningCode,
} from './assess-frame';
import { resolveFrameQualityConfig, type FrameQualityConfig } from './config';

export interface FrameQualityMonitor {
  /** Assesses the frame and returns the warnings active at its time, most important first. */
  update(frame: PoseFrame, calibration: Calibration | null, dims: ImageDimensions): FrameWarning[];
  /** Forgets all warnings, e.g. when the frame clock restarts with a new camera stream. */
  reset(): void;
}

interface WarningTimer {
  active: boolean;
  /** Start of the current uninterrupted run of presence (inactive) or absence (active). */
  since: number | null;
}

/**
 * Debounces `assessFrame`: a warning becomes active after `activateMs` of uninterrupted presence
 * and clears after `clearMs` of uninterrupted absence. Driven only by frame timestamps.
 */
export function createFrameQualityMonitor(
  overrides?: Partial<FrameQualityConfig>,
): FrameQualityMonitor {
  const config = resolveFrameQualityConfig(overrides);
  const timers = new Map<FrameWarningCode, WarningTimer>();

  const reset = () => {
    timers.clear();
    for (const code of FRAME_WARNING_CODES) {
      timers.set(code, { active: false, since: null });
    }
  };
  reset();

  return {
    reset,
    update(frame, calibration, dims) {
      const present = new Set(assessFrame(frame, calibration, dims, config).map((w) => w.code));
      const active: FrameWarning[] = [];
      for (const code of FRAME_WARNING_CODES) {
        const timer = timers.get(code) as WarningTimer;
        // The timer measures presence while inactive and absence while active.
        if (present.has(code) === timer.active) {
          timer.since = null;
        } else {
          timer.since ??= frame.t;
          const limit = timer.active ? config.clearMs : config.activateMs;
          if (frame.t - timer.since >= limit) {
            timer.active = !timer.active;
            timer.since = null;
          }
        }
        if (timer.active) {
          active.push({ code, level: FRAME_WARNING_LEVEL[code] });
        }
      }
      return active;
    },
  };
}
