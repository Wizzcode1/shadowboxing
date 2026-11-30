import type { PoseEvent } from '../detector';
import type { Features } from '../features/features';
import { resolveDodgeDetectorConfig, type DodgeDetectorConfig } from './config';

export type DodgeState = 'NEUTRAL' | 'DODGE_LEFT' | 'DODGE_RIGHT' | 'DUCK' | 'TRACKING_LOST';

type SideDodge = 'DODGE_LEFT' | 'DODGE_RIGHT';
type Dodge = SideDodge | 'DUCK';

/** Side towards which both the head shift and the trunk lean reach the given thresholds. */
function sideDodge(features: Features, lateral: number, lean: number): SideDodge | null {
  if (features.lateral >= lateral && features.lean >= lean) {
    return 'DODGE_LEFT';
  }
  if (features.lateral <= -lateral && features.lean <= -lean) {
    return 'DODGE_RIGHT';
  }
  return null;
}

/**
 * Dodge state machine (docs/mvp1-spec.md §6), driven by per-frame features and frame timestamps.
 * A dodge state is entered only from `NEUTRAL` and left only to `NEUTRAL` or `TRACKING_LOST`.
 */
export class DodgeStateMachine {
  private readonly config: DodgeDetectorConfig;
  private current: DodgeState = 'NEUTRAL';
  /** Timestamp of the first frame of the current run of frames without features. */
  private missingSince: number | null = null;
  /** Timestamp since which `vertical` has been at or above its enter threshold. */
  private duckSince: number | null = null;
  /** Side whose enter thresholds `lateral` and `lean` have been exceeding, and since when. */
  private sideRun: { type: SideDodge; since: number } | null = null;

  constructor(overrides?: Partial<DodgeDetectorConfig>) {
    this.config = resolveDodgeDetectorConfig(overrides);
  }

  get state(): DodgeState {
    return this.current;
  }

  /** Consumes the features of the frame at time `t` (`null` = no features) and returns its events. */
  update(features: Features | null, t: number): PoseEvent[] {
    if (!features) {
      return this.onMissingFeatures(t);
    }
    this.missingSince = null;

    const events: PoseEvent[] = [];
    if (this.current === 'TRACKING_LOST') {
      this.current = 'NEUTRAL';
      events.push({ type: 'TRACKING_RESTORED', t });
    } else if (this.current !== 'NEUTRAL' && this.hasReturned(this.current, features)) {
      this.current = 'NEUTRAL';
      events.push({ type: 'RETURN_NEUTRAL', t });
    }

    if (this.current === 'NEUTRAL') {
      const dodge = this.enteredDodge(features, t);
      if (dodge) {
        this.current = dodge;
        this.resetEnterTimers();
        events.push({ type: dodge, t });
      }
    }
    return events;
  }

  private onMissingFeatures(t: number): PoseEvent[] {
    // A gap interrupts any run above an enter threshold.
    this.resetEnterTimers();
    this.missingSince ??= t;
    if (this.current === 'TRACKING_LOST' || t - this.missingSince <= this.config.trackingLostMs) {
      return [];
    }
    this.current = 'TRACKING_LOST';
    return [{ type: 'TRACKING_LOST', t }];
  }

  private hasReturned(dodge: Dodge, features: Features): boolean {
    const { lateralExit, leanExit, verticalExit } = this.config;
    return dodge === 'DUCK'
      ? features.vertical < verticalExit
      : sideDodge(features, lateralExit, leanExit) !== dodge;
  }

  /** Advances the enter timers and returns the dodge whose condition is met in this frame. */
  private enteredDodge(features: Features, t: number): Dodge | null {
    const { lateralEnter, leanEnter, verticalEnter, minDurationMs } = this.config;

    this.duckSince = features.vertical >= verticalEnter ? (this.duckSince ?? t) : null;

    const side = sideDodge(features, lateralEnter, leanEnter);
    if (side !== this.sideRun?.type) {
      this.sideRun = side ? { type: side, since: t } : null;
    }

    // DUCK has priority: while its threshold is exceeded, no side dodge is entered.
    if (this.duckSince !== null) {
      return t - this.duckSince >= minDurationMs ? 'DUCK' : null;
    }
    return this.sideRun && t - this.sideRun.since >= minDurationMs ? this.sideRun.type : null;
  }

  private resetEnterTimers(): void {
    this.duckSince = null;
    this.sideRun = null;
  }
}
