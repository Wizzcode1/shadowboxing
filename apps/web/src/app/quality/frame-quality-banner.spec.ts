import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Calibration } from '@shadowboxing/pose-core';
import { LM_STRIDE, POSE_LANDMARK, type PoseFrame } from '@shadowboxing/pose-recording';
import { Subject } from 'rxjs';
import { CalibrationService } from '../calibration/calibration.service';
import { CameraService } from '../camera/camera.service';
import { DodgePanel } from '../dodge/dodge-panel';
import { DodgeTracker } from '../dodge/dodge-tracker';
import { PoseService } from '../pose/pose.service';
import { FrameQualityBanner } from './frame-quality-banner';

const DIMS = { w: 1280, h: 720 };
const FRAME_INTERVAL_MS = 33;
const NEUTRAL_HEAD = { px: 640, py: 200 };
const LEFT_HEAD_OUT_OF_FRAME = { px: 1275, py: 200 };

const calibration: Calibration = {
  S0: 200,
  H0: NEUTRAL_HEAD,
  M0: { px: 640, py: 330 },
  lean0: 0,
  t0: 0,
  t1: 2000,
};

const fakeStream = () =>
  ({
    getVideoTracks: () => [{ getSettings: () => ({ width: DIMS.w, height: DIMS.h }) }],
  }) as unknown as MediaStream;

interface FrameOptions {
  head?: { px: number; py: number };
  shoulderWidth?: number;
  noPerson?: boolean;
}

function frame(t: number, { head = NEUTRAL_HEAD, shoulderWidth = 200, noPerson }: FrameOptions = {}) {
  if (noPerson) {
    return { t, lm: null, wlm: null } satisfies PoseFrame;
  }
  const lm = Array.from({ length: 33 }, () => [0.5, 0.5, 0, 1, 1]).flat();
  const place = (index: number, px: number, py: number) => {
    lm[index * LM_STRIDE] = px / DIMS.w;
    lm[index * LM_STRIDE + 1] = py / DIMS.h;
  };
  place(POSE_LANDMARK.NOSE, head.px, head.py);
  place(POSE_LANDMARK.LEFT_EAR, head.px + 40, head.py);
  place(POSE_LANDMARK.RIGHT_EAR, head.px - 40, head.py);
  place(POSE_LANDMARK.LEFT_SHOULDER, 640 + shoulderWidth / 2, 330);
  place(POSE_LANDMARK.RIGHT_SHOULDER, 640 - shoulderWidth / 2, 330);
  return { t, lm, wlm: Array.from({ length: 33 * 3 }, () => 0) } satisfies PoseFrame;
}

@Component({
  imports: [DodgePanel, FrameQualityBanner],
  template: `<app-frame-quality-banner /><app-dodge-panel />`,
})
class Host {}

describe('frame quality in the dodge views', () => {
  let frames: Subject<PoseFrame>;
  let fixture: ComponentFixture<Host>;
  let t: number;

  const element = () => fixture.nativeElement as HTMLElement;
  const messages = () =>
    [...element().querySelectorAll('.banner li')].map((li) => li.textContent?.trim());
  const indicator = () => element().querySelector('.indicator')?.getAttribute('data-state');
  const eventCount = () => element().querySelectorAll('.events li').length;

  async function emit(durationMs: number, options?: FrameOptions): Promise<void> {
    for (const end = t + durationMs; t < end; t += FRAME_INTERVAL_MS) {
      frames.next(frame(t, options));
    }
    await fixture.whenStable();
  }

  beforeEach(async () => {
    frames = new Subject<PoseFrame>();
    t = 0;
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        DodgeTracker,
        { provide: PoseService, useValue: { frames$: frames } },
        { provide: CameraService, useValue: { stream: signal<MediaStream | null>(fakeStream()) } },
        { provide: CalibrationService, useValue: { calibration: signal(calibration) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('shows no banner while the frame is fine', async () => {
    await emit(2000);
    expect(element().querySelector('.banner')).toBeNull();
    expect(indicator()).toBe('NEUTRAL');
  });

  it('does not show a short disturbance', async () => {
    await emit(1000);
    await emit(400, { shoulderWidth: 460 });
    await emit(1000);
    expect(element().querySelector('.banner')).toBeNull();
  });

  it('warns about standing too close without pausing detection', async () => {
    await emit(1000, { shoulderWidth: 460 });
    expect(messages()).toEqual(['Cofnij się — jesteś za blisko kamery.']);
    expect(element().querySelector('.paused')).toBeNull();
    expect(indicator()).toBe('NEUTRAL');
  });

  it('warns about standing too far away', async () => {
    await emit(1000, { shoulderWidth: 100 });
    expect(messages()).toEqual(['Podejdź bliżej — jesteś za daleko od kamery.']);
  });

  it('puts the most important message first and pauses detection on a critical warning', async () => {
    await emit(1000, { noPerson: true });
    expect(messages()[0]).toBe('Nie widzę Cię w kadrze — stań przed kamerą.');
    expect(element().querySelector('.paused')).not.toBeNull();
    expect(indicator()).toBe('PAUSED');
    expect(element().querySelector('.indicator .label')?.textContent?.trim()).toBe('Wstrzymane');
  });

  it('hides dodge events while paused and resumes after the frame recovers', async () => {
    await emit(500);
    // The head leaves the frame on the user's left: the detector sees a dodge before the pause.
    await emit(1000, { head: LEFT_HEAD_OUT_OF_FRAME });
    expect(indicator()).toBe('PAUSED');
    expect(eventCount()).toBe(1);

    // The return to neutral falls into the 500 ms in which the warning is still active.
    await emit(450);
    expect(indicator()).toBe('PAUSED');
    expect(eventCount()).toBe(1);

    await emit(1000);
    expect(indicator()).toBe('NEUTRAL');
    expect(element().querySelector('.banner')).toBeNull();

    await emit(500, { head: { px: 760, py: 200 } });
    expect(indicator()).toBe('DODGE_LEFT');
    expect(eventCount()).toBe(2);
  });

  it('suggests a new calibration after tracking was lost for more than 5 s', async () => {
    await emit(500);
    await emit(5000, { noPerson: true });
    expect(element().querySelector('.recalibrate')).toBeNull();

    await emit(1000, { noPerson: true });
    const link = element().querySelector('.recalibrate a');
    expect(link?.getAttribute('href')).toBe('/calibration');

    await emit(500);
    expect(element().querySelector('.recalibrate')).toBeNull();
  });
});
