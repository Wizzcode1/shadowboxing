import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gunzip, isGzip, parseRecording, type Recording } from '@shadowboxing/pose-recording';
import { calibrateFromRecording, createFrameQualityMonitor } from '../src/index';

const TESTDATA_DIR = fileURLToPath(new URL('../../../testdata/pose', import.meta.url));

/** A stretch without a person must be at least this long for the monitor to be expected to report it. */
const MIN_ABSENCE_MS = 1500;
const MAX_CRITICAL_FRACTION = 0.05;

async function loadScenario(scenario: string): Promise<Recording[]> {
  const dir = resolve(TESTDATA_DIR, scenario);
  if (!existsSync(dir)) {
    return [];
  }
  const names = (await readdir(dir)).filter((name) => /\.pose\.jsonl(\.gz)?$/.test(name)).sort();
  return Promise.all(
    names.map(async (name) => {
      const bytes = new Uint8Array(await readFile(resolve(dir, name)));
      return parseRecording(isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes));
    }),
  );
}

/** Runs the monitor over a recording, calibrated from its initial stand-still. */
function monitorRecording(recording: Recording) {
  const dims = { w: recording.header.w, h: recording.header.h };
  const result = calibrateFromRecording(recording);
  const calibration = result.ok ? result.calibration : null;
  const monitor = createFrameQualityMonitor();
  return recording.frames.map((frame) => ({
    frame,
    warnings: monitor.update(frame, calibration, dims),
  }));
}

const tracking = await loadScenario('tracking_loss');
const idle = await loadScenario('neutral_idle');
const cued = await loadScenario('dodges_cued');

describe.skipIf(tracking.length === 0)('frame quality on tracking_loss recordings', () => {
  it.each(tracking.map((recording, index) => [index, recording] as const))(
    'reports NO_PERSON in the stretches without a person (recording %i)',
    (_index, recording) => {
      const monitored = monitorRecording(recording);
      const absences: { from: number; to: number }[] = [];
      let start: number | null = null;
      for (const { frame } of monitored) {
        if (!frame.lm && start === null) {
          start = frame.t;
        } else if (frame.lm && start !== null) {
          absences.push({ from: start, to: frame.t });
          start = null;
        }
      }
      const lastFrame = monitored.at(-1)?.frame;
      if (start !== null && lastFrame) {
        absences.push({ from: start, to: lastFrame.t + 1 });
      }
      const long = absences.filter(({ from, to }) => to - from >= MIN_ABSENCE_MS);
      expect(long.length, 'the recording has no stretch without a person').toBeGreaterThan(0);

      for (const { from, to } of long) {
        const reported = monitored.some(
          ({ frame, warnings }) =>
            frame.t >= from &&
            frame.t < to &&
            warnings.some((warning) => warning.code === 'NO_PERSON'),
        );
        expect(reported, `no NO_PERSON between ${from} and ${to} ms`).toBe(true);
      }
    },
  );
});

describe.each([
  ['neutral_idle', idle],
  ['dodges_cued', cued],
])('frame quality on %s recordings', (_scenario, recordings) => {
  describe.skipIf(recordings.length === 0)('critical warnings', () => {
    it.each(recordings.map((recording, index) => [index, recording] as const))(
      'cover at most 5% of the time (recording %i)',
      (_index, recording) => {
        const monitored = monitorRecording(recording);
        const critical = monitored.filter(({ warnings }) =>
          warnings.some((warning) => warning.level === 'critical'),
        ).length;
        const fraction = critical / monitored.length;
        console.info(
          `critical warnings: ${(fraction * 100).toFixed(1)}% of ${monitored.length} frames`,
        );
        expect(fraction).toBeLessThanOrEqual(MAX_CRITICAL_FRACTION);
      },
    );
  });
});
