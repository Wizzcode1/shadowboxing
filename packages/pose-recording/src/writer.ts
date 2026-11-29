import { quantize, quantizeTime } from './quantize';
import {
  RecordingLineSchema,
  type Cue,
  type Mark,
  type PoseFrame,
  type RecordingHeader,
  type RecordingLine,
} from './schema';

/** Validates a line against the v1 schema and returns it as a single JSON line (no newline). */
export function serializeLine(line: RecordingLine): string {
  return JSON.stringify(RecordingLineSchema.parse(line));
}

export interface RecordingWriter {
  addFrame(frame: PoseFrame): void;
  addCue(cue: Cue): void;
  addMark(mark: Omit<Mark, 'src'>): void;
  /** Full recording as JSON Lines, terminated by a newline. */
  toString(): string;
}

export function createRecordingWriter(header: RecordingHeader): RecordingWriter {
  const lines: string[] = [serializeLine({ ...header, type: 'header' })];
  let lastFrameT = -Infinity;

  return {
    addFrame(frame) {
      const t = quantizeTime(frame.t);
      if (t < lastFrameT) {
        throw new RangeError(`Frame t=${t} is smaller than previous frame t=${lastFrameT}.`);
      }
      lines.push(
        serializeLine({
          type: 'frame',
          t,
          lm: frame.lm && frame.lm.map((value) => (value === null ? null : quantize(value))),
          wlm: frame.wlm && frame.wlm.map(quantize),
        }),
      );
      lastFrameT = t;
    },
    addCue(cue) {
      lines.push(serializeLine({ type: 'cue', t: quantizeTime(cue.t), label: cue.label }));
    },
    addMark(mark) {
      lines.push(
        serializeLine({ type: 'mark', t: quantizeTime(mark.t), label: mark.label, src: 'hotkey' }),
      );
    },
    toString() {
      return lines.join('\n') + '\n';
    },
  };
}
