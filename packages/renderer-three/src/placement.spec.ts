import { describe, expect, it } from 'vitest';
import { DEFAULT_POSE_SCENE_CONFIG } from './config';
import { toScenePosition, type PlacementConfig } from './placement';

const MIRRORED: PlacementConfig = { mirrored: true, viewUnitM: 0.4, hipHeightM: 1 };
const RAW: PlacementConfig = { ...MIRRORED, mirrored: false };
const STILL = { lateral: 0, vertical: 0 };
const HIPS = { x: 0, y: 0, z: 0 };

describe('toScenePosition', () => {
  it('mirrors the figure by default, like the camera preview', () => {
    expect(DEFAULT_POSE_SCENE_CONFIG.mirrored).toBe(true);
  });

  it('puts the hip centre above the floor', () => {
    const p = toScenePosition(HIPS, STILL, MIRRORED);
    expect(p.x).toBeCloseTo(0, 10);
    expect(p.y).toBeCloseTo(1, 10);
    expect(p.z).toBeCloseTo(0, 10);
  });

  // In `wlm` +x is the user's left; on a mirrored screen the user's left is the screen's left.
  it("shows the user's left side on the left of a mirrored screen", () => {
    const leftShoulder = { x: 0.2, y: -0.5, z: 0 };
    expect(toScenePosition(leftShoulder, STILL, MIRRORED).x).toBeLessThan(0);
    expect(toScenePosition(leftShoulder, STILL, RAW).x).toBeGreaterThan(0);
  });

  it('moves the whole figure left on a mirrored screen for a dodge to the left', () => {
    const dodgeLeft = { lateral: 0.5, vertical: 0 };
    expect(toScenePosition(HIPS, dodgeLeft, MIRRORED).x).toBeCloseTo(-0.2, 10);
    expect(toScenePosition(HIPS, { lateral: -0.5, vertical: 0 }, MIRRORED).x).toBeCloseTo(0.2, 10);
    expect(toScenePosition(HIPS, dodgeLeft, RAW).x).toBeCloseTo(0.2, 10);
  });

  it('moves the whole figure down for a duck', () => {
    const duck = { lateral: 0, vertical: 0.5 };
    expect(toScenePosition(HIPS, duck, MIRRORED).y).toBeCloseTo(0.8, 10);
  });

  it('turns world y (down) into scene y (up)', () => {
    const head = { x: 0, y: -0.6, z: 0 };
    expect(toScenePosition(head, STILL, MIRRORED).y).toBeCloseTo(1.6, 10);
  });

  it('brings points closer to the camera towards the viewer', () => {
    // MediaPipe: smaller z = closer to the camera.
    const hand = { x: 0, y: 0, z: -0.3 };
    expect(toScenePosition(hand, STILL, MIRRORED).z).toBeCloseTo(0.3, 10);
    expect(toScenePosition(hand, STILL, RAW).z).toBeCloseTo(0.3, 10);
  });
});
