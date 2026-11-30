import type { PoseEvent } from '@shadowboxing/pose-core';
import { EVENT_TEXT, MAX_EVENTS, STATE_VIEW, appendEvents } from './dodge-view';

describe('dodge view', () => {
  it('shows the indicator symbols from the step specification', () => {
    expect(STATE_VIEW.DODGE_LEFT.symbol).toBe('←');
    expect(STATE_VIEW.DODGE_RIGHT.symbol).toBe('→');
    expect(STATE_VIEW.DUCK.symbol).toBe('↓');
    expect(STATE_VIEW.NEUTRAL.symbol).toBe('●');
    expect(new Set(Object.values(STATE_VIEW).map((view) => view.symbol)).size).toBe(5);
  });

  it('has a text for every state and event type', () => {
    for (const text of [
      ...Object.values(STATE_VIEW).map((v) => v.label),
      ...Object.values(EVENT_TEXT),
    ]) {
      expect(text.length).toBeGreaterThan(0);
    }
  });

  it('keeps the log newest first', () => {
    const first: PoseEvent = { type: 'DODGE_LEFT', t: 100 };
    const second: PoseEvent = { type: 'RETURN_NEUTRAL', t: 200 };
    const third: PoseEvent = { type: 'DUCK', t: 200 };

    const log = appendEvents(appendEvents([], [first]), [second, third]);
    expect(log).toEqual([third, second, first]);
  });

  it('keeps only the last 20 events', () => {
    let log: readonly PoseEvent[] = [];
    for (let t = 0; t < 30; t += 1) {
      log = appendEvents(log, [{ type: 'DUCK', t }]);
    }
    expect(log).toHaveLength(MAX_EVENTS);
    expect(MAX_EVENTS).toBe(20);
    expect(log[0]?.t).toBe(29);
    expect(log.at(-1)?.t).toBe(10);
  });

  it('does not modify the previous log', () => {
    const log: readonly PoseEvent[] = [{ type: 'DUCK', t: 1 }];
    appendEvents(log, [{ type: 'RETURN_NEUTRAL', t: 2 }]);
    expect(log).toEqual([{ type: 'DUCK', t: 1 }]);
  });
});
