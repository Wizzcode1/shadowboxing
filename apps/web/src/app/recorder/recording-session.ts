import {
  createRecordingWriter,
  gzip,
  type PoseFrame,
  type RecordingHeader,
  type RecordingLabel,
  type RecordingWriter,
} from '@shadowboxing/pose-recording';
import type { ScheduledCue } from './cue-schedule';
import {
  COUNTDOWN_MS,
  CUE_DISPLAY_MS,
  CUE_FREE_START_MS,
  HOLD_STILL_MS,
  MAX_RECORDING_MS,
  type CueLabel,
} from './recorder-config';

export type RecordingPhase = 'countdown' | 'hold' | 'recording';

export interface SessionSnapshot {
  phase: RecordingPhase;
  elapsedMs: number;
  /** Seconds left of the countdown (3, 2, 1), 0 afterwards. */
  countdownSeconds: number;
  frames: number;
  framesWithPerson: number;
  cues: number;
  marks: number;
  /** Cue whose prompt is currently displayed. */
  activeCue: CueLabel | null;
}

export interface FrameOutcome {
  /** Cue fired by this frame. */
  cue: CueLabel | null;
  /** The recording time limit was reached; the session accepts no more input. */
  limitReached: boolean;
}

export interface RecordingSessionOptions {
  header: RecordingHeader;
  /** Cues to fire in cue mode; empty in hotkey mode. */
  cues?: readonly ScheduledCue[];
  maxDurationMs?: number;
}

/**
 * One recording, driven by pose frames: their timestamps are the only clock, so cues, marks and
 * frames share a timeline. `t` of written lines is ms since the first frame.
 */
export class RecordingSession {
  private readonly writer: RecordingWriter;
  private readonly cues: readonly ScheduledCue[];
  private readonly maxDurationMs: number;
  private firstFrameT: number | null = null;
  private elapsedMs = 0;
  private nextCue = 0;
  private lastCueT = -Infinity;
  private lastCueLabel: CueLabel | null = null;
  private frames = 0;
  private framesWithPerson = 0;
  private cueCount = 0;
  private markCount = 0;
  private ended = false;

  constructor(options: RecordingSessionOptions) {
    this.writer = createRecordingWriter(options.header);
    this.cues = options.cues ?? [];
    this.maxDurationMs = options.maxDurationMs ?? MAX_RECORDING_MS;
  }

  addFrame(frame: PoseFrame): FrameOutcome {
    if (this.ended) {
      return { cue: null, limitReached: true };
    }
    this.firstFrameT ??= frame.t;
    this.elapsedMs = Math.max(this.elapsedMs, frame.t - this.firstFrameT);

    this.writer.addFrame({ ...frame, t: this.elapsedMs });
    this.frames++;
    if (frame.lm) {
      this.framesWithPerson++;
    }

    let cue: CueLabel | null = null;
    const next = this.cues[this.nextCue];
    if (next && next.t >= CUE_FREE_START_MS && next.t <= this.elapsedMs) {
      this.writer.addCue({ t: this.elapsedMs, label: next.label });
      this.cueCount++;
      this.nextCue++;
      this.lastCueT = this.elapsedMs;
      this.lastCueLabel = next.label;
      cue = next.label;
    }

    this.ended = this.elapsedMs >= this.maxDurationMs;
    return { cue, limitReached: this.ended };
  }

  /** Records a hotkey mark at the latest frame time; ignored before the calibration segment ends. */
  addMark(label: RecordingLabel): boolean {
    if (this.ended || this.elapsedMs < CUE_FREE_START_MS) {
      return false;
    }
    this.writer.addMark({ t: this.elapsedMs, label });
    this.markCount++;
    return true;
  }

  snapshot(): SessionSnapshot {
    const elapsed = this.elapsedMs;
    const phase: RecordingPhase =
      elapsed < COUNTDOWN_MS
        ? 'countdown'
        : elapsed < COUNTDOWN_MS + HOLD_STILL_MS
          ? 'hold'
          : 'recording';
    return {
      phase,
      elapsedMs: elapsed,
      countdownSeconds: phase === 'countdown' ? Math.ceil((COUNTDOWN_MS - elapsed) / 1000) : 0,
      frames: this.frames,
      framesWithPerson: this.framesWithPerson,
      cues: this.cueCount,
      marks: this.markCount,
      activeCue: elapsed - this.lastCueT < CUE_DISPLAY_MS ? this.lastCueLabel : null,
    };
  }

  /** Ends the session and returns the gzip-compressed `.pose.jsonl.gz` bytes. */
  finish(): Promise<Uint8Array<ArrayBuffer>> {
    this.ended = true;
    return gzip(this.writer.toString());
  }
}
