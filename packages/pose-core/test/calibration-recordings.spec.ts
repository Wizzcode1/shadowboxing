import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gunzip, isGzip, parseRecording } from '@shadowboxing/pose-recording';
import { calibrateFromRecording } from '../src/calibration/calibration';

const TESTDATA_DIR = fileURLToPath(new URL('../../../testdata/pose', import.meta.url));
const EXCLUDED_SCENARIOS = ['tracking_loss'];

async function findRecordings(): Promise<string[]> {
  if (!existsSync(TESTDATA_DIR)) {
    return [];
  }
  const entries = await readdir(TESTDATA_DIR, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && /\.pose\.jsonl(\.gz)?$/.test(e.name))
    .map((e) => resolve(e.parentPath, e.name))
    .filter((path) => !relative(TESTDATA_DIR, path).startsWith('_'))
    .sort();
}

const files = await findRecordings();

describe.skipIf(files.length === 0)('calibrateFromRecording on recorded fixtures', () => {
  it.each(files.map((path) => [relative(TESTDATA_DIR, path), path] as const))(
    '%s',
    async (name, path) => {
      const bytes = new Uint8Array(await readFile(path));
      const recording = parseRecording(
        isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes),
      );
      const scenario = recording.header.scenario ?? name.split(sep)[0] ?? basename(path);
      if (EXCLUDED_SCENARIOS.includes(scenario)) {
        return;
      }

      const result = calibrateFromRecording(recording);
      expect(result.ok, JSON.stringify(result)).toBe(true);
    },
  );
});
