import { describe, expect, it } from 'vitest';
import {
  createRecordingWriter,
  parseRecording,
  quantize,
  quantizeTime,
  serializeLine,
} from './index';
import { makeFrame, makeHeader } from './test-helpers';

describe('serializeLine', () => {
  it('produces a single JSON line', () => {
    const line = serializeLine({ type: 'cue', t: 12.5, label: 'DUCK' });
    expect(line).toBe('{"type":"cue","t":12.5,"label":"DUCK"}');
    expect(line).not.toContain('\n');
  });

  it('drops unknown fields', () => {
    const line = serializeLine({ type: 'cue', t: 1, label: 'NEUTRAL', extra: 1 } as never);
    expect(JSON.parse(line)).toEqual({ type: 'cue', t: 1, label: 'NEUTRAL' });
  });

  it('rejects invalid lines', () => {
    expect(() => serializeLine({ type: 'frame', t: 0, lm: [1, 2, 3], wlm: null })).toThrow();
    expect(() => serializeLine({ type: 'cue', t: -1, label: 'DUCK' })).toThrow();
  });
});

describe('createRecordingWriter', () => {
  it('round-trips through parseRecording (after quantization)', () => {
    const header = makeHeader({ scenario: 'round-trip' });
    const frames = [
      makeFrame(0, 1),
      makeFrame(33.3333, 2, true),
      { t: 66.66, lm: null, wlm: null },
    ];
    const writer = createRecordingWriter(header);
    writer.addFrame(frames[0]!);
    writer.addCue({ t: 20.04, label: 'DODGE_LEFT' });
    writer.addFrame(frames[1]!);
    writer.addMark({ t: 50.01, label: 'DODGE_RIGHT' });
    writer.addFrame(frames[2]!);

    const parsed = parseRecording(writer.toString());

    expect(parsed.header).toEqual(header);
    expect(parsed.frames).toEqual(
      frames.map((frame) => ({
        t: quantizeTime(frame.t),
        lm: frame.lm && frame.lm.map((value) => (value === null ? null : quantize(value))),
        wlm: frame.wlm && frame.wlm.map(quantize),
      })),
    );
    expect(parsed.cues).toEqual([{ t: 20, label: 'DODGE_LEFT' }]);
    expect(parsed.marks).toEqual([{ t: 50, label: 'DODGE_RIGHT', src: 'hotkey' }]);
  });

  it('writes the header first and ends with a newline', () => {
    const text = createRecordingWriter(makeHeader()).toString();
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text.trim())).toMatchObject({ type: 'header', format: 'sbx-pose', v: 1 });
  });

  it('rejects frames with decreasing timestamps', () => {
    const writer = createRecordingWriter(makeHeader());
    writer.addFrame(makeFrame(100));
    expect(() => writer.addFrame(makeFrame(99))).toThrow(RangeError);
  });

  it('rejects an invalid header', () => {
    expect(() => createRecordingWriter(makeHeader({ w: 0 }))).toThrow();
  });
});
