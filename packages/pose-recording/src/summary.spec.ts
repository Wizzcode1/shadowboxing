import { describe, expect, it } from 'vitest';
import { formatSummary, summarizeRecording, type Recording } from './index';
import { makeFrame, makeHeader } from './test-helpers';

const recording: Recording = {
  header: makeHeader(),
  frames: [makeFrame(0), { t: 50, lm: null, wlm: null }, makeFrame(100), makeFrame(150)],
  cues: [
    { t: 10, label: 'DODGE_LEFT' },
    { t: 60, label: 'DODGE_LEFT' },
    { t: 90, label: 'DUCK' },
  ],
  marks: [{ t: 70, label: 'DODGE_RIGHT', src: 'hotkey' }],
};

describe('summarizeRecording', () => {
  it('computes counts, duration, effective FPS and person share', () => {
    expect(summarizeRecording(recording)).toEqual({
      frameCount: 4,
      durationMs: 150,
      effectiveFps: 20,
      personFramePercent: 75,
      cueCounts: { DODGE_LEFT: 2, DODGE_RIGHT: 0, DUCK: 1, NEUTRAL: 0 },
      markCounts: { DODGE_LEFT: 0, DODGE_RIGHT: 1, DUCK: 0, NEUTRAL: 0 },
    });
  });

  it('handles a recording without frames', () => {
    const summary = summarizeRecording({ ...recording, frames: [] });
    expect(summary).toMatchObject({
      frameCount: 0,
      durationMs: 0,
      effectiveFps: 0,
      personFramePercent: 0,
    });
  });
});

describe('formatSummary', () => {
  it('prints a readable summary', () => {
    expect(formatSummary(summarizeRecording(recording))).toBe(
      [
        'frames: 4',
        'duration: 0.15 s',
        'effective FPS: 20.0',
        'frames with person: 75.0%',
        'cues: DODGE_LEFT=2, DODGE_RIGHT=0, DUCK=1, NEUTRAL=0',
        'marks: DODGE_LEFT=0, DODGE_RIGHT=1, DUCK=0, NEUTRAL=0',
      ].join('\n'),
    );
  });
});
