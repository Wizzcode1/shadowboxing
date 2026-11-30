import type { OneEuroParams } from './config';

/** Smoothing factor of a first-order low-pass filter for a cutoff (Hz) and time step (s). */
function smoothingFactor(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

/**
 * One Euro filter (Casiez, Roussel, Vogel 2012): adaptive low-pass filter driven by frame
 * timestamps in ms. The first sample passes through unchanged.
 */
export class OneEuroFilter {
  private readonly params: OneEuroParams;
  private prevT: number | null = null;
  private prevX = 0;
  private prevDx = 0;

  constructor(params: OneEuroParams) {
    this.params = { ...params };
  }

  filter(x: number, t: number): number {
    if (this.prevT === null) {
      this.prevT = t;
      this.prevX = x;
      this.prevDx = 0;
      return x;
    }
    const dt = (t - this.prevT) / 1000;
    if (dt <= 0) {
      return this.prevX;
    }
    const { minCutoff, beta, dCutoff } = this.params;
    const aD = smoothingFactor(dCutoff, dt);
    const dx = aD * ((x - this.prevX) / dt) + (1 - aD) * this.prevDx;
    const a = smoothingFactor(minCutoff + beta * Math.abs(dx), dt);
    const filtered = a * x + (1 - a) * this.prevX;

    this.prevT = t;
    this.prevX = filtered;
    this.prevDx = dx;
    return filtered;
  }

  reset(): void {
    this.prevT = null;
  }
}
