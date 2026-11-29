import { LM_LENGTH, LM_STRIDE, POSE_LANDMARK } from '@shadowboxing/pose-recording';
import { drawSkeleton, toOverlayPoint, type SkeletonConnection } from './skeleton-overlay';

const WIDTH = 1280;
const HEIGHT = 720;

describe('toOverlayPoint', () => {
  it('scales normalized coordinates to overlay pixels', () => {
    expect(toOverlayPoint(0.25, 0.5, WIDTH, HEIGHT, false)).toEqual({ x: 320, y: 360 });
  });

  it('flips the x axis for the mirrored preview and keeps y', () => {
    expect(toOverlayPoint(0.25, 0.5, WIDTH, HEIGHT, true)).toEqual({ x: 960, y: 360 });
  });

  it('maps the image edges onto the opposite overlay edges when mirrored', () => {
    expect(toOverlayPoint(0, 0, WIDTH, HEIGHT, true)).toEqual({ x: WIDTH, y: 0 });
    expect(toOverlayPoint(1, 1, WIDTH, HEIGHT, true)).toEqual({ x: 0, y: HEIGHT });
  });

  it('keeps the image centre in place', () => {
    expect(toOverlayPoint(0.5, 0.5, WIDTH, HEIGHT, true)).toEqual(
      toOverlayPoint(0.5, 0.5, WIDTH, HEIGHT, false),
    );
  });
});

describe('drawSkeleton', () => {
  const SHOULDERS: SkeletonConnection = {
    start: POSE_LANDMARK.LEFT_SHOULDER,
    end: POSE_LANDMARK.RIGHT_SHOULDER,
  };
  const LEFT_UPPER_ARM: SkeletonConnection = {
    start: POSE_LANDMARK.LEFT_SHOULDER,
    end: POSE_LANDMARK.LEFT_ELBOW,
  };

  function makeContext() {
    return {
      canvas: { width: WIDTH, height: HEIGHT },
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
    };
  }

  function draw(lm: (number | null)[] | null, connections: SkeletonConnection[], mirrored = true) {
    const ctx = makeContext();
    drawSkeleton(ctx as unknown as CanvasRenderingContext2D, lm, connections, mirrored);
    return ctx;
  }

  function makeLandmarks(points: Record<number, [x: number, y: number, visibility: number]>) {
    const lm: (number | null)[] = Array.from({ length: LM_LENGTH }, (_, i) =>
      i % LM_STRIDE === LM_STRIDE - 1 ? null : 0,
    );
    for (const [index, [x, y, visibility]] of Object.entries(points)) {
      lm.splice(Number(index) * LM_STRIDE, 4, x, y, 0, visibility);
    }
    return lm;
  }

  const lm = makeLandmarks({
    [POSE_LANDMARK.LEFT_SHOULDER]: [0.75, 0.25, 1],
    [POSE_LANDMARK.RIGHT_SHOULDER]: [0.25, 0.25, 1],
    [POSE_LANDMARK.LEFT_ELBOW]: [0.875, 0.5, 0.2],
  });

  it('draws visible segments mirrored', () => {
    const ctx = draw(lm, [SHOULDERS]);

    expect(ctx.moveTo).toHaveBeenCalledExactlyOnceWith(320, 180);
    expect(ctx.lineTo).toHaveBeenCalledExactlyOnceWith(960, 180);
    expect(ctx.stroke).toHaveBeenCalledOnce();
  });

  it('draws raw coordinates when not mirrored', () => {
    const ctx = draw(lm, [SHOULDERS], false);

    expect(ctx.moveTo).toHaveBeenCalledExactlyOnceWith(960, 180);
    expect(ctx.lineTo).toHaveBeenCalledExactlyOnceWith(320, 180);
  });

  it('skips segments with a poorly visible endpoint', () => {
    const ctx = draw(lm, [LEFT_UPPER_ARM]);

    expect(ctx.moveTo).not.toHaveBeenCalled();
    expect(ctx.lineTo).not.toHaveBeenCalled();
  });

  it('only clears the overlay when there is no person', () => {
    const ctx = draw(null, [SHOULDERS]);

    expect(ctx.clearRect).toHaveBeenCalledExactlyOnceWith(0, 0, WIDTH, HEIGHT);
    expect(ctx.stroke).not.toHaveBeenCalled();
  });
});
