import { DecimalPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { PoseFrame } from '@shadowboxing/pose-recording';
import { CameraService } from '../camera/camera.service';
import { POSE_CONNECTIONS, POSE_MODELS, PoseService, type PoseModel } from '../pose/pose.service';
import { drawSkeleton } from '../pose/skeleton-overlay';

/** The preview is shown mirrored (CSS for the video, mapped coordinates for the overlay). */
export const DISPLAY_MIRRORED = true;

@Component({
  imports: [DecimalPipe],
  selector: 'app-preview',
  styleUrl: './preview.scss',
  templateUrl: './preview.html',
})
export class Preview {
  protected readonly camera = inject(CameraService);
  protected readonly pose = inject(PoseService);
  protected readonly models = POSE_MODELS;
  protected readonly mirrored = DISPLAY_MIRRORED;

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly overlay = viewChild.required<ElementRef<HTMLCanvasElement>>('overlay');

  constructor() {
    effect(() => {
      const active = this.camera.stream() !== null;
      const video = this.video().nativeElement;
      untracked(() => {
        if (active) {
          this.pose.start(video);
        } else {
          this.pose.stop();
          this.draw(null);
        }
      });
    });

    this.pose.frames$.pipe(takeUntilDestroyed()).subscribe((frame) => this.draw(frame.lm));

    inject(DestroyRef).onDestroy(() => {
      this.pose.stop();
      this.camera.stop();
    });
  }

  protected startCamera(): void {
    void this.camera.start(this.camera.selectedDeviceId() ?? undefined);
  }

  protected selectCamera(event: Event): void {
    void this.camera.start((event.target as HTMLSelectElement).value);
  }

  protected selectModel(event: Event): void {
    this.pose.setModel((event.target as HTMLSelectElement).value as PoseModel);
  }

  private draw(lm: PoseFrame['lm']): void {
    const video = this.video().nativeElement;
    const canvas = this.overlay().nativeElement;
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawSkeleton(ctx, lm, POSE_CONNECTIONS, DISPLAY_MIRRORED);
    }
  }
}
