import {
  buildRecordingFileName,
  validateRecorderConfig,
  type RecorderConfig,
} from './recorder-config';

const CONFIG: RecorderConfig = {
  scenario: 'dodges_cued',
  stance: 'orthodox',
  mode: 'cue',
  labels: ['DUCK'],
  minGapMs: 2000,
  maxGapMs: 4000,
  seed: 1,
};

describe('buildRecordingFileName', () => {
  it('formats <scenario>_<yyyyMMdd-HHmmss>.pose.jsonl.gz in local time', () => {
    expect(buildRecordingFileName('dodges_cued', new Date(2026, 0, 5, 7, 8, 9))).toBe(
      'dodges_cued_20260105-070809.pose.jsonl.gz',
    );
  });
});

describe('validateRecorderConfig', () => {
  it('accepts a valid config', () => {
    expect(validateRecorderConfig(CONFIG)).toEqual([]);
  });

  it.each(['', 'Dodges', 'dodge-left', 'dodge left', 'zażółć'])(
    'rejects scenario %j',
    (scenario) => {
      expect(validateRecorderConfig({ ...CONFIG, scenario })).toHaveLength(1);
    },
  );

  it('requires at least one label in cue mode only', () => {
    expect(validateRecorderConfig({ ...CONFIG, labels: [] })).toHaveLength(1);
    expect(validateRecorderConfig({ ...CONFIG, mode: 'hotkey', labels: [] })).toEqual([]);
  });

  it('rejects an inverted or too short gap range', () => {
    expect(validateRecorderConfig({ ...CONFIG, minGapMs: 5000 })).toHaveLength(1);
    expect(validateRecorderConfig({ ...CONFIG, minGapMs: 100 })).toHaveLength(1);
    expect(validateRecorderConfig({ ...CONFIG, minGapMs: NaN })).toHaveLength(1);
  });

  it('rejects a non-integer seed', () => {
    expect(validateRecorderConfig({ ...CONFIG, seed: NaN })).toHaveLength(1);
  });
});
