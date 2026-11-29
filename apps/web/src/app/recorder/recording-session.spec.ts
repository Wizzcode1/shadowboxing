import {
  LM_LENGTH,
  WLM_LENGTH,
  gunzip,
  parseRecording,
  type PoseFrame,
  type RecordingHeader,
} from '@shadowboxing/pose-recording';
import { buildCueSchedule } from './cue-schedule';
import { CUE_DISPLAY_MS, CUE_FREE_START_MS, CUE_LABELS } from './recorder-config';
import { RecordingSession } from './recording-session';

const HEADER: RecordingHeader = {
  format: 'sbx-pose',
  v: 1,
  landmarkSchema: 'mediapipe-pose-33',
  model: 'pose_landmarker_lite',
  mpVersion: '0.10.35',
  fps: 30,
  w: 1280,
  h: 720,
  displayMirrored: true,
  stance: 'orthodox',
  created: '2026-11-29T21:00:00.000Z',
  scenario: 'test',
};

const FRAME_INTERVAL_MS = 33.3;

function personFrame(t: number): PoseFrame {
  return {
    t,
    lm: Array.from({ length: LM_LENGTH }, (_, i) => (i % 5 === 4 ? null : 0.5)),
    wlm: Array.from({ length: WLM_LENGTH }, () => 0.1),
  };
}

const emptyFrame = (t: number): PoseFrame => ({ t, lm: null, wlm: null });

/** Feeds frames for `durationMs`; `sessionOffset` simulates a PoseService clock not starting at 0. */
function feed(session: RecordingSession, durationMs: number, sessionOffset = 5000): void {
  for (let elapsed = 0; elapsed <= durationMs; elapsed += FRAME_INTERVAL_MS) {
    const t = elapsed + sessionOffset;
    session.addFrame(elapsed % 1000 < 100 ? emptyFrame(t) : personFrame(t));
  }
}

describe('RecordingSession', () => {
  it('produces a valid recording with t relative to the first frame (30 s, cue mode)', async () => {
    const cues = buildCueSchedule({ seed: 7, labels: CUE_LABELS, minGapMs: 2000, maxGapMs: 4000 });
    const session = new RecordingSession({ header: HEADER, cues });
    feed(session, 30_000);

    const recording = parseRecording(await gunzip(await session.finish()));
    expect(recording.header).toEqual(HEADER);
    expect(recording.frames[0]?.t).toBe(0);
    expect(recording.frames.at(-1)?.t).toBeGreaterThan(29_900);
    expect(recording.cues.length).toBeGreaterThanOrEqual(5);
    expect(recording.marks).toHaveLength(0);
    expect(recording.frames.some((frame) => frame.lm === null)).toBe(true);
  });

  it('writes no cue in the first 6 s and cues match the schedule', async () => {
    const cues = buildCueSchedule({ seed: 3, labels: CUE_LABELS, minGapMs: 800, maxGapMs: 1000 });
    const session = new RecordingSession({ header: HEADER, cues });
    feed(session, 20_000);

    const recording = parseRecording(await gunzip(await session.finish()));
    expect(recording.cues.length).toBeGreaterThan(5);
    expect(recording.cues.every((cue) => cue.t >= CUE_FREE_START_MS)).toBe(true);
    recording.cues.forEach((cue, index) => {
      const scheduled = cues[index];
      expect(cue.label).toBe(scheduled?.label);
      expect(cue.t - (scheduled?.t ?? 0)).toBeLessThan(FRAME_INTERVAL_MS + 0.2);
    });
  });

  it('reports the phase, the active cue and the counters', () => {
    const session = new RecordingSession({
      header: HEADER,
      cues: [{ t: 7000, label: 'DODGE_LEFT' }],
    });
    const at = (t: number) => {
      session.addFrame(personFrame(t));
      return session.snapshot();
    };

    expect(at(0)).toMatchObject({ phase: 'countdown', countdownSeconds: 3 });
    expect(at(2500)).toMatchObject({ phase: 'countdown', countdownSeconds: 1 });
    expect(at(3000)).toMatchObject({ phase: 'hold', countdownSeconds: 0 });
    expect(at(6000)).toMatchObject({ phase: 'recording', activeCue: null });
    expect(at(7010)).toMatchObject({ activeCue: 'DODGE_LEFT', cues: 1 });
    expect(at(7010 + CUE_DISPLAY_MS)).toMatchObject({ activeCue: null });
    session.addFrame(emptyFrame(8000));
    expect(session.snapshot()).toMatchObject({ frames: 7, framesWithPerson: 6 });
  });

  it('returns the fired cue from addFrame', () => {
    const session = new RecordingSession({ header: HEADER, cues: [{ t: 7000, label: 'DUCK' }] });
    expect(session.addFrame(personFrame(0)).cue).toBeNull();
    expect(session.addFrame(personFrame(7000)).cue).toBe('DUCK');
    expect(session.addFrame(personFrame(7033)).cue).toBeNull();
  });

  it('records hotkey marks with src "hotkey" and the correct label', async () => {
    const session = new RecordingSession({ header: HEADER });
    session.addFrame(personFrame(0));
    session.addFrame(personFrame(7000));
    expect(session.addMark('DODGE_LEFT')).toBe(true);
    session.addFrame(personFrame(8000));
    session.addMark('DUCK');
    session.addFrame(personFrame(9000));
    session.addMark('NEUTRAL');

    const recording = parseRecording(await gunzip(await session.finish()));
    expect(recording.marks).toEqual([
      { t: 7000, label: 'DODGE_LEFT', src: 'hotkey' },
      { t: 8000, label: 'DUCK', src: 'hotkey' },
      { t: 9000, label: 'NEUTRAL', src: 'hotkey' },
    ]);
    expect(recording.cues).toHaveLength(0);
  });

  it('ignores marks during the countdown and calibration segment', () => {
    const session = new RecordingSession({ header: HEADER });
    session.addFrame(personFrame(0));
    expect(session.addMark('DUCK')).toBe(false);
    session.addFrame(personFrame(5900));
    expect(session.addMark('DUCK')).toBe(false);
    expect(session.snapshot().marks).toBe(0);
  });

  it('stops accepting input at the time limit', () => {
    const session = new RecordingSession({ header: HEADER, maxDurationMs: 10_000 });
    expect(session.addFrame(personFrame(0)).limitReached).toBe(false);
    expect(session.addFrame(personFrame(10_000)).limitReached).toBe(true);
    session.addFrame(personFrame(10_033));
    expect(session.snapshot().frames).toBe(2);
    expect(session.addMark('DUCK')).toBe(false);
  });
});
