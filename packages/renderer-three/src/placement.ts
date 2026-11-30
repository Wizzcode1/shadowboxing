import type { PoseSceneConfig } from './config';
import type { Vec3 } from './skeleton';
import type { PoseViewState } from './view-state';

export type PlacementConfig = Pick<PoseSceneConfig, 'mirrored' | 'viewUnitM' | 'hipHeightM'>;

/**
 * Maps a world landmark into the scene (x right, y up, z towards the viewer, floor at y = 0) and
 * shifts it with the whole body, because `wlm` is centred on the hips and hides body shifts.
 * `wlm` uses the raw camera axes: x towards the user's left, y down, z away from the camera.
 */
export function toScenePosition(
  point: Vec3,
  view: Pick<PoseViewState, 'lateral' | 'vertical'>,
  config: PlacementConfig,
): Vec3 {
  const x = point.x + view.lateral * config.viewUnitM;
  return {
    x: config.mirrored ? -x : x,
    y: config.hipHeightM - (point.y + view.vertical * config.viewUnitM),
    z: -point.z,
  };
}
