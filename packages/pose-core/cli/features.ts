import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  gunzip,
  isGzip,
  parseRecording,
  type Cue,
  type Mark,
  type PoseFrame,
  type Recording,
} from '@shadowboxing/pose-recording';
import {
  calibrateFromRecording,
  createFeatureSmoother,
  extractFeatures,
  FEATURE_KEYS,
  type Features,
} from '../src/index';

const USAGE =
  'Usage: pnpm pose:features <file> [--out <file.csv>] [--raw]\n' +
  '  <file>  sbx-pose recording (*.pose.jsonl or *.pose.jsonl.gz)\n' +
  '  --out   CSV output path (default: standard output)\n' +
  '  --raw   write raw features instead of One Euro smoothed ones';

export const CSV_COLUMNS = ['t', ...FEATURE_KEYS, 'cue', 'mark'] as const;

const FEATURE_DECIMALS = 5;

export interface FeaturesOutput {
  log(message: string): void;
  error(message: string): void;
}

async function loadRecording(path: string): Promise<Recording> {
  const bytes = new Uint8Array(await readFile(path));
  return parseRecording(isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes));
}

/** Index of the frame closest in time to `t`; frames are sorted by `t` and non-empty. */
function nearestFrameIndex(frames: readonly PoseFrame[], t: number): number {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid]!.t < t) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo > 0 && t - frames[lo - 1]!.t <= frames[lo]!.t - t ? lo - 1 : lo;
}

function labelsByFrame(
  frames: readonly PoseFrame[],
  labels: readonly (Cue | Mark)[],
): Map<number, string[]> {
  const byFrame = new Map<number, string[]>();
  for (const { t, label } of labels) {
    const index = nearestFrameIndex(frames, t);
    byFrame.set(index, [...(byFrame.get(index) ?? []), label]);
  }
  return byFrame;
}

/** Builds the feature CSV; throws when the recording cannot be calibrated. */
export function buildFeaturesCsv(recording: Recording, raw: boolean): string {
  const { frames, header } = recording;
  if (frames.length === 0) {
    throw new Error('Recording has no frames.');
  }
  const result = calibrateFromRecording(recording);
  if (!result.ok) {
    throw new Error(`Calibration failed: ${result.reason}`);
  }

  const dims = { w: header.w, h: header.h };
  const smoother = createFeatureSmoother();
  const cues = labelsByFrame(frames, recording.cues);
  const marks = labelsByFrame(frames, recording.marks);
  const featureCells = (features: Features | null) =>
    FEATURE_KEYS.map((key) => (features ? features[key].toFixed(FEATURE_DECIMALS) : ''));

  const rows = frames.map((frame, index) => {
    const extracted = extractFeatures(frame, result.calibration, dims);
    const features = raw ? extracted : smoother.update(extracted);
    return [
      String(frame.t),
      ...featureCells(features),
      (cues.get(index) ?? []).join('|'),
      (marks.get(index) ?? []).join('|'),
    ].join(',');
  });
  return [CSV_COLUMNS.join(','), ...rows].join('\n') + '\n';
}

/** Runs the feature export CLI. Returns the process exit code. */
export async function runFeaturesCli(
  argv: readonly string[],
  output: FeaturesOutput,
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      options: {
        out: { type: 'string' },
        raw: { type: 'boolean', default: false },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    output.error(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 1) {
    output.error(`Expected exactly one recording file.\n${USAGE}`);
    return 2;
  }

  let csv: string;
  try {
    csv = buildFeaturesCsv(await loadRecording(resolve(positionals[0]!)), values.raw);
    if (values.out === undefined) {
      output.log(csv.trimEnd());
      return 0;
    }
    const outPath = resolve(values.out);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, csv, 'utf8');
    const frameCount = csv.split('\n').length - 2;
    output.log(
      `${values.raw ? 'Raw' : 'Smoothed'} features written to ${outPath} (${frameCount} frames)`,
    );
    return 0;
  } catch (error) {
    output.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
