import { z } from 'zod';
import { RecordingLineSchema } from './schema';

/** JSON Schema (draft 2020-12) of a single sbx-pose v1 line, as committed in `contracts/`. */
export function buildRecordingJsonSchema(): Record<string, unknown> {
  // io: 'input' keeps objects open (no additionalProperties: false): readers ignore unknown fields in v1.
  return z.toJSONSchema(RecordingLineSchema, { target: 'draft-2020-12', io: 'input' });
}

export function serializeRecordingJsonSchema(): string {
  return JSON.stringify(buildRecordingJsonSchema(), null, 2) + '\n';
}
