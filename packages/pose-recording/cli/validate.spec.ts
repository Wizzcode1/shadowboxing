import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gzip, serializeRecordingJsonSchema } from '../src/index';
import { CONTRACT_PATH, readRecordingFile, validateFiles } from './validate';

const MINIMAL_PATH = fileURLToPath(
  new URL('../../../testdata/pose/_synthetic/minimal.pose.jsonl', import.meta.url),
);

function captureOutput() {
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
  tempDir = await mkdtemp(join(tmpdir(), 'pose-recording-'));
});

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

describe('contract', () => {
  it('committed JSON Schema is up to date (run `pnpm contracts:generate`)', async () => {
    const committed = (await readFile(CONTRACT_PATH, 'utf8')).replace(/\r\n/g, '\n');
    expect(committed).toBe(serializeRecordingJsonSchema());
  });
});

describe('minimal synthetic recording', () => {
  it('matches the documented content', async () => {
    const recording = await readRecordingFile(MINIMAL_PATH);
    expect(recording.frames).toHaveLength(3);
    expect(recording.frames.filter((frame) => frame.lm === null)).toHaveLength(1);
    expect(recording.cues).toHaveLength(1);
    expect(recording.marks).toHaveLength(1);
  });
});

describe('validateFiles', () => {
  it('prints a summary for the minimal recording', async () => {
    const { logs, errors, output } = captureOutput();
    expect(await validateFiles([MINIMAL_PATH], output)).toBe(0);
    expect(errors).toEqual([]);
    expect(logs[0]).toBe(
      [
        `OK ${MINIMAL_PATH}`,
        '  frames: 3',
        '  duration: 0.07 s',
        '  effective FPS: 30.0',
        '  frames with person: 66.7%',
        '  cues: DODGE_LEFT=1, DODGE_RIGHT=0, DUCK=0, NEUTRAL=0',
        '  marks: DODGE_LEFT=1, DODGE_RIGHT=0, DUCK=0, NEUTRAL=0',
      ].join('\n'),
    );
  });

  it('reads gzip-compressed recordings', async () => {
    const gzPath = join(tempDir, 'minimal.pose.jsonl.gz');
    await writeFile(gzPath, await gzip(await readFile(MINIMAL_PATH, 'utf8')));
    const { logs, output } = captureOutput();
    expect(await validateFiles([gzPath], output)).toBe(0);
    expect(logs[0]).toContain('frames: 3');
  });

  it('fails with the line number on invalid data', async () => {
    const badPath = join(tempDir, 'bad.pose.jsonl');
    await writeFile(badPath, '{"type":"frame","t":0,"lm":null,"wlm":null}\n');
    const { errors, output } = captureOutput();
    expect(await validateFiles([MINIMAL_PATH, badPath], output)).toBe(1);
    expect(errors[0]).toContain('Line 1: missing header');
  });

  it('fails for a missing file', async () => {
    const { output } = captureOutput();
    expect(await validateFiles([join(tempDir, 'missing.pose.jsonl')], output)).toBe(1);
  });

  it('requires at least one path', async () => {
    const { errors, output } = captureOutput();
    expect(await validateFiles([], output)).toBe(2);
    expect(errors[0]).toMatch(/Usage/);
  });
});
