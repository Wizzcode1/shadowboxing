import { Injectable, signal } from '@angular/core';

export type CameraState = 'idle' | 'requesting' | 'active' | 'denied' | 'error';

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export const CAMERA_CONSTRAINTS = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
} as const satisfies MediaTrackConstraints;

const PERMISSION_ERROR_NAMES = ['NotAllowedError', 'SecurityError'];

function isPermissionError(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return typeof name === 'string' && PERMISSION_ERROR_NAMES.includes(name);
}

@Injectable({ providedIn: 'root' })
export class CameraService {
  private readonly stateSignal = signal<CameraState>('idle');
  private readonly streamSignal = signal<MediaStream | null>(null);
  private readonly devicesSignal = signal<CameraDevice[]>([]);
  private readonly selectedDeviceIdSignal = signal<string | null>(null);

  readonly state = this.stateSignal.asReadonly();
  readonly stream = this.streamSignal.asReadonly();
  /** Video inputs; available once camera access has been granted. */
  readonly devices = this.devicesSignal.asReadonly();
  readonly selectedDeviceId = this.selectedDeviceIdSignal.asReadonly();

  private requestId = 0;

  constructor() {
    navigator.mediaDevices?.addEventListener('devicechange', () => {
      if (this.state() === 'active') {
        void this.refreshDevices();
      }
    });
  }

  /** Requests the camera (the given device, or the browser default) and replaces any active stream. */
  async start(deviceId?: string): Promise<void> {
    const requestId = ++this.requestId;
    this.releaseStream();
    this.stateSignal.set('requesting');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { ...CAMERA_CONSTRAINTS, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) },
      });
    } catch (error) {
      if (requestId === this.requestId) {
        console.error('[CameraService] Failed to start the camera', error);
        this.stateSignal.set(isPermissionError(error) ? 'denied' : 'error');
      }
      return;
    }

    if (requestId !== this.requestId) {
      stopTracks(stream);
      return;
    }

    const track = stream.getVideoTracks()[0];
    track?.addEventListener('ended', () => {
      if (this.stream() === stream) {
        console.error('[CameraService] Camera stream ended unexpectedly');
        this.releaseStream();
        this.stateSignal.set('error');
      }
    });

    this.streamSignal.set(stream);
    this.selectedDeviceIdSignal.set(track?.getSettings().deviceId ?? deviceId ?? null);
    this.stateSignal.set('active');
    await this.refreshDevices();
  }

  stop(): void {
    this.requestId++;
    this.releaseStream();
    this.stateSignal.set('idle');
  }

  private releaseStream(): void {
    const stream = this.stream();
    if (stream) {
      stopTracks(stream);
      this.streamSignal.set(null);
    }
  }

  private async refreshDevices(): Promise<void> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.devicesSignal.set(
        devices
          .filter((device) => device.kind === 'videoinput')
          .map((device, index) => ({
            deviceId: device.deviceId,
            label: device.label || `Kamera ${index + 1}`,
          })),
      );
    } catch (error) {
      console.warn('[CameraService] Failed to list cameras', error);
    }
  }
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}
