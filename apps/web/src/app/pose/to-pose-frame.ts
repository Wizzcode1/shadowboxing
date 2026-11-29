import {
  LANDMARK_COUNT,
  quantize,
  quantizeTime,
  type PoseFrame,
} from '@shadowboxing/pose-recording';

/** Structural subset of a MediaPipe landmark; `presence` is absent in some library versions. */
export interface PoseLandmarkLike {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

/** Structural subset of `PoseLandmarkerResult`. */
export interface PoseResultLike {
  landmarks: readonly (readonly PoseLandmarkLike[])[];
  worldLandmarks: readonly (readonly PoseLandmarkLike[])[];
}

/**
 * Converts a MediaPipe result into an `sbx-pose` frame (ADR-0007): first pose only, flat arrays,
 * quantized values, raw (non-mirrored) coordinates. `t` is ms since the preview session start.
 */
export function toPoseFrame(result: PoseResultLike, t: number): PoseFrame {
  const time = quantizeTime(t);
  const landmarks = result.landmarks[0];
  const worldLandmarks = result.worldLandmarks[0];

  if (landmarks?.length !== LANDMARK_COUNT || worldLandmarks?.length !== LANDMARK_COUNT) {
    return { t: time, lm: null, wlm: null };
  }

  const lm: (number | null)[] = [];
  for (const point of landmarks) {
    lm.push(
      quantize(point.x),
      quantize(point.y),
      quantize(point.z),
      quantize(point.visibility ?? 0),
      point.presence === undefined ? null : quantize(point.presence),
    );
  }

  const wlm: number[] = [];
  for (const point of worldLandmarks) {
    wlm.push(quantize(point.x), quantize(point.y), quantize(point.z));
  }

  return { t: time, lm, wlm };
}
