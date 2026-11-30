import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  createPoseScene,
  type PoseScene,
  type PoseSceneInfo,
  type RendererBackend,
} from '@shadowboxing/renderer-three';
import { DodgePanel } from '../dodge/dodge-panel';
import { DodgeTracker, type DodgeUpdate } from '../dodge/dodge-tracker';
import { FrameQualityBanner } from '../quality/frame-quality-banner';
import { Preview } from '../preview/preview';
import { toPoseViewState } from './pose-view';

type SceneStatus = 'loading' | 'ready' | 'error';

/** The renderer resource counters are refreshed at most twice per second. */
const INFO_UPDATE_INTERVAL_MS = 500;

const sameInfo = (a: PoseSceneInfo | null, b: PoseSceneInfo | null): boolean =>
  a?.geometries === b?.geometries && a?.textures === b?.textures;

/** 3D stick figure following the user, small camera preview and the dodge indicator. */
@Component({
  imports: [DodgePanel, FrameQualityBanner, Preview],
  providers: [DodgeTracker],
  selector: 'app-training',
  styleUrl: './training.scss',
  templateUrl: './training.html',
})
export class TrainingScreen {
  private readonly tracker = inject(DodgeTracker);
  private readonly document = inject(DOCUMENT);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  protected readonly forceWebGL = signal(false);
  protected readonly sceneStatus = signal<SceneStatus>('loading');
  protected readonly backend = signal<RendererBackend | null>(null);
  protected readonly resources = signal<PoseSceneInfo | null>(null, { equal: sameInfo });

  private scene: PoseScene | null = null;
  private sceneId = 0;
  private latest: DodgeUpdate | null = null;
  private hasNewUpdate = false;
  private frameRequestId = 0;
  private lastInfoUpdate = 0;

  constructor() {
    // Frames only mark the figure for redraw; rendering happens in the animation frame loop,
    // outside change detection.
    this.tracker.updates$.pipe(takeUntilDestroyed()).subscribe((update) => {
      this.latest = update;
      this.hasNewUpdate = true;
    });

    effect(() => {
      const forceWebGL = this.forceWebGL();
      const stage = this.stage().nativeElement;
      untracked(() => void this.createScene(stage, forceWebGL));
    });

    const resizeObserver = new ResizeObserver(() => this.resize());
    afterNextRender(() => resizeObserver.observe(this.stage().nativeElement));
    this.frameRequestId = requestAnimationFrame(this.tick);

    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frameRequestId);
      resizeObserver.disconnect();
      this.sceneId++;
      this.disposeScene();
    });
  }

  protected setForceWebGL(event: Event): void {
    this.forceWebGL.set((event.target as HTMLInputElement).checked);
  }

  private async createScene(stage: HTMLElement, forceWebGL: boolean): Promise<void> {
    const id = ++this.sceneId;
    this.disposeScene();
    this.sceneStatus.set('loading');

    // A canvas keeps its first context type (WebGPU or WebGL 2), so every renderer gets a new one.
    const canvas = this.document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    stage.replaceChildren(canvas);

    try {
      const scene = await createPoseScene(canvas, {
        forceWebGL,
        pixelRatio: this.document.defaultView?.devicePixelRatio ?? 1,
      });
      if (id !== this.sceneId) {
        scene.dispose();
        return;
      }
      this.scene = scene;
      this.backend.set(scene.backend);
      this.sceneStatus.set('ready');
      this.hasNewUpdate = this.latest !== null;
      this.resize();
    } catch (error) {
      if (id === this.sceneId) {
        console.error('[TrainingScreen] Failed to start the 3D renderer', error);
        this.sceneStatus.set('error');
      }
    }
  }

  private disposeScene(): void {
    this.scene?.dispose();
    this.scene = null;
    this.backend.set(null);
    this.resources.set(null);
  }

  private resize(): void {
    const stage = this.stage().nativeElement;
    this.scene?.resize(stage.clientWidth, stage.clientHeight);
  }

  private readonly tick = (now: number): void => {
    this.frameRequestId = requestAnimationFrame(this.tick);
    const scene = this.scene;
    if (!scene) {
      return;
    }
    if (this.hasNewUpdate && this.latest) {
      this.hasNewUpdate = false;
      const { frame, state, features, paused } = this.latest;
      scene.update(frame, toPoseViewState(state, features, paused));
    }
    if (now - this.lastInfoUpdate >= INFO_UPDATE_INTERVAL_MS) {
      this.lastInfoUpdate = now;
      this.resources.set(scene.info());
    }
  };
}
