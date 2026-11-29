import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  LANDMARK_SCHEMA,
  RECORDING_FORMAT,
  RECORDING_VERSION,
  STANCES,
  type PoseFrame,
  type RecordingHeader,
  type Stance,
} from '@shadowboxing/pose-recording';
import packageJson from '../../../package.json';
import { CAMERA_CONSTRAINTS, CameraService } from '../camera/camera.service';
import { PoseService } from '../pose/pose.service';
import { DISPLAY_MIRRORED, Preview } from '../preview/preview';
import { buildCueSchedule } from './cue-schedule';
import { CueSound } from './cue-sound';
import {
  CUE_LABELS,
  CUE_TEXT,
  DEFAULT_MAX_GAP_MS,
  DEFAULT_MIN_GAP_MS,
  MAX_RECORDING_MS,
  RECORDER_MODES,
  buildRecordingFileName,
  validateRecorderConfig,
  type CueLabel,
  type RecorderConfig,
  type RecorderMode,
} from './recorder-config';
import { keyToLabel } from './recorder-hotkeys';
import { browserSaveEnvironment, saveRecording } from './recording-export';
import { RecordingSession, type SessionSnapshot } from './recording-session';

const MP_VERSION = packageJson.dependencies['@mediapipe/tasks-vision'];
const UI_UPDATE_INTERVAL_MS = 100;

interface ActiveRecording {
  session: RecordingSession;
  stream: MediaStream | null;
  model: string;
  startedAt: Date;
  scenario: string;
}

interface FinishedRecording {
  bytes: Uint8Array<ArrayBuffer>;
  fileName: string;
  summary: SessionSnapshot;
}

@Component({
  imports: [DecimalPipe, Preview],
  selector: 'app-recorder',
  host: { '(window:keydown)': 'onKeydown($event)' },
  styleUrl: './recorder.scss',
  templateUrl: './recorder.html',
})
export class Recorder {
  protected readonly camera = inject(CameraService);
  protected readonly pose = inject(PoseService);
  protected readonly modes = RECORDER_MODES;
  protected readonly stances = STANCES;
  protected readonly cueLabels = CUE_LABELS;
  protected readonly cueText = CUE_TEXT;
  protected readonly maxMinutes = MAX_RECORDING_MS / 60_000;

  protected readonly scenario = signal('dodges_cued');
  protected readonly stance = signal<Stance>('orthodox');
  protected readonly mode = signal<RecorderMode>('cue');
  protected readonly labels = signal<readonly CueLabel[]>(CUE_LABELS);
  protected readonly minGapMs = signal(DEFAULT_MIN_GAP_MS);
  protected readonly maxGapMs = signal(DEFAULT_MAX_GAP_MS);
  protected readonly seed = signal(Math.floor(Math.random() * 1_000_000));
  protected readonly soundEnabled = signal(true);

  protected readonly snapshot = signal<SessionSnapshot | null>(null);
  protected readonly finished = signal<FinishedRecording | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly recording = computed(() => this.snapshot() !== null);

  protected readonly errors = computed(() => validateRecorderConfig(this.config()));
  protected readonly canStart = computed(
    () =>
      this.errors().length === 0 &&
      this.camera.state() === 'active' &&
      this.pose.status() === 'ready' &&
      !this.recording(),
  );

  private readonly config = computed<RecorderConfig>(() => ({
    scenario: this.scenario(),
    stance: this.stance(),
    mode: this.mode(),
    labels: this.labels(),
    minGapMs: this.minGapMs(),
    maxGapMs: this.maxGapMs(),
    seed: this.seed(),
  }));

  private readonly sound = new CueSound();
  private active: ActiveRecording | null = null;
  private lastUiUpdateT = 0;

  constructor() {
    this.pose.frames$.pipe(takeUntilDestroyed()).subscribe((frame) => this.onFrame(frame));

    // The header describes one camera and model; changing either invalidates the recording.
    effect(() => {
      const stream = this.camera.stream();
      const model = this.pose.model();
      const active = this.active;
      if (active && (active.stream !== stream || active.model !== model)) {
        this.abort('Nagrywanie przerwane: zmieniono kamerę lub model.');
      }
    });

    inject(DestroyRef).onDestroy(() => {
      this.active = null;
      this.sound.dispose();
    });
  }

  protected setScenario(event: Event): void {
    this.scenario.set((event.target as HTMLInputElement).value.trim());
  }

  protected setSound(event: Event): void {
    this.soundEnabled.set((event.target as HTMLInputElement).checked);
  }

  protected setNumber(target: 'minGapMs' | 'maxGapMs' | 'seed', event: Event): void {
    this[target].set((event.target as HTMLInputElement).valueAsNumber);
  }

  protected setStance(event: Event): void {
    this.stance.set((event.target as HTMLSelectElement).value as Stance);
  }

  protected setMode(event: Event): void {
    this.mode.set((event.target as HTMLSelectElement).value as RecorderMode);
  }

  protected toggleLabel(label: CueLabel, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.labels.set(CUE_LABELS.filter((l) => (l === label ? checked : this.labels().includes(l))));
  }

  protected start(): void {
    const stream = this.camera.stream();
    const config = this.config();
    if (!this.canStart() || !stream) {
      return;
    }

    const settings = stream.getVideoTracks()[0]?.getSettings() ?? {};
    const startedAt = new Date();
    const model = this.pose.model();
    const header: RecordingHeader = {
      format: RECORDING_FORMAT,
      v: RECORDING_VERSION,
      landmarkSchema: LANDMARK_SCHEMA,
      model: `pose_landmarker_${model}`,
      mpVersion: MP_VERSION,
      fps: settings.frameRate ?? CAMERA_CONSTRAINTS.frameRate.ideal,
      w: settings.width ?? CAMERA_CONSTRAINTS.width.ideal,
      h: settings.height ?? CAMERA_CONSTRAINTS.height.ideal,
      displayMirrored: DISPLAY_MIRRORED,
      stance: config.stance,
      created: startedAt.toISOString(),
      scenario: config.scenario,
    };
    const cues =
      config.mode === 'cue'
        ? buildCueSchedule({
            seed: config.seed,
            labels: config.labels,
            minGapMs: config.minGapMs,
            maxGapMs: config.maxGapMs,
          })
        : [];

    this.sound.prepare();
    this.notice.set(null);
    this.finished.set(null);
    this.lastUiUpdateT = 0;
    const session = new RecordingSession({ header, cues });
    this.active = { session, stream, model, startedAt, scenario: config.scenario };
    this.snapshot.set(session.snapshot());
  }

  protected async stop(): Promise<void> {
    const active = this.active;
    if (!active) {
      return;
    }
    this.active = null;
    const summary = active.session.snapshot();
    this.snapshot.set(null);
    const bytes = await active.session.finish();
    this.finished.set({
      bytes,
      fileName: buildRecordingFileName(active.scenario, active.startedAt),
      summary,
    });
  }

  protected async save(): Promise<void> {
    const finished = this.finished();
    if (!finished) {
      return;
    }
    try {
      const result = await saveRecording(
        finished.bytes,
        finished.fileName,
        browserSaveEnvironment(),
      );
      this.notice.set(
        result === 'saved'
          ? 'Zapisano plik.'
          : result === 'downloaded'
            ? 'Pobrano plik (przeglądarka nie obsługuje wyboru miejsca zapisu).'
            : null,
      );
    } catch (error) {
      console.error('[Recorder] Failed to save the recording', error);
      this.notice.set('Nie udało się zapisać pliku.');
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    const active = this.active;
    const label = keyToLabel(event.key);
    if (!active || this.mode() !== 'hotkey' || !label) {
      return;
    }
    event.preventDefault();
    if (!event.repeat) {
      active.session.addMark(label);
      this.snapshot.set(active.session.snapshot());
    }
  }

  protected formatTime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  private onFrame(frame: PoseFrame): void {
    const active = this.active;
    if (!active) {
      return;
    }
    const outcome = active.session.addFrame(frame);
    if (outcome.cue && this.soundEnabled()) {
      this.sound.beep();
    }
    if (outcome.limitReached) {
      void this.stop();
      return;
    }

    const snapshot = active.session.snapshot();
    if (
      outcome.cue ||
      snapshot.activeCue !== this.snapshot()?.activeCue ||
      snapshot.elapsedMs - this.lastUiUpdateT >= UI_UPDATE_INTERVAL_MS
    ) {
      this.lastUiUpdateT = snapshot.elapsedMs;
      this.snapshot.set(snapshot);
    }
  }

  private abort(message: string): void {
    this.active = null;
    this.snapshot.set(null);
    this.notice.set(message);
  }
}
