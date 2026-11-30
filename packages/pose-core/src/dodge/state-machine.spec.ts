import { describe, expect, it } from 'vitest';
import type { PoseEvent } from '../detector';
import type { Features } from '../features/features';
import {
  DEFAULT_DODGE_DETECTOR_CONFIG,
  resolveDodgeDetectorConfig,
  type DodgeDetectorConfig,
} from './config';
import { DodgeStateMachine } from './state-machine';

type Values = Partial<Omit<Features, 't'>> | null;

/**
 * The start values of docs/mvp1-spec.md §6 without a lean requirement: these tests cover the
 * mechanics of the machine, independent of the tuned defaults.
 */
const START: DodgeDetectorConfig = {
  lateralEnter: 0.35,
  lateralExit: 0.2,
  leanEnter: 0,
  leanExit: 0,
  verticalEnter: 0.3,
  verticalExit: 0.15,
  minDurationMs: 60,
  trackingLostMs: 300,
};

const NEUTRAL: Values = {};
const LEFT: Values = { lateral: 0.4 };
const RIGHT: Values = { lateral: -0.4 };
const DOWN: Values = { vertical: 0.4 };
const NONE: Values = null;

function step(machine: DodgeStateMachine, t: number, values: Values): PoseEvent[] {
  const features = values && { t, lateral: 0, vertical: 0, lean: 0, shoulderLateral: 0, ...values };
  return machine.update(features, t);
}

/** Feeds `[t, values]` steps and returns all events as `TYPE@t`. */
function run(machine: DodgeStateMachine, steps: readonly (readonly [number, Values])[]): string[] {
  return steps.flatMap(([t, values]) => step(machine, t, values)).map((e) => `${e.type}@${e.t}`);
}

/** Machine already in the given dodge state (entered at t = 60). */
function machineIn(values: Values, config: DodgeDetectorConfig = START): DodgeStateMachine {
  const machine = new DodgeStateMachine(config);
  run(machine, [
    [0, values],
    [30, values],
    [60, values],
  ]);
  return machine;
}

describe('DodgeStateMachine: entering a dodge', () => {
  it('starts in NEUTRAL and stays there without movement', () => {
    const machine = new DodgeStateMachine(START);
    expect(machine.state).toBe('NEUTRAL');
    expect(
      run(machine, [
        [0, NEUTRAL],
        [33, { lateral: 0.34, vertical: 0.29 }],
        [66, { lateral: -0.34 }],
        [500, NEUTRAL],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('NEUTRAL');
  });

  it.each([
    ['DODGE_LEFT', LEFT],
    ['DODGE_RIGHT', RIGHT],
    ['DUCK', DOWN],
  ] as const)('enters %s once the threshold has been exceeded for minDurationMs', (type, pose) => {
    const machine = new DodgeStateMachine(START);
    expect(step(machine, 0, NEUTRAL)).toEqual([]);
    expect(step(machine, 100, pose)).toEqual([]);
    expect(step(machine, 130, pose)).toEqual([]);
    expect(machine.state).toBe('NEUTRAL');

    // The event carries the timestamp of the frame in which the duration was reached.
    expect(step(machine, 160, pose)).toEqual([{ type, t: 160 }]);
    expect(machine.state).toBe(type);

    expect(step(machine, 190, pose)).toEqual([]);
    expect(step(machine, 1000, pose)).toEqual([]);
    expect(machine.state).toBe(type);
  });

  it('treats the enter thresholds as inclusive', () => {
    expect(machineIn({ lateral: 0.35 }).state).toBe('DODGE_LEFT');
    expect(machineIn({ lateral: -0.35 }).state).toBe('DODGE_RIGHT');
    expect(machineIn({ vertical: 0.3 }).state).toBe('DUCK');
    expect(machineIn({ lateral: 0.349, vertical: 0.299 }).state).toBe('NEUTRAL');
  });

  it('does not enter on an impulse shorter than minDurationMs', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, LEFT],
        [30, LEFT],
        [59, LEFT],
        [70, NEUTRAL],
        [100, DOWN],
        [150, DOWN],
        [155, NEUTRAL],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('NEUTRAL');
  });

  it('restarts the duration after every interruption', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, LEFT],
        [40, LEFT],
        [50, NEUTRAL],
        [60, LEFT],
        [100, LEFT],
        [119, LEFT],
        [120, LEFT],
      ]),
    ).toEqual(['DODGE_LEFT@120']);
  });

  it('restarts the duration when the side changes', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, LEFT],
        [50, LEFT],
        [55, RIGHT],
        [100, RIGHT],
        [115, RIGHT],
      ]),
    ).toEqual(['DODGE_RIGHT@115']);
  });
});

describe('DodgeStateMachine: hysteresis', () => {
  it('does not enter while the feature jitters around the enter threshold', () => {
    const machine = new DodgeStateMachine(START);
    const steps = Array.from(
      { length: 60 },
      (_, i) => [i * 33, { lateral: i % 2 === 0 ? 0.36 : 0.34 }] as const,
    );
    expect(run(machine, steps)).toEqual([]);
  });

  it('keeps the dodge between the exit and enter thresholds and returns below the exit one', () => {
    const machine = machineIn(LEFT);
    expect(
      run(machine, [
        [90, { lateral: 0.34 }],
        [120, { lateral: 0.36 }],
        [150, { lateral: 0.21 }],
        [180, { lateral: 0.2 }],
        [210, { lateral: 0.3 }],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('DODGE_LEFT');

    expect(step(machine, 240, { lateral: 0.19 })).toEqual([{ type: 'RETURN_NEUTRAL', t: 240 }]);
    expect(machine.state).toBe('NEUTRAL');
  });

  it('does not re-enter while the feature jitters around the exit threshold', () => {
    const machine = machineIn(LEFT);
    const steps = Array.from(
      { length: 60 },
      (_, i) => [100 + i * 33, { lateral: i % 2 === 0 ? 0.19 : 0.21 }] as const,
    );
    expect(run(machine, steps)).toEqual(['RETURN_NEUTRAL@100']);
    expect(machine.state).toBe('NEUTRAL');
  });

  it('applies the exit thresholds of the right dodge and the duck', () => {
    const right = machineIn(RIGHT);
    expect(step(right, 100, { lateral: -0.2 })).toEqual([]);
    expect(step(right, 130, { lateral: -0.19 })).toEqual([{ type: 'RETURN_NEUTRAL', t: 130 }]);

    const duck = machineIn(DOWN);
    expect(step(duck, 100, { vertical: 0.15 })).toEqual([]);
    expect(step(duck, 130, { vertical: 0.14 })).toEqual([{ type: 'RETURN_NEUTRAL', t: 130 }]);
  });

  it('returns to NEUTRAL before entering the opposite side', () => {
    const machine = machineIn(LEFT);
    expect(
      run(machine, [
        [100, RIGHT],
        [130, RIGHT],
        [160, RIGHT],
      ]),
    ).toEqual(['RETURN_NEUTRAL@100', 'DODGE_RIGHT@160']);
  });
});

describe('DodgeStateMachine: DUCK priority', () => {
  const BOTH: Values = { lateral: 0.5, vertical: 0.5 };

  it('enters DUCK when both thresholds are exceeded', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, BOTH],
        [30, BOTH],
        [60, BOTH],
        [90, BOTH],
        [300, BOTH],
      ]),
    ).toEqual(['DUCK@60']);
    expect(machine.state).toBe('DUCK');
  });

  it('waits for the duck instead of entering a side dodge that is already due', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, LEFT],
        [30, BOTH],
        [60, BOTH],
        [90, BOTH],
      ]),
    ).toEqual(['DUCK@90']);
  });

  it('enters the side dodge when the vertical threshold is exceeded only briefly', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, BOTH],
        [30, LEFT],
        [60, LEFT],
      ]),
    ).toEqual(['DODGE_LEFT@60']);
  });

  it('keeps DUCK regardless of lateral movement and allows a side dodge only after returning', () => {
    const machine = machineIn(DOWN);
    expect(
      run(machine, [
        [100, BOTH],
        [200, BOTH],
        [300, LEFT],
        [330, LEFT],
        [360, LEFT],
      ]),
    ).toEqual(['RETURN_NEUTRAL@300', 'DODGE_LEFT@360']);
  });

  it('does not switch from a side dodge to DUCK without returning to NEUTRAL', () => {
    const machine = machineIn(LEFT);
    expect(
      run(machine, [
        [100, BOTH],
        [200, BOTH],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('DODGE_LEFT');
  });
});

describe('DodgeStateMachine: tracking loss', () => {
  it('reports TRACKING_LOST once features have been missing for more than 300 ms', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, NEUTRAL],
        [100, NONE],
        [250, NONE],
        [400, NONE],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('NEUTRAL');

    expect(step(machine, 401, NONE)).toEqual([{ type: 'TRACKING_LOST', t: 401 }]);
    expect(machine.state).toBe('TRACKING_LOST');
    expect(step(machine, 430, NONE)).toEqual([]);
    expect(step(machine, 5000, NONE)).toEqual([]);
    expect(machine.state).toBe('TRACKING_LOST');
  });

  it('reports TRACKING_RESTORED and returns to NEUTRAL when features come back', () => {
    const machine = new DodgeStateMachine(START);
    run(machine, [
      [0, NONE],
      [301, NONE],
    ]);
    expect(machine.state).toBe('TRACKING_LOST');

    expect(step(machine, 330, NEUTRAL)).toEqual([{ type: 'TRACKING_RESTORED', t: 330 }]);
    expect(machine.state).toBe('NEUTRAL');
    expect(step(machine, 360, NEUTRAL)).toEqual([]);
  });

  it('emits no dodge events while tracking is lost and requires a full duration afterwards', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, LEFT],
        [30, LEFT],
        [40, NONE],
        [341, NONE],
        [400, NONE],
        [500, LEFT],
        [530, LEFT],
        [559, LEFT],
        [560, LEFT],
      ]),
    ).toEqual(['TRACKING_LOST@341', 'TRACKING_RESTORED@500', 'DODGE_LEFT@560']);
  });

  it('keeps a dodge through a gap of up to 300 ms', () => {
    const machine = machineIn(LEFT);
    expect(
      run(machine, [
        [100, NONE],
        [250, NONE],
        [400, NONE],
        [430, LEFT],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('DODGE_LEFT');
    expect(step(machine, 460, NEUTRAL)).toEqual([{ type: 'RETURN_NEUTRAL', t: 460 }]);
  });

  it('leaves a dodge with TRACKING_LOST only and is NEUTRAL after the restore', () => {
    const machine = machineIn(DOWN);
    expect(
      run(machine, [
        [100, NONE],
        [401, NONE],
        [500, NEUTRAL],
      ]),
    ).toEqual(['TRACKING_LOST@401', 'TRACKING_RESTORED@500']);
    expect(machine.state).toBe('NEUTRAL');
  });

  it('treats a frame without features as an interruption of the enter duration', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, LEFT],
        [30, LEFT],
        [45, NONE],
        [60, LEFT],
        [90, LEFT],
        [120, LEFT],
      ]),
    ).toEqual(['DODGE_LEFT@120']);
  });

  it('measures every gap separately', () => {
    const machine = new DodgeStateMachine(START);
    expect(
      run(machine, [
        [0, NONE],
        [250, NONE],
        [260, NEUTRAL],
        [270, NONE],
        [520, NONE],
        [570, NONE],
        [571, NONE],
      ]),
    ).toEqual(['TRACKING_LOST@571']);
  });
});

describe('DodgeStateMachine: trunk lean', () => {
  const LEAN: DodgeDetectorConfig = { ...START, leanEnter: 5, leanExit: 3 };
  const leaning = (values: Values) => machineIn(values, LEAN);

  it('requires the head shift and the lean towards the same side', () => {
    expect(leaning({ lateral: 0.4, lean: 5 }).state).toBe('DODGE_LEFT');
    expect(leaning({ lateral: -0.4, lean: -5 }).state).toBe('DODGE_RIGHT');

    // Stepping sideways moves the head without leaning the trunk.
    expect(leaning({ lateral: 0.4 }).state).toBe('NEUTRAL');
    expect(leaning({ lateral: 0.4, lean: 4.9 }).state).toBe('NEUTRAL');
    expect(leaning({ lateral: -0.4, lean: -4.9 }).state).toBe('NEUTRAL');
    expect(leaning({ lean: 20 }).state).toBe('NEUTRAL');
    expect(leaning({ lateral: 0.4, lean: -20 }).state).toBe('NEUTRAL');
    expect(leaning({ lateral: -0.4, lean: 20 }).state).toBe('NEUTRAL');
  });

  it('restarts the duration when the lean drops below the enter threshold', () => {
    const machine = new DodgeStateMachine(LEAN);
    expect(
      run(machine, [
        [0, { lateral: 0.4, lean: 6 }],
        [30, { lateral: 0.4, lean: 6 }],
        [45, { lateral: 0.4, lean: 4 }],
        [60, { lateral: 0.4, lean: 6 }],
        [90, { lateral: 0.4, lean: 6 }],
        [120, { lateral: 0.4, lean: 6 }],
      ]),
    ).toEqual(['DODGE_LEFT@120']);
  });

  it('keeps the dodge down to the exit thresholds and returns when the lean drops below its own', () => {
    const machine = leaning({ lateral: 0.4, lean: 8 });
    expect(
      run(machine, [
        [90, { lateral: 0.4, lean: 4 }],
        [120, { lateral: 0.2, lean: 3 }],
      ]),
    ).toEqual([]);
    expect(machine.state).toBe('DODGE_LEFT');

    // The head is still off the baseline (e.g. the user stands further left), the trunk is upright.
    expect(step(machine, 150, { lateral: 0.4, lean: 2.9 })).toEqual([
      { type: 'RETURN_NEUTRAL', t: 150 },
    ]);
    expect(step(machine, 180, { lateral: 0.4, lean: 2.9 })).toEqual([]);
    expect(machine.state).toBe('NEUTRAL');
  });

  it('returns from the right dodge when the head or the lean comes back', () => {
    const byHead = leaning({ lateral: -0.4, lean: -8 });
    expect(step(byHead, 100, { lateral: -0.19, lean: -8 })).toEqual([
      { type: 'RETURN_NEUTRAL', t: 100 },
    ]);

    const byLean = leaning({ lateral: -0.4, lean: -8 });
    expect(step(byLean, 100, { lateral: -0.4, lean: -3 })).toEqual([]);
    expect(step(byLean, 130, { lateral: -0.4, lean: -2.9 })).toEqual([
      { type: 'RETURN_NEUTRAL', t: 130 },
    ]);
  });

  it('does not require a lean for DUCK', () => {
    expect(leaning({ vertical: 0.4 }).state).toBe('DUCK');
  });
});

describe('DodgeDetectorConfig', () => {
  it('uses the values tuned in step 1.4', () => {
    expect(resolveDodgeDetectorConfig()).toEqual({
      lateralEnter: 0.15,
      lateralExit: 0.1,
      leanEnter: 5,
      leanExit: 3,
      verticalEnter: 0.3,
      verticalExit: 0.15,
      minDurationMs: 0,
      trackingLostMs: 300,
    });
  });

  it('by default enters without a delay and ignores a head shift without a lean', () => {
    const machine = new DodgeStateMachine();
    expect(step(machine, 0, { lateral: 0.5 })).toEqual([]);
    expect(step(machine, 33, { lateral: 0.15, lean: 5 })).toEqual([{ type: 'DODGE_LEFT', t: 33 }]);
    expect(step(machine, 66, { lateral: 0.1, lean: 3 })).toEqual([]);
    expect(step(machine, 99, { lateral: 0.09, lean: 3 })).toEqual([
      { type: 'RETURN_NEUTRAL', t: 99 },
    ]);
    expect(step(machine, 132, { vertical: 0.3 })).toEqual([{ type: 'DUCK', t: 132 }]);
  });

  it('merges overrides over the defaults', () => {
    expect(resolveDodgeDetectorConfig({ minDurationMs: 100 })).toEqual({
      ...DEFAULT_DODGE_DETECTOR_CONFIG,
      minDurationMs: 100,
    });
  });

  it('rejects exit thresholds above the enter thresholds', () => {
    expect(() => resolveDodgeDetectorConfig({ lateralExit: 0.4 })).toThrow(/exit thresholds/);
    expect(() => resolveDodgeDetectorConfig({ leanExit: 6 })).toThrow(/exit thresholds/);
    expect(() => resolveDodgeDetectorConfig({ verticalEnter: 0.1 })).toThrow(/exit thresholds/);
  });

  it('is applied by the state machine', () => {
    const machine = new DodgeStateMachine({
      lateralEnter: 1,
      lateralExit: 0.9,
      leanEnter: 0,
      leanExit: 0,
      minDurationMs: 0,
      trackingLostMs: 50,
    });
    expect(
      run(machine, [
        [0, { lateral: 0.99 }],
        [10, { lateral: 1 }],
        [20, { lateral: 0.9 }],
        [30, { lateral: 0.89 }],
        [40, NONE],
        [90, NONE],
        [91, NONE],
        // With minDurationMs = 0 the restore frame may enter a dodge right away.
        [100, { lateral: -1 }],
      ]),
    ).toEqual([
      'DODGE_LEFT@10',
      'RETURN_NEUTRAL@30',
      'TRACKING_LOST@91',
      'TRACKING_RESTORED@100',
      'DODGE_RIGHT@100',
    ]);
  });
});
