import { ProcessingMeter } from './processing-meter';

describe('ProcessingMeter', () => {
  it('reports zeros without samples', () => {
    expect(new ProcessingMeter().snapshot(5000)).toEqual({ fps: 0, inferenceMs: 0 });
  });

  it('averages frame rate and inference time over the last second', () => {
    const meter = new ProcessingMeter();
    for (let i = 1; i <= 30; i++) {
      meter.add((i * 1000) / 30, i % 2 === 0 ? 10 : 20);
    }

    const stats = meter.snapshot(1000);

    expect(stats.fps).toBe(30);
    expect(stats.inferenceMs).toBeCloseTo(15);
  });

  it('forgets samples older than the window', () => {
    const meter = new ProcessingMeter();
    meter.add(0, 100);
    meter.add(100, 100);
    meter.add(1500, 8);
    meter.add(1900, 12);

    expect(meter.snapshot(2000)).toEqual({ fps: 2, inferenceMs: 10 });
  });

  it('excludes a sample exactly one window old', () => {
    const meter = new ProcessingMeter();
    meter.add(1000, 5);

    expect(meter.snapshot(2000)).toEqual({ fps: 0, inferenceMs: 0 });
  });

  it('decays to zero when processing stalls', () => {
    const meter = new ProcessingMeter();
    meter.add(100, 10);
    meter.add(200, 10);

    expect(meter.snapshot(300).fps).toBe(2);
    expect(meter.snapshot(1150).fps).toBe(1);
    expect(meter.snapshot(1300)).toEqual({ fps: 0, inferenceMs: 0 });
  });

  it('supports a custom window', () => {
    const meter = new ProcessingMeter(500);
    meter.add(100, 4);
    meter.add(600, 6);
    meter.add(900, 8);

    expect(meter.snapshot(1000)).toEqual({ fps: 4, inferenceMs: 7 });
  });

  it('clears samples on reset', () => {
    const meter = new ProcessingMeter();
    meter.add(10, 10);
    meter.reset();

    expect(meter.snapshot(20)).toEqual({ fps: 0, inferenceMs: 0 });
  });
});
