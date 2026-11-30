import { describe, expect, it } from 'vitest';
import { LM_STRIDE, POSE_LANDMARK, type PoseFrame } from '@shadowboxing/pose-recording';
import { COLLECT_MS, COUNTDOWN_MS, CalibrationRun } from './calibration-run';

const DIMS = { w: 1280, h: 720 };
const TOTAL_MS = COUNTDOWN_MS + COLLECT_MS + 500;
const FRAME_INTERVAL_MS = 33;

interface FrameOptions {
  headX?: number;
  noPerson?: boolean;
}

function frame(t: number, options: FrameOptions = {}): PoseFrame {
  if (options.noPerson) {
    return { t, lm: null, wlm: null };
  }
  const lm = Array.from({ length: 33 }, () => [0.5, 0.5, 0, 1, 1]).flat();
  const place = (index: number, px: number, py: number) => {
    lm[index * LM_STRIDE] = px / DIMS.w;
    lm[index * LM_STRIDE + 1] = py / DIMS.h;
  };
  place(POSE_LANDMARK.NOSE, options.headX ?? 640, 200);
  place(POSE_LANDMARK.LEFT_SHOULDER, 740, 330);
  place(POSE_LANDMARK.RIGHT_SHOULDER, 540, 330);
  return { t, lm, wlm: Array.from({ length: 33 * 3 }, () => 0) };
}

function frames(options: (t: number) => FrameOptions = () => ({})): PoseFrame[] {
  return Array.from({ length: Math.floor(TOTAL_MS / FRAME_INTERVAL_MS) + 1 }, (_, i) =>
    frame(i * FRAME_INTERVAL_MS, options(i * FRAME_INTERVAL_MS)),
  );
}

function runAll(run: CalibrationRun, input: PoseFrame[]) {
  return input.map((f) => run.addFrame(f));
}

describe('CalibrationRun', () => {
  it('counts down, collects and finishes with a calibration result', () => {
    const states = runAll(new CalibrationRun(DIMS), frames());
    expect(states[0]).toEqual({ phase: 'countdown', remainingMs: COUNTDOWN_MS });
    expect([...new Set(states.map((s) => s.phase))]).toEqual(['countdown', 'collecting', 'done']);
    expect(states.at(-1)).toMatchObject({ phase: 'done', result: { ok: true } });
  });

  it('only uses frames from the collecting window', () => {
    const input = frames((t) => (t < COUNTDOWN_MS ? { headX: 300 } : {}));
    const done = runAll(new CalibrationRun(DIMS), input).at(-1);
    if (done?.phase !== 'done' || !done.result.ok) {
      throw new Error('expected a successful calibration');
    }
    expect(done.result.calibration.H0.px).toBeCloseTo(640);
    expect(done.result.calibration.t0).toBeGreaterThanOrEqual(COUNTDOWN_MS);
  });

  it('reports a failure when nobody is visible', () => {
    const done = runAll(
      new CalibrationRun(DIMS),
      frames(() => ({ noPerson: true })),
    ).at(-1);
    expect(done).toMatchObject({ phase: 'done', result: { ok: false, reason: 'LOW_VISIBILITY' } });
  });

  it('keeps returning the final state after finishing', () => {
    const input = frames();
    const run = new CalibrationRun(DIMS);
    const done = runAll(run, input).at(-1);
    expect(run.addFrame(input[0]!)).toBe(done);
  });
});
