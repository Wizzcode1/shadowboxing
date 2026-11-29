import { describe, expect, it } from 'vitest';
import { createRecordingWriter, gunzip, gzip, isGzip, parseRecording } from './index';
import { makeFrame, makeHeader } from './test-helpers';

describe('gzip / gunzip', () => {
  it('round-trips text', async () => {
    const text = 'zażółć gęślą jaźń\n'.repeat(1000);
    const compressed = await gzip(text);
    expect(isGzip(compressed)).toBe(true);
    expect(compressed.length).toBeLessThan(text.length);
    expect(await gunzip(compressed)).toBe(text);
  });

  it('round-trips a recording', async () => {
    const writer = createRecordingWriter(makeHeader());
    for (let i = 0; i < 30; i++) {
      writer.addFrame(makeFrame(i * 33.3, i + 1));
    }
    const text = writer.toString();
    const restored = await gunzip(await gzip(text));
    expect(restored).toBe(text);
    expect(parseRecording(restored).frames).toHaveLength(30);
  });

  it('handles empty input', async () => {
    expect(await gunzip(await gzip(''))).toBe('');
  });

  it('rejects data that is not gzip', async () => {
    const plain = new TextEncoder().encode('not gzip');
    expect(isGzip(plain)).toBe(false);
    await expect(gunzip(plain)).rejects.toThrow();
  });
});
