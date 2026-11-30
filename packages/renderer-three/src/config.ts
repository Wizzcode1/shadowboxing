import type { Vec3 } from './skeleton';

export interface PoseSceneConfig {
  /** Show the figure like a mirror (the user's left on the screen's left), as the camera preview. */
  mirrored: boolean;
  /** Joints with a lower `lm` visibility are not drawn. */
  minVisibility: number;
  /** Meters per unit of `PoseViewState.lateral`/`vertical` (one calibrated shoulder width). */
  viewUnitM: number;
  /** Height of the hip centre (the `wlm` origin) above the floor. */
  hipHeightM: number;
  jointRadiusM: number;
  boneRadiusM: number;
  figureColor: number;
  highlightColor: number;
  highlightEmissive: number;
  floorColor: number;
  floorSizeM: number;
  backgroundColor: number;
  cameraFovDeg: number;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
}

export const DEFAULT_POSE_SCENE_CONFIG: PoseSceneConfig = {
  mirrored: true,
  minVisibility: 0.5,
  viewUnitM: 0.4,
  hipHeightM: 0.95,
  jointRadiusM: 0.03,
  boneRadiusM: 0.015,
  figureColor: 0xcfd8dc,
  highlightColor: 0x66bb6a,
  highlightEmissive: 0x1b5e20,
  floorColor: 0x37474f,
  floorSizeM: 6,
  backgroundColor: 0x102027,
  cameraFovDeg: 40,
  cameraPosition: { x: 0, y: 1.3, z: 3.4 },
  cameraTarget: { x: 0, y: 1.0, z: 0 },
};

export function resolvePoseSceneConfig(overrides?: Partial<PoseSceneConfig>): PoseSceneConfig {
  return { ...DEFAULT_POSE_SCENE_CONFIG, ...overrides };
}
