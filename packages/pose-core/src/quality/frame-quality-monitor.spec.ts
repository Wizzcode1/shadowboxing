import { describe, expect, it } from 'vitest';
import type { PoseFrame } from '@shadowboxing/pose-recording';
import { makeSyntheticFrame, SYNTHETIC_DIMS } from '../../test/synthetic-frames';
import { createFrameQualityMonitor } from './frame-quality-monitor';

const FRAME_MS = 100;

/** Feeds one frame per 100 ms from `from` to `to` (inclusive) and returns the last result. */
function feed(
  monitor: ReturnType<typeof createFrameQualityMonitor>,
  make: (t: number) => PoseFrame,
  from: number,
  to: number,
) {
  let result: ReturnType<typeof monitor.update> = [];
  for (let t = from; t <= to; t += FRAME_MS) {
    result = monitor.update(make(t), null, SYNTHETIC_DIMS);
  }
  return result;
}

const good = (t: number) => makeSyntheticFrame({ t });
const noPerson = (t: number) => makeSyntheticFrame({ t, noPerson: true });
const tooClose = (t: number) => makeSyntheticFrame({ t, shoulderWidthPx: 460 });

describe('createFrameQualityMonitor', () => {
  it('stays silent while the frame is fine', () => {
    expect(feed(createFrameQualityMonitor(), good, 0, 2000)).toEqual([]);
  });

  it('activates a warning only after it persisted for 500 ms', () => {
    const monitor = createFrameQualityMonitor();
    expect(feed(monitor, noPerson, 0, 400)).toEqual([]);
    expect(feed(monitor, noPerson, 500, 500)).toEqual([{ code: 'NO_PERSON', level: 'critical' }]);
  });

  it('ignores disturbances shorter than 500 ms', () => {
    const monitor = createFrameQualityMonitor();
    feed(monitor, good, 0, 1000);
    expect(feed(monitor, noPerson, 1100, 1400)).toEqual([]);
    expect(feed(monitor, good, 1500, 2000)).toEqual([]);
    // The interrupted run starts over: another 400 ms is still too short.
    expect(feed(monitor, noPerson, 2100, 2400)).toEqual([]);
    expect(feed(monitor, good, 2500, 4000)).toEqual([]);
  });

  it('keeps a warning for 500 ms after the frame improved, then clears it', () => {
    const monitor = createFrameQualityMonitor();
    feed(monitor, noPerson, 0, 1000);
    expect(feed(monitor, good, 1100, 1500)).toHaveLength(1);
    expect(feed(monitor, good, 1600, 1600)).toEqual([]);
  });

  it('keeps an active warning through short improvements', () => {
    const monitor = createFrameQualityMonitor();
    feed(monitor, noPerson, 0, 1000);
    feed(monitor, good, 1100, 1400);
    expect(feed(monitor, noPerson, 1500, 1500)).toHaveLength(1);
    expect(feed(monitor, good, 1600, 2000)).toHaveLength(1);
    expect(feed(monitor, good, 2100, 2100)).toEqual([]);
  });

  it('tracks warnings independently and lists the most important first', () => {
    const monitor = createFrameQualityMonitor();
    feed(monitor, tooClose, 0, 1000);
    const both = feed(
      monitor,
      (t) => makeSyntheticFrame({ t, shoulderWidthPx: 460, visibility: { 0: 0 } }),
      1100,
      1600,
    );
    expect(both.map((w) => w.code)).toEqual(['LOW_VISIBILITY', 'TOO_CLOSE']);
  });

  it('is driven by frame timestamps, not the wall clock', () => {
    const monitor = createFrameQualityMonitor();
    expect(monitor.update(noPerson(10_000), null, SYNTHETIC_DIMS)).toEqual([]);
    expect(monitor.update(noPerson(10_500), null, SYNTHETIC_DIMS)).toHaveLength(1);
  });

  it('forgets everything on reset', () => {
    const monitor = createFrameQualityMonitor();
    feed(monitor, noPerson, 0, 1000);
    monitor.reset();
    expect(monitor.update(good(0), null, SYNTHETIC_DIMS)).toEqual([]);
    expect(feed(monitor, noPerson, 100, 500)).toEqual([]);
  });

  it('honours custom debounce times', () => {
    const monitor = createFrameQualityMonitor({ activateMs: 200, clearMs: 200 });
    expect(feed(monitor, noPerson, 0, 200)).toHaveLength(1);
    expect(feed(monitor, good, 300, 500)).toEqual([]);
  });
});
