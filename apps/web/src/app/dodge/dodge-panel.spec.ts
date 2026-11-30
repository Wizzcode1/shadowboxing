import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Calibration } from '@shadowboxing/pose-core';
import { LM_STRIDE, POSE_LANDMARK, type PoseFrame } from '@shadowboxing/pose-recording';
import { Subject } from 'rxjs';
import { CalibrationService } from '../calibration/calibration.service';
import { CameraService } from '../camera/camera.service';
import { PoseService } from '../pose/pose.service';
import { DodgePanel } from './dodge-panel';
import { DodgeTracker } from './dodge-tracker';

const DIMS = { w: 1280, h: 720 };
const FRAME_INTERVAL_MS = 33;
const NEUTRAL_HEAD = { px: 640, py: 200 };
// The raw image is not mirrored: increasing x is the user's left. 120 px = 0.6 of the shoulder width.
const LEFT_HEAD = { px: 760, py: 200 };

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

function frame(t: number, head: { px: number; py: number }): PoseFrame {
  const lm = Array.from({ length: 33 }, () => [0.5, 0.5, 0, 1, 1]).flat();
  const place = (index: number, px: number, py: number) => {
    lm[index * LM_STRIDE] = px / DIMS.w;
    lm[index * LM_STRIDE + 1] = py / DIMS.h;
  };
  place(POSE_LANDMARK.NOSE, head.px, head.py);
  place(POSE_LANDMARK.LEFT_EAR, head.px + 40, head.py);
  place(POSE_LANDMARK.RIGHT_EAR, head.px - 40, head.py);
  place(POSE_LANDMARK.LEFT_SHOULDER, 740, 330);
  place(POSE_LANDMARK.RIGHT_SHOULDER, 540, 330);
  return { t, lm, wlm: Array.from({ length: 33 * 3 }, () => 0) };
}

describe('DodgePanel', () => {
  let frames: Subject<PoseFrame>;
  let stream: ReturnType<typeof signal<MediaStream | null>>;
  let storedCalibration: ReturnType<typeof signal<Calibration | null>>;
  let fixture: ComponentFixture<DodgePanel>;
  let t: number;

  const element = () => fixture.nativeElement as HTMLElement;
  const text = (selector: string) => element().querySelector(selector)?.textContent?.trim() ?? '';
  const eventItems = () =>
    [...element().querySelectorAll('.events li')].map((li) =>
      (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );

  /** Emits half a second of frames with the head at the given point. */
  async function hold(head: { px: number; py: number }): Promise<void> {
    for (let i = 0; i < 15; i += 1) {
      frames.next(frame(t, head));
      t += FRAME_INTERVAL_MS;
    }
    await fixture.whenStable();
  }

  beforeEach(async () => {
    frames = new Subject<PoseFrame>();
    stream = signal<MediaStream | null>(null);
    storedCalibration = signal<Calibration | null>(null);
    t = 0;

    await TestBed.configureTestingModule({
      imports: [DodgePanel],
      providers: [
        provideRouter([]),
        DodgeTracker,
        { provide: PoseService, useValue: { frames$: frames } },
        { provide: CameraService, useValue: { stream } },
        { provide: CalibrationService, useValue: { calibration: storedCalibration } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DodgePanel);
    await fixture.whenStable();
  });

  it('asks for a calibration first and reports no events without one', async () => {
    stream.set(fakeStream());
    await hold(NEUTRAL_HEAD);
    await hold(LEFT_HEAD);

    expect(element().textContent).toContain('Najpierw kalibracja');
    expect(element().querySelector('a')?.getAttribute('href')).toBe('/calibration');
    expect(element().querySelector('.indicator')).toBeNull();
    expect(eventItems()).toEqual([]);
  });

  it('shows the neutral state without events after a calibration', async () => {
    storedCalibration.set(calibration);
    stream.set(fakeStream());
    await hold(NEUTRAL_HEAD);

    expect(element().textContent).not.toContain('Najpierw kalibracja');
    expect(text('.symbol')).toBe('●');
    expect(text('.label')).toBe('Pozycja neutralna');
    expect(text('.last')).toMatch(/^Ostatnie zdarzenie:\s+brak$/);
    expect(eventItems()).toEqual([]);
  });

  it('shows a dodge on the indicator and lists the events newest first', async () => {
    storedCalibration.set(calibration);
    stream.set(fakeStream());
    await hold(NEUTRAL_HEAD);

    await hold(LEFT_HEAD);
    expect(text('.symbol')).toBe('←');
    expect(text('.label')).toBe('Unik w lewo');
    expect(element().querySelector('.indicator')?.getAttribute('data-state')).toBe('DODGE_LEFT');
    expect(text('.last')).toMatch(/Unik w lewo\s+\(0\.\d\d s\)$/);
    expect(eventItems()).toEqual([expect.stringMatching(/^0\.\d\d s Unik w lewo$/)]);

    await hold(NEUTRAL_HEAD);
    expect(text('.symbol')).toBe('●');
    expect(text('.last')).toContain('Powrót do pozycji neutralnej');
    expect(eventItems()).toEqual([
      expect.stringMatching(/^\d\.\d\d s Powrót do pozycji neutralnej$/),
      expect.stringMatching(/^0\.\d\d s Unik w lewo$/),
    ]);
  });

  it('starts over with a new camera stream', async () => {
    storedCalibration.set(calibration);
    stream.set(fakeStream());
    await hold(NEUTRAL_HEAD);
    await hold(LEFT_HEAD);
    expect(eventItems()).toHaveLength(1);

    stream.set(fakeStream());
    await fixture.whenStable();
    expect(text('.symbol')).toBe('●');
    expect(eventItems()).toEqual([]);

    // The new session's clock starts from zero again.
    t = 0;
    await hold(LEFT_HEAD);
    expect(text('.symbol')).toBe('←');
    expect(eventItems()).toHaveLength(1);
  });

  it('ignores frames while the camera is off', async () => {
    storedCalibration.set(calibration);
    await hold(NEUTRAL_HEAD);
    await hold(LEFT_HEAD);

    expect(text('.symbol')).toBe('●');
    expect(eventItems()).toEqual([]);
  });
});
