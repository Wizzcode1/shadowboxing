import { buildCueSchedule } from './cue-schedule';
import { CUE_DISPLAY_MS, CUE_FREE_START_MS, CUE_LABELS, MAX_RECORDING_MS } from './recorder-config';

const OPTIONS = { seed: 42, labels: CUE_LABELS, minGapMs: 2000, maxGapMs: 4000 };

describe('buildCueSchedule', () => {
  it('returns the same sequence for the same seed', () => {
    expect(buildCueSchedule(OPTIONS)).toEqual(buildCueSchedule(OPTIONS));
  });

  it('returns a different sequence for a different seed', () => {
    expect(buildCueSchedule({ ...OPTIONS, seed: 43 })).not.toEqual(buildCueSchedule(OPTIONS));
  });

  it('keeps the countdown and the still-in-guard segment (first 6 s) free of cues', () => {
    for (let seed = 0; seed < 50; seed++) {
      const [first] = buildCueSchedule({ ...OPTIONS, seed });
      expect(first?.t).toBeGreaterThanOrEqual(CUE_FREE_START_MS + OPTIONS.minGapMs);
    }
  });

  it('spaces cues within [minGapMs, maxGapMs]', () => {
    const schedule = buildCueSchedule(OPTIONS);
    expect(schedule.length).toBeGreaterThan(50);
    schedule.slice(1).forEach((cue, index) => {
      const gap = cue.t - (schedule[index]?.t ?? 0);
      expect(gap).toBeGreaterThanOrEqual(OPTIONS.minGapMs);
      expect(gap).toBeLessThanOrEqual(OPTIONS.maxGapMs);
    });
  });

  it('uses only the requested labels', () => {
    const schedule = buildCueSchedule({ ...OPTIONS, labels: ['DUCK'] });
    expect(schedule.every((cue) => cue.label === 'DUCK')).toBe(true);
  });

  it('uses every requested label', () => {
    const labels = new Set(buildCueSchedule(OPTIONS).map((cue) => cue.label));
    expect(labels).toEqual(new Set(CUE_LABELS));
  });

  it('ends early enough for the last cue to be fully displayed within the time limit', () => {
    const schedule = buildCueSchedule(OPTIONS);
    expect(schedule.at(-1)?.t).toBeLessThanOrEqual(MAX_RECORDING_MS - CUE_DISPLAY_MS);
  });

  it('rejects invalid options', () => {
    expect(() => buildCueSchedule({ ...OPTIONS, labels: [] })).toThrow(RangeError);
    expect(() => buildCueSchedule({ ...OPTIONS, minGapMs: 5000 })).toThrow(RangeError);
  });
});
