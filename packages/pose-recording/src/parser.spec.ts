import { describe, expect, it } from 'vitest';
import { LM_LENGTH, WLM_LENGTH, parseRecording, RecordingParseError } from './index';
import { makeHeader } from './test-helpers';

const HEADER = JSON.stringify({ type: 'header', ...makeHeader() });
const LM = Array.from({ length: LM_LENGTH }, () => 0.5);
const WLM = Array.from({ length: WLM_LENGTH }, () => 0.1);
const frameLine = (t: number, lm: unknown = LM, wlm: unknown = WLM) =>
  JSON.stringify({ type: 'frame', t, lm, wlm });

function expectLineError(text: string, line: number, detail: RegExp): void {
  let caught: unknown;
  try {
    parseRecording(text);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RecordingParseError);
  expect((caught as RecordingParseError).line).toBe(line);
  expect((caught as RecordingParseError).message).toMatch(new RegExp(`^Line ${line}: `));
  expect((caught as RecordingParseError).message).toMatch(detail);
}

describe('parseRecording — valid input', () => {
  it('parses header, frames, cues and marks', () => {
    const text = [
      HEADER,
      frameLine(0),
      JSON.stringify({ type: 'cue', t: 5, label: 'DUCK' }),
      frameLine(33.3, null, null),
      JSON.stringify({ type: 'mark', t: 40, label: 'DUCK', src: 'hotkey' }),
      frameLine(33.3),
    ].join('\n');

    const recording = parseRecording(text);

    expect(recording.header).toEqual(makeHeader());
    expect(recording.frames.map((frame) => frame.t)).toEqual([0, 33.3, 33.3]);
    expect(recording.frames[1]).toEqual({ t: 33.3, lm: null, wlm: null });
    expect(recording.cues).toEqual([{ t: 5, label: 'DUCK' }]);
    expect(recording.marks).toEqual([{ t: 40, label: 'DUCK', src: 'hotkey' }]);
  });

  it('ignores unknown fields', () => {
    const text = [
      JSON.stringify({ type: 'header', ...makeHeader(), futureField: true }),
      JSON.stringify({ type: 'frame', t: 0, lm: null, wlm: null, quality: 0.9 }),
    ].join('\n');

    const recording = parseRecording(text);

    expect(recording.header).not.toHaveProperty('futureField');
    expect(recording.frames[0]).toEqual({ t: 0, lm: null, wlm: null });
  });

  it('accepts null presence values', () => {
    const lm = LM.map((value, i) => (i % 5 === 4 ? null : value));
    expect(parseRecording([HEADER, frameLine(0, lm)].join('\n')).frames[0]?.lm).toEqual(lm);
  });

  it('accepts CRLF line endings, a BOM and blank lines', () => {
    const text = '\uFEFF' + [HEADER, '', frameLine(0), ''].join('\r\n');
    expect(parseRecording(text).frames).toHaveLength(1);
  });
});

describe('parseRecording — invalid input', () => {
  it('reports wrong lm length with the line number', () => {
    expectLineError([HEADER, frameLine(0), frameLine(1, LM.slice(1))].join('\n'), 3, /lm/);
  });

  it('reports wrong wlm length', () => {
    expectLineError([HEADER, frameLine(0, LM, WLM.slice(1))].join('\n'), 2, /wlm/);
  });

  it('reports null outside of presence slots', () => {
    const lm = LM.map((value, i) => (i === 0 ? null : value));
    expectLineError([HEADER, frameLine(0, lm)].join('\n'), 2, /presence/);
  });

  it('reports decreasing frame timestamps', () => {
    expectLineError([HEADER, frameLine(10), frameLine(9.9)].join('\n'), 3, /smaller than previous/);
  });

  it('reports a missing header', () => {
    expectLineError([frameLine(0)].join('\n'), 1, /missing header/);
    expectLineError('', 1, /missing header/);
  });

  it('reports an unknown line type', () => {
    expectLineError(
      [HEADER, JSON.stringify({ type: 'punch', t: 0 })].join('\n'),
      2,
      /unknown line type "punch"/,
    );
    expectLineError([HEADER, JSON.stringify({ t: 0 })].join('\n'), 2, /unknown line type/);
  });

  it('reports invalid JSON', () => {
    expectLineError([HEADER, '{"type":'].join('\n'), 2, /invalid JSON/);
  });

  it('reports a duplicate header', () => {
    expectLineError([HEADER, frameLine(0), HEADER].join('\n'), 3, /duplicate header/);
  });

  it('reports invalid header fields', () => {
    const header = JSON.stringify({ type: 'header', ...makeHeader(), v: 2 });
    expectLineError(header, 1, /v/);
  });

  it('reports an invalid label', () => {
    expectLineError(
      [HEADER, JSON.stringify({ type: 'cue', t: 0, label: 'JAB' })].join('\n'),
      2,
      /label/,
    );
  });

  it('counts blank lines in line numbers', () => {
    expectLineError([HEADER, '', '', frameLine(-1)].join('\n'), 4, /t/);
  });
});
