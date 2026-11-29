const BEEP_FREQUENCY_HZ = 880;
const BEEP_DURATION_S = 0.12;

/** Short Web Audio beep played when a cue is shown. */
export class CueSound {
  private context: AudioContext | null = null;

  /** Call from a user gesture so the browser allows playback later. */
  prepare(): void {
    this.context ??= new AudioContext();
    void this.context.resume();
  }

  beep(): void {
    const context = this.context;
    if (!context) {
      return;
    }
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = BEEP_FREQUENCY_HZ;
    gain.gain.setValueAtTime(0.2, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + BEEP_DURATION_S);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + BEEP_DURATION_S);
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
  }
}
