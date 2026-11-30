import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gunzip, isGzip, parseRecording } from '@shadowboxing/pose-recording';
import { createDetector, DETECTABLE_LABELS, runDetector } from '../src/index';

const SCENARIO_DIR = fileURLToPath(new URL('../../../testdata/pose/dodges_cued', import.meta.url));

async function firstRecording(): Promise<string | null> {
  if (!existsSync(SCENARIO_DIR)) {
    return null;
  }
  const names = (await readdir(SCENARIO_DIR)).filter((name) => /\.pose\.jsonl(\.gz)?$/.test(name));
  const first = names.sort()[0];
  return first ? resolve(SCENARIO_DIR, first) : null;
}

const path = await firstRecording();

describe.skipIf(path === null)('default detector on a dodges_cued recording', () => {
  it('produces dodge events with frame timestamps in under 5 ms per frame', async () => {
    const bytes = new Uint8Array(await readFile(path!));
    const recording = parseRecording(
      isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes),
    );
    const detector = createDetector('default', recording);

    const startedAt = performance.now();
    const events = runDetector(detector, recording.frames);
    const msPerFrame = (performance.now() - startedAt) / recording.frames.length;
    console.info(
      `default detector: ${events.length} events, ${msPerFrame.toFixed(4)} ms/frame ` +
        `over ${recording.frames.length} recorded frames`,
    );

    const dodges = events.filter((e) => (DETECTABLE_LABELS as readonly string[]).includes(e.type));
    expect(dodges.length).toBeGreaterThan(0);

    const frameTimes = new Set(recording.frames.map((frame) => frame.t));
    expect(events.every((event) => frameTimes.has(event.t))).toBe(true);
    expect(events.map((e) => e.t)).toEqual([...events.map((e) => e.t)].sort((a, b) => a - b));
    expect(msPerFrame).toBeLessThan(5);
  });
});
