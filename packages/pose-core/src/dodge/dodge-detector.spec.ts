import { describe, expect, it } from 'vitest';
import type { PoseFrame } from '@shadowboxing/pose-recording';
import {
  makeSyntheticFrames,
  SYNTHETIC_DIMS,
  type SyntheticPoseOptions,
} from '../../test/synthetic-frames';
import { calibrate } from '../calibration/calibration';
import { runDetector, type PoseEvent } from '../detector';
import type { DodgeDetectorConfig } from './config';
import { DodgeDetector } from './dodge-detector';

type Pose = Omit<SyntheticPoseOptions, 't'>;

const MOVE_START = 1000;
const MOVE_END = 2000;
const FRAME_INTERVAL_MS = 1000 / 30;

// Baseline: head (640, 200), shoulder width S0 = 200 px.
const calibrationResult = calibrate(makeSyntheticFrames(2000), SYNTHETIC_DIMS);
if (!calibrationResult.ok) {
  throw new Error(`calibration failed: ${calibrationResult.reason}`);
}
const { calibration } = calibrationResult;

/** 3 s at 30 FPS: neutral, `pose` between MOVE_START and MOVE_END, neutral again. */
const framesWith = (pose: Pose): PoseFrame[] =>
  makeSyntheticFrames(3000, (t) => (t >= MOVE_START && t < MOVE_END ? pose : {}));

/**
 * The start values of docs/mvp1-spec.md §6 without a lean requirement: these tests cover the
 * pipeline (features, smoothing, state machine), independent of the tuned defaults.
 */
const START: Partial<DodgeDetectorConfig> = {
  lateralEnter: 0.35,
  lateralExit: 0.2,
  leanEnter: 0,
  leanExit: 0,
  minDurationMs: 60,
};

const detect = (pose: Pose, config: Partial<DodgeDetectorConfig> = START): PoseEvent[] =>
  runDetector(new DodgeDetector(calibration, SYNTHETIC_DIMS, config), framesWith(pose));

describe('DodgeDetector', () => {
  // The raw camera image is not mirrored: the user's left is towards increasing x.
  it.each([
    ['DODGE_LEFT', { head: { px: 760, py: 200 } }],
    ['DODGE_RIGHT', { head: { px: 520, py: 200 } }],
    ['DUCK', { head: { px: 640, py: 320 } }],
  ] as const)('detects %s and the return to neutral', (type, pose) => {
    const frames = framesWith(pose);
    const events = runDetector(new DodgeDetector(calibration, SYNTHETIC_DIMS, START), frames);

    expect(events.map((e) => e.type)).toEqual([type, 'RETURN_NEUTRAL']);
    const [dodge, back] = events as [PoseEvent, PoseEvent];
    // Smoothing and minDurationMs delay the event; it still carries a frame timestamp.
    expect(dodge.t).toBeGreaterThanOrEqual(MOVE_START + 60);
    expect(dodge.t).toBeLessThan(MOVE_START + 500);
    expect(back.t).toBeGreaterThanOrEqual(MOVE_END);
    expect(back.t).toBeLessThan(MOVE_END + 500);
    for (const event of events) {
      expect(frames.some((frame) => frame.t === event.t)).toBe(true);
    }
  });

  it('exposes the current state', () => {
    const detector = new DodgeDetector(calibration, SYNTHETIC_DIMS);
    expect(detector.state).toBe('NEUTRAL');

    const states = framesWith({ head: { px: 640, py: 320 } }).map((frame) => {
      detector.process(frame);
      return detector.state;
    });
    expect([...new Set(states)]).toEqual(['NEUTRAL', 'DUCK']);
    expect(states.at(-1)).toBe('NEUTRAL');
    expect(states[Math.floor((MOVE_END - 100) / FRAME_INTERVAL_MS)]).toBe('DUCK');
  });

  it('exposes the smoothed features of the last frame', () => {
    const detector = new DodgeDetector(calibration, SYNTHETIC_DIMS);
    expect(detector.features).toBeNull();

    const frames = framesWith({ head: { px: 760, py: 260 } });
    const atMoveEnd = Math.floor((MOVE_END - 100) / FRAME_INTERVAL_MS);
    frames.slice(0, atMoveEnd + 1).forEach((frame) => detector.process(frame));
    // 120 px left and 60 px down with S0 = 200 px, after the One Euro filter has settled.
    expect(detector.features?.t).toBe(frames[atMoveEnd]?.t);
    expect(detector.features?.lateral).toBeCloseTo(0.6, 2);
    expect(detector.features?.vertical).toBeCloseTo(0.3, 2);

    detector.process({ t: MOVE_END + 1, lm: null, wlm: null });
    expect(detector.features).toBeNull();
  });

  it('ignores movement below the thresholds', () => {
    expect(detect({ head: { px: 700, py: 250 } })).toEqual([]);
  });

  it('prefers DUCK when the head moves down and sideways', () => {
    expect(detect({ head: { px: 760, py: 320 } }).map((e) => e.type)).toEqual([
      'DUCK',
      'RETURN_NEUTRAL',
    ]);
  });

  it('reports tracking loss and restore when the person disappears', () => {
    const events = detect({ noPerson: true });
    expect(events.map((e) => e.type)).toEqual(['TRACKING_LOST', 'TRACKING_RESTORED']);

    const [lost, restored] = events as [PoseEvent, PoseEvent];
    expect(lost.t).toBeGreaterThan(MOVE_START + 300);
    expect(lost.t).toBeLessThanOrEqual(MOVE_START + 300 + 2 * FRAME_INTERVAL_MS);
    expect(restored.t).toBeCloseTo(MOVE_END, 6);
  });

  it('accepts threshold overrides', () => {
    const detector = new DodgeDetector(calibration, SYNTHETIC_DIMS, {
      ...START,
      lateralEnter: 0.2,
      lateralExit: 0.1,
    });
    const events = runDetector(detector, framesWith({ head: { px: 700, py: 200 } }));
    expect(events.map((e) => e.type)).toEqual(['DODGE_LEFT', 'RETURN_NEUTRAL']);
  });

  it('by default requires the trunk to lean with the head for a side dodge', () => {
    // Stepping sideways: the head moves 0.6 S0, the trunk stays upright.
    expect(detect({ head: { px: 760, py: 200 } }, {})).toEqual([]);
    expect(detect({ head: { px: 760, py: 200 }, leanDeg: -10 }, {})).toEqual([]);

    const types = (pose: Pose) => detect(pose, {}).map((e) => e.type);
    expect(types({ head: { px: 760, py: 200 }, leanDeg: 10 })).toEqual([
      'DODGE_LEFT',
      'RETURN_NEUTRAL',
    ]);
    expect(types({ head: { px: 520, py: 200 }, leanDeg: -10 })).toEqual([
      'DODGE_RIGHT',
      'RETURN_NEUTRAL',
    ]);
    // A small slip: 0.2 S0 and 6° are enough with the tuned thresholds.
    expect(types({ head: { px: 680, py: 200 }, leanDeg: 6 })).toEqual([
      'DODGE_LEFT',
      'RETURN_NEUTRAL',
    ]);
    expect(types({ head: { px: 640, py: 320 } })).toEqual(['DUCK', 'RETURN_NEUTRAL']);
  });

  it('processes a frame in well under 5 ms', () => {
    const frames = makeSyntheticFrames(120_000, (t) => ({
      head: { px: 640 + 150 * Math.sin(t / 400), py: 200 + 80 * Math.sin(t / 700) },
      noPerson: t % 10_000 > 9_500,
    }));
    const detector = new DodgeDetector(calibration, SYNTHETIC_DIMS);

    const startedAt = performance.now();
    const events = runDetector(detector, frames);
    const msPerFrame = (performance.now() - startedAt) / frames.length;

    console.info(
      `DodgeDetector: ${msPerFrame.toFixed(4)} ms/frame over ${frames.length} synthetic frames`,
    );
    expect(events.length).toBeGreaterThan(0);
    expect(msPerFrame).toBeLessThan(5);
  });
});
