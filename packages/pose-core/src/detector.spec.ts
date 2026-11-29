import { describe, expect, it } from 'vitest';
import type { PoseFrame, RecordingHeader } from '@shadowboxing/pose-recording';
import { runDetector, type PoseDetector, type PoseEvent } from './detector';
import { createDetector, listDetectors, registerDetector } from './detector-registry';
import { createFakeDetector } from './testing/fake-detector';

const frame = (t: number): PoseFrame => ({ t, lm: null, wlm: null });
const header = {} as RecordingHeader;

describe('runDetector', () => {
  it('returns all events in emission order', () => {
    const detector = createFakeDetector([
      { type: 'DUCK', t: 70 },
      { type: 'DODGE_LEFT', t: 30 },
      { type: 'RETURN_NEUTRAL', t: 60 },
    ]);
    const events = runDetector(detector, [frame(0), frame(33), frame(66), frame(100)]);
    expect(events).toEqual([
      { type: 'DODGE_LEFT', t: 30 },
      { type: 'RETURN_NEUTRAL', t: 60 },
      { type: 'DUCK', t: 70 },
    ]);
  });

  it('returns no events without frames or without events', () => {
    expect(runDetector(createFakeDetector([{ type: 'DUCK', t: 1 }]), [])).toEqual([]);
    expect(runDetector(createFakeDetector([]), [frame(0), frame(33)])).toEqual([]);
  });

  it('passes frames to the detector in order and concatenates multiple events per frame', () => {
    const seen: number[] = [];
    const detector: PoseDetector = {
      process(f) {
        seen.push(f.t);
        return [
          { type: 'DUCK', t: f.t },
          { type: 'RETURN_NEUTRAL', t: f.t },
        ];
      },
    };
    const events = runDetector(detector, [frame(1), frame(2)]);
    expect(seen).toEqual([1, 2]);
    expect(events.map((e: PoseEvent) => `${e.type}@${e.t}`)).toEqual([
      'DUCK@1',
      'RETURN_NEUTRAL@1',
      'DUCK@2',
      'RETURN_NEUTRAL@2',
    ]);
  });
});

describe('createFakeDetector', () => {
  it('emits each scripted event once, keeping its timestamp', () => {
    const detector = createFakeDetector([{ type: 'DODGE_LEFT', t: 50 }]);
    expect(detector.process(frame(40))).toEqual([]);
    expect(detector.process(frame(66))).toEqual([{ type: 'DODGE_LEFT', t: 50 }]);
    expect(detector.process(frame(99))).toEqual([]);
  });
});

describe('detector registry', () => {
  it('creates a registered detector with the recording context', () => {
    const frames = [frame(0)];
    let received: unknown;
    registerDetector('registry-test-a', (context) => {
      received = context;
      return createFakeDetector([]);
    });
    createDetector('registry-test-a', { header, frames });
    expect(received).toEqual({ header, frames });
    expect(listDetectors()).toContain('registry-test-a');
  });

  it('creates an independent detector per call', () => {
    registerDetector('registry-test-b', () => createFakeDetector([{ type: 'DUCK', t: 0 }]));
    const first = createDetector('registry-test-b', { header, frames: [] });
    const second = createDetector('registry-test-b', { header, frames: [] });
    expect(first.process(frame(0))).toHaveLength(1);
    expect(second.process(frame(0))).toHaveLength(1);
  });

  it('rejects duplicate names', () => {
    registerDetector('registry-test-c', () => createFakeDetector([]));
    expect(() => registerDetector('registry-test-c', () => createFakeDetector([]))).toThrow(
      /already registered/,
    );
  });

  it('rejects unknown names and lists the registered ones', () => {
    registerDetector('registry-test-d', () => createFakeDetector([]));
    expect(() => createDetector('nope', { header, frames: [] })).toThrow(
      /Unknown detector "nope".*registry-test-d/,
    );
  });
});
