import { LANDMARK_COUNT, type PoseFrame } from '@shadowboxing/pose-recording';
import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { resolvePoseSceneConfig, type PoseSceneConfig } from './config';
import { toScenePosition } from './placement';
import {
  buildSkeletonSegments,
  isJointVisible,
  POSE_CONNECTIONS,
  readWorldJoint,
} from './skeleton';
import { isHighlighted, NEUTRAL_VIEW_STATE, type PoseViewState } from './view-state';

export type RendererBackend = 'WebGPU' | 'WebGL2';

export interface PoseSceneOptions {
  /** Use the WebGL 2 backend even when WebGPU is available (manual comparison). */
  forceWebGL?: boolean;
  pixelRatio?: number;
  config?: Partial<PoseSceneConfig>;
}

/** GPU resources tracked by the renderer (`renderer.info.memory`). */
export interface PoseSceneInfo {
  geometries: number;
  textures: number;
}

export interface PoseScene {
  readonly backend: RendererBackend;
  /** Moves the figure to `frame` and renders; the figure is hidden without world landmarks. */
  update(frame: PoseFrame, view: PoseViewState): void;
  /** Sets the drawing buffer size in CSS pixels and renders the last state again. */
  resize(width: number, height: number): void;
  info(): PoseSceneInfo;
  /** Frees geometries, materials and the renderer; safe to call more than once. */
  dispose(): void;
}

const CYLINDER_SEGMENTS = 8;
const SPHERE_SEGMENTS = 12;
const MIN_BONE_LENGTH_M = 1e-4;
const UP = new Vector3(0, 1, 0);

/** Stick figure from MediaPipe world landmarks: joints as spheres, bones as cylinders. */
export async function createPoseScene(
  canvas: HTMLCanvasElement,
  options: PoseSceneOptions = {},
): Promise<PoseScene> {
  const config = resolvePoseSceneConfig(options.config);
  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL: options.forceWebGL ?? false,
  });
  try {
    await renderer.init();
  } catch (error) {
    await renderer.dispose();
    throw error;
  }
  renderer.setPixelRatio(options.pixelRatio ?? 1);

  const backend: RendererBackend =
    (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true
      ? 'WebGPU'
      : 'WebGL2';

  const scene = new Scene();
  scene.background = new Color(config.backgroundColor);

  const { cameraPosition: eye, cameraTarget: target } = config;
  const camera = new PerspectiveCamera(config.cameraFovDeg, 1, 0.1, 50);
  camera.position.set(eye.x, eye.y, eye.z);
  camera.lookAt(target.x, target.y, target.z);

  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(1, 3, 2);
  scene.add(new HemisphereLight(0xffffff, 0x445566, 1.5), sun);

  const floorGeometry = new PlaneGeometry(config.floorSizeM, config.floorSizeM);
  const floorMaterial = new MeshStandardMaterial({ color: config.floorColor, roughness: 1 });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const jointGeometry = new SphereGeometry(config.jointRadiusM, SPHERE_SEGMENTS, SPHERE_SEGMENTS);
  // Unit height, scaled to the bone length per frame.
  const boneGeometry = new CylinderGeometry(
    config.boneRadiusM,
    config.boneRadiusM,
    1,
    CYLINDER_SEGMENTS,
  );
  const figureMaterial = new MeshStandardMaterial({ color: config.figureColor, roughness: 0.6 });

  const joints = Array.from(
    { length: LANDMARK_COUNT },
    () => new Mesh(jointGeometry, figureMaterial),
  );
  const bones = POSE_CONNECTIONS.map(() => new Mesh(boneGeometry, figureMaterial));
  for (const mesh of [...joints, ...bones]) {
    mesh.visible = false;
    scene.add(mesh);
  }

  const start = new Vector3();
  const end = new Vector3();
  const direction = new Vector3();
  let lastFrame: PoseFrame | null = null;
  let lastView: PoseViewState = NEUTRAL_VIEW_STATE;
  let highlighted: boolean | null = null;
  let disposed = false;

  const setHighlight = (value: boolean): void => {
    if (value === highlighted) {
      return;
    }
    highlighted = value;
    figureMaterial.color.set(value ? config.highlightColor : config.figureColor);
    figureMaterial.emissive.set(value ? config.highlightEmissive : 0x000000);
  };

  const placeFigure = (frame: PoseFrame | null, view: PoseViewState): void => {
    const wlm = frame?.wlm ?? null;
    const lm = frame?.lm ?? null;

    joints.forEach((joint, index) => {
      joint.visible = wlm !== null && isJointVisible(lm, index, config.minVisibility);
      if (joint.visible && wlm) {
        const p = toScenePosition(readWorldJoint(wlm, index), view, config);
        joint.position.set(p.x, p.y, p.z);
      }
    });

    const segments = buildSkeletonSegments(wlm, lm, config.minVisibility);
    bones.forEach((bone, index) => {
      const segment = segments[index];
      bone.visible = false;
      if (!segment) {
        return;
      }
      const a = toScenePosition(segment.start, view, config);
      const b = toScenePosition(segment.end, view, config);
      start.set(a.x, a.y, a.z);
      end.set(b.x, b.y, b.z);
      direction.subVectors(end, start);
      const length = direction.length();
      if (length < MIN_BONE_LENGTH_M) {
        return;
      }
      bone.position.addVectors(start, end).multiplyScalar(0.5);
      bone.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
      bone.scale.set(1, length, 1);
      bone.visible = true;
    });

    setHighlight(isHighlighted(view.state));
  };

  const render = (): void => {
    placeFigure(lastFrame, lastView);
    renderer.render(scene, camera);
  };

  return {
    backend,
    update(frame, view) {
      if (disposed) {
        return;
      }
      lastFrame = frame;
      lastView = view;
      render();
    },
    resize(width, height) {
      if (disposed || width <= 0 || height <= 0) {
        return;
      }
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      render();
    },
    info() {
      const { geometries, textures } = renderer.info.memory;
      return { geometries, textures };
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      scene.clear();
      for (const resource of [
        floorGeometry,
        floorMaterial,
        jointGeometry,
        boneGeometry,
        figureMaterial,
      ]) {
        resource.dispose();
      }
      void renderer.dispose();
    },
  };
}
