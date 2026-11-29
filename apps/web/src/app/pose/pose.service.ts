import { Injectable, signal } from '@angular/core';
import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import type { PoseFrame } from '@shadowboxing/pose-recording';
import { Observable, Subject } from 'rxjs';
import { createWithDelegateFallback } from './delegate-fallback';
import { ProcessingMeter, type ProcessingStats } from './processing-meter';
import { toPoseFrame } from './to-pose-frame';

export const POSE_MODELS = ['lite', 'full'] as const;
export type PoseModel = (typeof POSE_MODELS)[number];
export type PoseDelegate = 'GPU' | 'CPU';
export type PoseStatus = 'idle' | 'loading' | 'ready' | 'model-missing' | 'error';

export const POSE_CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;

/** Locally served assets (no CDN), resolved against the document base URL. */
const WASM_DIR = 'mediapipe/wasm';
const MODEL_DIR = 'models';

const DELEGATES: readonly PoseDelegate[] = ['GPU', 'CPU'];
/** The UI gets at most 10 stats updates per second. */
const UI_UPDATE_INTERVAL_MS = 100;
const NO_STATS: ProcessingStats = { fps: 0, inferenceMs: 0 };

type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

class ModelUnavailableError extends Error {}

function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

async function fetchModel(model: PoseModel): Promise<Uint8Array> {
  const url = assetUrl(`${MODEL_DIR}/pose_landmarker_${model}.task`);
  const response = await fetch(url);
  // The dev server answers unknown paths with index.html instead of 404.
  const isHtml = response.headers.get('content-type')?.includes('text/html') ?? false;
  if (!response.ok || isHtml) {
    throw new ModelUnavailableError(`Model file not found: ${url}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

@Injectable({ providedIn: 'root' })
export class PoseService {
  private readonly modelSignal = signal<PoseModel>('lite');
  private readonly statusSignal = signal<PoseStatus>('idle');
  private readonly delegateSignal = signal<PoseDelegate | null>(null);
  private readonly statsSignal = signal(NO_STATS, {
    equal: (a, b) => a.fps === b.fps && a.inferenceMs === b.inferenceMs,
  });
  private readonly frames = new Subject<PoseFrame>();

  readonly model = this.modelSignal.asReadonly();
  readonly status = this.statusSignal.asReadonly();
  /** Delegate of the loaded landmarker. */
  readonly delegate = this.delegateSignal.asReadonly();
  /** Processing FPS and inference time, throttled for the UI. */
  readonly stats = this.statsSignal.asReadonly();
  /** One frame per processed video frame, also when no person is visible; no history is kept. */
  readonly frames$: Observable<PoseFrame> = this.frames.asObservable();

  private readonly meter = new ProcessingMeter();
  private fileset: Promise<WasmFileset> | null = null;
  private landmarker: PoseLandmarker | null = null;
  private loadId = 0;
  private video: HTMLVideoElement | null = null;
  private frameRequestId = 0;
  private videoFrameRequestId = 0;
  private hasNewVideoFrame = false;
  private sessionStart: number | null = null;
  private lastUiUpdate = 0;

  /** Starts a preview session: detects poses on every new frame of `video` until `stop()`. */
  start(video: HTMLVideoElement): void {
    this.stop();
    this.video = video;
    this.sessionStart = null;
    if (!this.landmarker && this.status() !== 'loading') {
      void this.load(DELEGATES);
    }
    this.videoFrameRequestId = video.requestVideoFrameCallback(this.onVideoFrame);
    this.frameRequestId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frameRequestId);
    this.video?.cancelVideoFrameCallback(this.videoFrameRequestId);
    this.video = null;
    this.hasNewVideoFrame = false;
    this.meter.reset();
    this.statsSignal.set(NO_STATS);
  }

  setModel(model: PoseModel): void {
    if (model === this.model()) {
      return;
    }
    this.modelSignal.set(model);
    if (this.video) {
      void this.load(DELEGATES);
    } else {
      this.loadId++;
      this.closeLandmarker();
      this.statusSignal.set('idle');
    }
  }

  private async load(delegates: readonly PoseDelegate[]): Promise<void> {
    const loadId = ++this.loadId;
    const model = this.model();
    this.closeLandmarker();
    this.statusSignal.set('loading');

    try {
      this.fileset ??= FilesetResolver.forVisionTasks(assetUrl(WASM_DIR));
      const [fileset, modelAssetBuffer] = await Promise.all([this.fileset, fetchModel(model)]);
      const { delegate, value: landmarker } = await createWithDelegateFallback(
        delegates,
        (delegate) =>
          PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetBuffer, delegate },
            runningMode: 'VIDEO',
            numPoses: 1,
          }),
        (failed, error, next) =>
          console.warn(
            `[PoseService] ${failed} delegate failed to initialize` +
              (next ? `, falling back to ${next}` : ''),
            error,
          ),
      );

      if (loadId !== this.loadId) {
        landmarker.close();
        return;
      }
      this.landmarker = landmarker;
      this.delegateSignal.set(delegate);
      this.statusSignal.set('ready');
      console.info(`[PoseService] pose_landmarker_${model} ready, delegate: ${delegate}`);
    } catch (error) {
      if (loadId !== this.loadId) {
        return;
      }
      console.error('[PoseService] Failed to load the pose landmarker', error);
      this.statusSignal.set(error instanceof ModelUnavailableError ? 'model-missing' : 'error');
    }
  }

  private closeLandmarker(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.delegateSignal.set(null);
  }

  // `currentTime` of a camera stream advances between frames, so it cannot tell new frames
  // apart; the video frame callback fires exactly once per presented frame.
  private readonly onVideoFrame = (): void => {
    this.hasNewVideoFrame = true;
    this.videoFrameRequestId = this.video?.requestVideoFrameCallback(this.onVideoFrame) ?? 0;
  };

  private readonly tick = (now: number): void => {
    const video = this.video;
    if (!video) {
      return;
    }
    this.frameRequestId = requestAnimationFrame(this.tick);
    this.sessionStart ??= now;

    if (this.landmarker && this.hasNewVideoFrame) {
      this.hasNewVideoFrame = false;
      this.processFrame(this.landmarker, video, now, now - this.sessionStart);
    }

    if (now - this.lastUiUpdate >= UI_UPDATE_INTERVAL_MS) {
      this.lastUiUpdate = now;
      this.statsSignal.set(this.meter.snapshot(now));
    }
  };

  private processFrame(
    landmarker: PoseLandmarker,
    video: HTMLVideoElement,
    now: number,
    t: number,
  ): void {
    const startedAt = performance.now();
    let result: PoseLandmarkerResult;
    try {
      // MediaPipe needs timestamps that never go back for a landmarker instance, so it gets
      // the page clock; frames carry the session-relative `t`.
      result = landmarker.detectForVideo(video, now);
    } catch (error) {
      this.handleInferenceError(error);
      return;
    }
    this.meter.add(now, performance.now() - startedAt);
    this.frames.next(toPoseFrame(result, t));
  }

  private handleInferenceError(error: unknown): void {
    if (this.delegate() === 'GPU') {
      console.warn('[PoseService] GPU inference failed, falling back to CPU', error);
      void this.load(['CPU']);
    } else {
      console.error('[PoseService] Pose inference failed', error);
      this.closeLandmarker();
      this.statusSignal.set('error');
    }
  }
}
