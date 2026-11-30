import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRecordingWriter, gzip } from '@shadowboxing/pose-recording';
import { makeSyntheticFrames, SYNTHETIC_DIMS } from '../test/synthetic-frames';
import { runFeaturesCli } from './features';

const SHIFT_T = 7000;

function capture() {
  const logs: string[] = [];
  const errors: string[] = [];
  return {
    logs,
    errors,
    output: { log: (m: string) => logs.push(m), error: (m: string) => errors.push(m) },
  };
}

/** 8 s recording: still until SHIFT_T, then the head moves 100 px (0.5 S0) towards the user's left. */
function syntheticRecording(): string {
  const writer = createRecordingWriter({
    format: 'sbx-pose',
    v: 1,
    landmarkSchema: 'mediapipe-pose-33',
    model: 'pose_landmarker_lite',
    mpVersion: '0.10.22',
    fps: 30,
    ...SYNTHETIC_DIMS,
    displayMirrored: true,
    stance: 'orthodox',
    created: '2026-11-30T10:00:00.000Z',
    scenario: 'dodges_cued',
  });
  makeSyntheticFrames(8000, (t) => ({
    head: { px: t >= SHIFT_T ? 740 : 640, py: 200 },
    noPerson: t > 6300 && t < 6400,
  })).forEach((frame) => writer.addFrame(frame));
  writer.addCue({ t: 6500, label: 'DODGE_LEFT' });
  writer.addMark({ t: 7010, label: 'DODGE_LEFT' });
  return writer.toString();
}

const parseCsv = (csv: string) => {
  const [header, ...rows] = csv.trimEnd().split('\n');
  const columns = header!.split(',');
  return rows.map((row) => {
    const cells = row.split(',');
    return Object.fromEntries(columns.map((column, i) => [column, cells[i]]));
  });
};

let tempDir: string;
let recordingPath: string;

beforeAll(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'pose-features-'));
  recordingPath = join(tempDir, 'synthetic.pose.jsonl.gz');
  await writeFile(recordingPath, await gzip(syntheticRecording()));
});

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

describe('pose:features CLI', () => {
  it('writes smoothed features with labels on the nearest frame', async () => {
    const outPath = join(tempDir, 'nested', 'features.csv');
    const { logs, errors, output } = capture();

    expect(await runFeaturesCli([recordingPath, '--out', outPath], output)).toBe(0);
    expect(errors).toEqual([]);
    expect(logs.join('\n')).toContain('Smoothed features written to');

    const csv = await readFile(outPath, 'utf8');
    expect(csv.split('\n')[0]).toBe('t,lateral,vertical,lean,shoulderLateral,cue,mark');
    const rows = parseCsv(csv);
    expect(rows).toHaveLength(241);

    expect(rows.find((r) => r['cue'] !== '')).toMatchObject({ t: '6500', cue: 'DODGE_LEFT' });
    expect(rows.find((r) => r['mark'] !== '')).toMatchObject({ t: '7000', mark: 'DODGE_LEFT' });
    expect(rows.filter((r) => r['cue'] !== '' || r['mark'] !== '')).toHaveLength(2);

    const gap = rows.filter((r) => r['lateral'] === '');
    expect(gap.length).toBeGreaterThan(0);
    expect(gap.every((r) => Number(r['t']) > 6300 && Number(r['t']) < 6400)).toBe(true);

    const atShift = rows.find((r) => r['t'] === String(SHIFT_T))!;
    expect(Number(atShift['lateral'])).toBeGreaterThan(0);
    expect(Number(atShift['lateral'])).toBeLessThan(0.5);
    expect(Number(rows.at(-1)!['lateral'])).toBeCloseTo(0.5, 2);
    expect(Number(rows.at(-1)!['vertical'])).toBeCloseTo(0, 3);
  });

  it('writes raw features with --raw', async () => {
    const outPath = join(tempDir, 'raw.csv');
    const { output } = capture();
    expect(await runFeaturesCli([recordingPath, '--out', outPath, '--raw'], output)).toBe(0);

    const atShift = parseCsv(await readFile(outPath, 'utf8')).find(
      (r) => r['t'] === String(SHIFT_T),
    )!;
    expect(Number(atShift['lateral'])).toBeCloseTo(0.5, 3);
  });

  it('prints the CSV to standard output without --out', async () => {
    const { logs, output } = capture();
    expect(await runFeaturesCli([recordingPath], output)).toBe(0);
    expect(logs.join('\n').startsWith('t,lateral,vertical,lean,shoulderLateral,cue,mark\n')).toBe(
      true,
    );
  });

  it('fails with exit code 1 when the recording cannot be calibrated', async () => {
    const path = join(tempDir, 'empty-person.pose.jsonl');
    const writer = createRecordingWriter({
      format: 'sbx-pose',
      v: 1,
      landmarkSchema: 'mediapipe-pose-33',
      model: 'pose_landmarker_lite',
      mpVersion: '0.10.22',
      fps: 30,
      ...SYNTHETIC_DIMS,
      displayMirrored: true,
      stance: 'orthodox',
      created: '2026-11-30T10:00:00.000Z',
    });
    makeSyntheticFrames(7000, () => ({ noPerson: true })).forEach((f) => writer.addFrame(f));
    await writeFile(path, writer.toString(), 'utf8');

    const { errors, output } = capture();
    expect(await runFeaturesCli([path], output)).toBe(1);
    expect(errors.join('\n')).toContain('Calibration failed: LOW_VISIBILITY');
  });

  it('fails with exit code 2 for invalid arguments', async () => {
    const { errors, output } = capture();
    expect(await runFeaturesCli([], output)).toBe(2);
    expect(await runFeaturesCli([recordingPath, '--bogus'], output)).toBe(2);
    expect(errors.join('\n')).toContain('Usage: pnpm pose:features');
  });
});
