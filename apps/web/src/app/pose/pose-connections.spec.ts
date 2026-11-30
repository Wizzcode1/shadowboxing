import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { POSE_CONNECTIONS } from '@shadowboxing/renderer-three';

describe('renderer-three POSE_CONNECTIONS', () => {
  it('matches the MediaPipe pose connections', () => {
    const mediapipe = PoseLandmarker.POSE_CONNECTIONS.map(({ start, end }) => [start, end]);
    expect(POSE_CONNECTIONS).toEqual(mediapipe);
  });
});
