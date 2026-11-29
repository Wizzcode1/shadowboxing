export interface ProcessingStats {
  /** Frames processed per second. */
  fps: number;
  /** Mean inference time in ms. */
  inferenceMs: number;
}

interface Sample {
  t: number;
  inferenceMs: number;
}

const DEFAULT_WINDOW_MS = 1000;

/** Rolling average of processing rate and inference time over the last `windowMs`. */
export class ProcessingMeter {
  private samples: Sample[] = [];

  constructor(private readonly windowMs = DEFAULT_WINDOW_MS) {}

  /** Registers a processed frame; `t` is the frame timestamp in ms. */
  add(t: number, inferenceMs: number): void {
    this.samples.push({ t, inferenceMs });
  }

  /** Stats for the window `(now - windowMs, now]`; drops older samples. */
  snapshot(now: number): ProcessingStats {
    const cutoff = now - this.windowMs;
    this.samples = this.samples.filter((sample) => sample.t > cutoff);

    const count = this.samples.length;
    if (count === 0) {
      return { fps: 0, inferenceMs: 0 };
    }
    const totalInferenceMs = this.samples.reduce((sum, sample) => sum + sample.inferenceMs, 0);
    return { fps: (count * 1000) / this.windowMs, inferenceMs: totalInferenceMs / count };
  }

  reset(): void {
    this.samples = [];
  }
}
