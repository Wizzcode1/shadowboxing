import { RECORDING_LABELS, type Recording, type RecordingLabel } from './schema';

export interface RecordingSummary {
  frameCount: number;
  /** Time between the first and the last frame, in ms. */
  durationMs: number;
  /** Frame intervals per second over the recording duration; 0 with fewer than 2 frames. */
  effectiveFps: number;
  /** Share of frames with a detected person (`lm !== null`), 0–100. */
  personFramePercent: number;
  cueCounts: Record<RecordingLabel, number>;
  markCounts: Record<RecordingLabel, number>;
}

function countByLabel(items: readonly { label: RecordingLabel }[]): Record<RecordingLabel, number> {
  const counts = Object.fromEntries(RECORDING_LABELS.map((label) => [label, 0])) as Record<
    RecordingLabel,
    number
  >;
  for (const item of items) {
    counts[item.label] += 1;
  }
  return counts;
}

export function summarizeRecording(recording: Recording): RecordingSummary {
  const { frames } = recording;
  const first = frames[0];
  const last = frames[frames.length - 1];
  const durationMs = first && last ? last.t - first.t : 0;
  const withPerson = frames.filter((frame) => frame.lm !== null).length;

  return {
    frameCount: frames.length,
    durationMs,
    effectiveFps: durationMs > 0 ? ((frames.length - 1) * 1000) / durationMs : 0,
    personFramePercent: frames.length > 0 ? (withPerson / frames.length) * 100 : 0,
    cueCounts: countByLabel(recording.cues),
    markCounts: countByLabel(recording.marks),
  };
}

function formatCounts(counts: Record<RecordingLabel, number>): string {
  return RECORDING_LABELS.map((label) => `${label}=${counts[label]}`).join(', ');
}

export function formatSummary(summary: RecordingSummary): string {
  return [
    `frames: ${summary.frameCount}`,
    `duration: ${(summary.durationMs / 1000).toFixed(2)} s`,
    `effective FPS: ${summary.effectiveFps.toFixed(1)}`,
    `frames with person: ${summary.personFramePercent.toFixed(1)}%`,
    `cues: ${formatCounts(summary.cueCounts)}`,
    `marks: ${formatCounts(summary.markCounts)}`,
  ].join('\n');
}
