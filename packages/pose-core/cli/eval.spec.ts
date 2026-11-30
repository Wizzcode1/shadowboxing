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

/**
 * 9 s recording: 6.7 s still (recorder countdown and hold-still segment), `DODGE_LEFT` cue at 6.5 s,
 * then the head moves 0.6 S0 and the trunk leans 10° to the user's left for one second.
 */
function syntheticRecording(noPerson: boolean, scenario = 'dodges_cued'): string {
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
    scenario,
  });
  makeSyntheticFrames(9000, (t) => {
    const dodging = t >= 6700 && t < 7700;
    return { head: { px: dodging ? 760 : 640, py: 200 }, leanDeg: dodging ? 10 : 0, noPerson };
  }).forEach((frame) => writer.addFrame(frame));
  writer.addCue({ t: 6500, label: 'DODGE_LEFT' });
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

    // fake finds one of the two labels: the recall target is not met.
    expect(code).toBe(1);
    expect(errors).toEqual(['\nTargets not met: control recall']);
    expect(text).toContain('minimal.pose.jsonl');
    expect(text).toContain('DODGE_LEFT');
    expect(text).toContain('TOTAL');
    expect(text).toContain('Tuning set: no recordings');
    expect(text).toContain('Control set\n');
    expect(text).toMatch(/control recall\s+0\.50\s+>= 0\.9\s+NOT MET/);
    expect(text).toMatch(/control precision\s+1\.00\s+>= 0\.9\s+met/);
    expect(text).toMatch(/neutral false alarms\/min\s+-\s+<= 1\s+n\/a/);
  });

  it('writes the result as JSON with --out', async () => {
    const outPath = join(tempDir, 'result.json');
    const { output } = capture();
    const code = await runEvalCli(
      ['--dir', SYNTHETIC_DIR, '--detector', 'fake', '--out', outPath],
      output,
    );
    const json = JSON.parse(await readFile(outPath, 'utf8'));

    expect(code).toBe(1);
    expect(json.detector).toBe('fake');
    expect(json.files).toHaveLength(1);
    expect(json.files[0].set).toBe('control');
    // fake emits DODGE_LEFT on the last frame (t=66.7): inside the mark window, outside the cue's.
    expect(json.summary.overall.total).toMatchObject({ tp: 1, fp: 0, fn: 1 });
    expect(json.summary.control.total).toMatchObject({ tp: 1, fp: 0, fn: 1 });
    expect(json.summary.tuning).toBeNull();
    expect(json.summary.neutral).toBeNull();
    expect(json.summary.targets).toEqual([
      { name: 'control recall', actual: 0.5, goal: '>= 0.9', met: false },
      { name: 'control precision', actual: 1, goal: '>= 0.9', met: true },
      { name: 'neutral false alarms/min', actual: null, goal: '<= 1', met: null },
    ]);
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

  it('splits the recordings into the tuning and control sets and checks targets on the latter', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pose-eval-sets-'));
    try {
      const outPath = join(tempDir, 'sets-result.json');
      // Per pose-eval.config.json the first dodges_cued and neutral_idle recordings are for tuning.
      await writeFile(join(dir, 'a.pose.jsonl'), syntheticRecording(false), 'utf8');
      await writeFile(join(dir, 'b.pose.jsonl'), syntheticRecording(false), 'utf8');
      await writeFile(join(dir, 'c.pose.jsonl'), syntheticRecording(false, 'neutral_idle'), 'utf8');
      await writeFile(join(dir, 'd.pose.jsonl'), syntheticRecording(false, 'dodges_fast'), 'utf8');

      const { logs, errors, output } = capture();
      const code = await runEvalCli(['--dir', dir, '--out', outPath], output);
      const json = JSON.parse(await readFile(outPath, 'utf8'));

      expect(json.files.map((f: { file: string; set: string }) => [f.file, f.set])).toEqual([
        ['a.pose.jsonl', 'tuning'],
        ['b.pose.jsonl', 'control'],
        ['c.pose.jsonl', 'tuning'],
        ['d.pose.jsonl', 'control'],
      ]);
      // Tuning: one found dodge and the dodge in the neutral scenario, which is a false alarm.
      expect(json.summary.tuning.total).toMatchObject({ tp: 1, fp: 1, fn: 0 });
      expect(json.summary.control.total).toMatchObject({ tp: 2, fp: 0, fn: 0 });
      expect(json.summary.neutral.total).toMatchObject({ tp: 0, fp: 1, fn: 0 });
      expect(logs.join('\n')).toMatch(/control recall\s+1\.00\s+>= 0\.9\s+met/);

      // One false alarm in 9 s of a neutral scenario exceeds one per minute.
      expect(json.summary.targets.map((t: { met: boolean | null }) => t.met)).toEqual([
        true,
        true,
        false,
      ]);
      expect(errors).toEqual(['\nTargets not met: neutral false alarms/min']);
      expect(code).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('ignores the tuning set when checking recall and precision', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pose-eval-tuning-'));
    try {
      // The only dodges_cued recording is a tuning one: fake misses its cue, yet nothing is unmet.
      await writeFile(join(dir, 'a.pose.jsonl'), syntheticRecording(false), 'utf8');

      const { logs, errors, output } = capture();
      const code = await runEvalCli(['--dir', dir, '--detector', 'fake'], output);
      const text = logs.join('\n');

      expect(code).toBe(0);
      expect(errors).toEqual([]);
      expect(text).toContain('Control set: no recordings');
      expect(text).toMatch(/control recall\s+-\s+>= 0\.9\s+n\/a/);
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
