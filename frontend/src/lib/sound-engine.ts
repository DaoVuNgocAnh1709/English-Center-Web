// Lightweight Web Audio API cartoon sound synthesizer (0 KB audio assets, zero bandwidth cost)

const SOUND_KEY = "hec_sound_enabled";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const stored = window.localStorage.getItem(SOUND_KEY);
    return stored === null ? true : stored === "1";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak = 0.09,
  delaySec = 0,
) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Playful bubbly pop when picking an answer option */
export function playSelectPop() {
  playTone(460, 690, 0.09, "sine", 0.08);
}

/** Soft light click when moving between questions */
export function playStepClick() {
  playTone(540, 420, 0.06, "triangle", 0.055);
}

/** Bright mini bell when flagging a question for review */
export function playFlagDing() {
  playTone(784, 988, 0.11, "sine", 0.075);
}

/** Snappy flip tone for 3D flashcards */
export function playCardFlip() {
  playTone(340, 620, 0.08, "triangle", 0.06);
}

/** Happy victory fanfare when completing an exam with a strong score */
export function playCelebrationFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, idx) => {
    playTone(freq, freq, 0.22, "triangle", 0.085, idx * 0.09);
  });
}

/** Warm encouraging two-tone chime on exam submit */
export function playGentleFinish() {
  playTone(440, 523.25, 0.18, "sine", 0.075, 0);
  playTone(587.33, 659.25, 0.24, "sine", 0.075, 0.14);
}
