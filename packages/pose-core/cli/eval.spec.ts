import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRecordingWriter, gzip } from '@shadowboxing/pose-recording';
import { CONFIG_PATH, runEvalCli } from './eval';
import { DEFAULT_EVAL_CONFIG, resolveEvalConfig } from '../src/eval/config';
import { makeSyntheticFrames, SYNTHETIC_DIMS } from '../test/synthetic-frames';

const SYNTHETIC_DIR = fileURLToPath(new URL('../../../testdata/pose/_synthetic', import.meta.url));

/** 6 s recording: 3.5 s still, `DODGE_LEFT` cue, then the head moves 0.6 S0 to the user's left. */
function syntheticRecording(noPerson: boolean): string {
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
  makeSyntheticFrames(6000, (t) => ({
    head: { px: t >= 3700 && t < 4700 ? 760 : 640, py: 200 },
    noPerson,
  })).forEach((frame) => writer.addFrame(frame));
  writer.addCue({ t: 3500, label: 'DODGE_LEFT' });
  return writer.toString();
}

function capture() {
  const logs: string[] = [];
  const errors: string[] = [];
  return {
    logs,
    errors,
    output: { log: (m: string) => logs.push(m), error: (m: string) => errors.push(m) },
  };
}

let tempDir: string;

beforeAll(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'pose-eval-'));
});

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

describe('eval CLI', () => {
  it('evaluates the synthetic recording with the fake detector', async () => {
    const { logs, errors, output } = capture();
    const code = await runEvalCli(['--dir', SYNTHETIC_DIR, '--detector', 'fake'], output);
    const text = logs.join('\n');

    expect(code).toBe(0);
    expect(errors).toEqual([]);
    expect(text).toContain('minimal.pose.jsonl');
    expect(text).toContain('DODGE_LEFT');
    expect(text).toContain('TOTAL');
    expect(text).toContain('target (informational)');
  });

  it('writes the result as JSON with --out', async () => {
    const outPath = join(tempDir, 'result.json');
    const { output } = capture();
    const code = await runEvalCli(
      ['--dir', SYNTHETIC_DIR, '--detector', 'fake', '--out', outPath],
      output,
    );
    const json = JSON.parse(await readFile(outPath, 'utf8'));

    expect(code).toBe(0);
    expect(json.detector).toBe('fake');
    expect(json.files).toHaveLength(1);
    // fake emits DODGE_LEFT on the last frame (t=66.7): inside the mark window, outside the cue's.
    expect(json.summary.overall.total).toMatchObject({ tp: 1, fp: 0, fn: 1 });
    expect(json.summary.neutral).toBeNull();
  });

  it('fails with exit code 2 for an unknown detector', async () => {
    const { errors, output } = capture();
    const code = await runEvalCli(['--dir', SYNTHETIC_DIR, '--detector', 'nope'], output);
    expect(code).toBe(2);
    expect(errors.join('\n')).toMatch(/Unknown detector "nope".*fake/);
  });

  it('runs the default dodge detector and reports uncalibratable recordings as skipped', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pose-eval-default-'));
    try {
      const outPath = join(tempDir, 'default-result.json');
      await writeFile(join(dir, 'dodge.pose.jsonl.gz'), await gzip(syntheticRecording(false)));
      await writeFile(join(dir, 'nobody.pose.jsonl'), syntheticRecording(true), 'utf8');

      const { logs, errors, output } = capture();
      const code = await runEvalCli(['--dir', dir, '--out', outPath], output);
      const text = logs.join('\n');
      const json = JSON.parse(await readFile(outPath, 'utf8'));

      expect(code).toBe(0);
      expect(errors).toEqual([]);
      expect(text).toMatch(/SKIP nobody\.pose\.jsonl\n {2}Calibration failed \(LOW_VISIBILITY\)/);
      expect(text).toContain('Detector: default, recordings: 1, skipped: 1');
      expect(json.detector).toBe('default');
      expect(json.files.map((f: { file: string }) => f.file)).toEqual(['dodge.pose.jsonl.gz']);
      expect(json.skipped).toEqual([
        { file: 'nobody.pose.jsonl', reason: expect.stringContaining('LOW_VISIBILITY') },
      ]);
      expect(json.summary.overall.total).toMatchObject({ tp: 1, fp: 0, fn: 0 });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('fails with exit code 1 when every recording is skipped', async () => {
    const { logs, errors, output } = capture();
    const code = await runEvalCli(['--dir', SYNTHETIC_DIR, '--detector', 'default'], output);
    expect(code).toBe(1);
    expect(logs.join('\n')).toContain('SKIP minimal.pose.jsonl');
    expect(errors.join('\n')).toContain('No recording could be evaluated');
  });

  it('fails with exit code 2 for a directory without recordings', async () => {
    const { errors, output } = capture();
    const code = await runEvalCli(['--dir', tempDir, '--detector', 'fake'], output);
    expect(code).toBe(2);
    expect(errors.join('\n')).toContain('No *.pose.jsonl[.gz] recordings found');
  });

  it('fails with exit code 2 for invalid arguments', async () => {
    const { errors, output } = capture();
    expect(await runEvalCli(['--bogus'], output)).toBe(2);
    expect(errors.join('\n')).toContain('Usage: pnpm eval:pose');
  });

  it('ships a valid pose-eval.config.json', async () => {
    const raw = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
    expect(resolveEvalConfig(raw)).toEqual(DEFAULT_EVAL_CONFIG);
  });
});
