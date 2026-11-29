import type { z } from 'zod';
import {
  CueLineSchema,
  FrameLineSchema,
  HeaderLineSchema,
  MarkLineSchema,
  RECORDING_LINE_TYPES,
  type Recording,
  type RecordingLineType,
} from './schema';

export class RecordingParseError extends Error {
  readonly line: number;

  constructor(line: number, detail: string) {
    super(`Line ${line}: ${detail}`);
    this.name = 'RecordingParseError';
    this.line = line;
  }
}

const MAX_REPORTED_ISSUES = 3;

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, MAX_REPORTED_ISSUES)
    .map((issue) => `${issue.path.length > 0 ? issue.path.join('.') : '(root)'}: ${issue.message}`)
    .join('; ');
}

function isLineType(value: unknown): value is RecordingLineType {
  return (RECORDING_LINE_TYPES as readonly unknown[]).includes(value);
}

function parseWith<T>(schema: z.ZodType<T>, value: unknown, lineNumber: number): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new RecordingParseError(lineNumber, describeIssues(result.error));
  }
  return result.data;
}

function omitType<T extends { type: string }>(line: T): Omit<T, 'type'> {
  return Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'type')) as Omit<
    T,
    'type'
  >;
}

/**
 * Parses an sbx-pose v1 JSON Lines recording. Blank lines are skipped and unknown fields are ignored.
 * Throws {@link RecordingParseError} with a 1-based line number on invalid input.
 */
export function parseRecording(text: string): Recording {
  const rawLines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let header: Recording['header'] | undefined;
  const frames: Recording['frames'] = [];
  const cues: Recording['cues'] = [];
  const marks: Recording['marks'] = [];
  let lastFrameT = -Infinity;

  rawLines.forEach((raw, index) => {
    const lineNumber = index + 1;
    if (raw.trim() === '') {
      return;
    }

    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new RecordingParseError(lineNumber, 'invalid JSON');
    }

    const type =
      typeof value === 'object' && value !== null ? (value as { type?: unknown }).type : undefined;
    if (!isLineType(type)) {
      throw new RecordingParseError(
        lineNumber,
        `unknown line type ${JSON.stringify(type) ?? 'undefined'}`,
      );
    }

    if (header === undefined && type !== 'header') {
      throw new RecordingParseError(
        lineNumber,
        "missing header: first line must have type 'header'",
      );
    }

    switch (type) {
      case 'header': {
        if (header !== undefined) {
          throw new RecordingParseError(lineNumber, 'duplicate header');
        }
        header = omitType(parseWith(HeaderLineSchema, value, lineNumber));
        break;
      }
      case 'frame': {
        const frame = omitType(parseWith(FrameLineSchema, value, lineNumber));
        if (frame.t < lastFrameT) {
          throw new RecordingParseError(
            lineNumber,
            `frame t=${frame.t} is smaller than previous frame t=${lastFrameT}`,
          );
        }
        lastFrameT = frame.t;
        frames.push(frame);
        break;
      }
      case 'cue': {
        cues.push(omitType(parseWith(CueLineSchema, value, lineNumber)));
        break;
      }
      case 'mark': {
        marks.push(omitType(parseWith(MarkLineSchema, value, lineNumber)));
        break;
      }
    }
  });

  if (header === undefined) {
    throw new RecordingParseError(1, "missing header: first line must have type 'header'");
  }

  return { header, frames, cues, marks };
}
