import { z } from 'zod';
import { LM_LENGTH, LM_PRESENCE_OFFSET, LM_STRIDE, WLM_LENGTH } from './landmarks';

export const RECORDING_FORMAT = 'sbx-pose';
export const RECORDING_VERSION = 1;
export const LANDMARK_SCHEMA = 'mediapipe-pose-33';

export const RECORDING_LABELS = ['DODGE_LEFT', 'DODGE_RIGHT', 'DUCK', 'NEUTRAL'] as const;
export const STANCES = ['orthodox', 'southpaw'] as const;

const timestamp = z.number().nonnegative().describe('Milliseconds since recording start.');
const label = z.enum(RECORDING_LABELS).describe('Left/right from the user perspective.');

export const HeaderLineSchema = z
  .object({
    type: z.literal('header'),
    format: z.literal(RECORDING_FORMAT),
    v: z.literal(RECORDING_VERSION),
    landmarkSchema: z.literal(LANDMARK_SCHEMA),
    model: z.string().min(1),
    mpVersion: z.string().min(1),
    fps: z.number().positive(),
    w: z.number().int().positive(),
    h: z.number().int().positive(),
    displayMirrored: z.boolean(),
    stance: z.enum(STANCES),
    created: z.iso.datetime({ offset: true }),
    scenario: z.string().optional(),
  })
  .meta({ title: 'header', description: 'First line of a recording.' });

const normalizedLandmarks = z
  .array(z.number().nullable())
  .length(LM_LENGTH)
  .superRefine((values, ctx) => {
    values.forEach((value, index) => {
      if (value === null && index % LM_STRIDE !== LM_PRESENCE_OFFSET) {
        ctx.addIssue({
          code: 'custom',
          message: 'only presence values may be null',
          path: [index],
        });
      }
    });
  })
  .describe(
    '33 x [x, y, z, visibility, presence], normalized, raw (non-mirrored) image space; only presence may be null.',
  );

const worldLandmarks = z.array(z.number()).length(WLM_LENGTH).describe('33 x [x, y, z] in meters.');

export const FrameLineSchema = z
  .object({
    type: z.literal('frame'),
    t: timestamp,
    lm: normalizedLandmarks.nullable(),
    wlm: worldLandmarks.nullable(),
  })
  .meta({
    title: 'frame',
    description: 'Pose landmarks for one camera frame; lm is null without a person.',
  });

export const CueLineSchema = z
  .object({
    type: z.literal('cue'),
    t: timestamp,
    label,
  })
  .meta({ title: 'cue', description: 'Moment a prompt was shown by the recorder.' });

export const MarkLineSchema = z
  .object({
    type: z.literal('mark'),
    t: timestamp,
    label,
    src: z.literal('hotkey'),
  })
  .meta({ title: 'mark', description: 'Manual annotation.' });

export const RecordingLineSchema = z
  .discriminatedUnion('type', [HeaderLineSchema, FrameLineSchema, CueLineSchema, MarkLineSchema])
  .meta({
    title: 'sbx-pose v1 line',
    description: 'One JSON Lines entry of an sbx-pose v1 recording (ADR-0007).',
  });

export const RECORDING_LINE_TYPES = ['header', 'frame', 'cue', 'mark'] as const;

export type RecordingLabel = (typeof RECORDING_LABELS)[number];
export type Stance = (typeof STANCES)[number];
export type RecordingLineType = (typeof RECORDING_LINE_TYPES)[number];

export type HeaderLine = z.infer<typeof HeaderLineSchema>;
export type FrameLine = z.infer<typeof FrameLineSchema>;
export type CueLine = z.infer<typeof CueLineSchema>;
export type MarkLine = z.infer<typeof MarkLineSchema>;
export type RecordingLine = z.infer<typeof RecordingLineSchema>;

export type RecordingHeader = Omit<HeaderLine, 'type'>;
export type PoseFrame = Omit<FrameLine, 'type'>;
export type Cue = Omit<CueLine, 'type'>;
export type Mark = Omit<MarkLine, 'type'>;

export interface Recording {
  header: RecordingHeader;
  frames: PoseFrame[];
  cues: Cue[];
  marks: Mark[];
}
