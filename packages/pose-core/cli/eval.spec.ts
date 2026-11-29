import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG_PATH, runEvalCli } from './eval';
import { DEFAULT_EVAL_CONFIG, resolveEvalConfig } from '../src/eval/config';

const SYNTHETIC_DIR = fileURLToPath(new URL('../../../testdata/pose/_synthetic', import.meta.url));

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
