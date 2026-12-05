// Synthesizes a repeating iPhone Radar-style alarm via Web Audio API.
// Zero external audio assets required; works 100% offline in the PWA.

let sharedAudioCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let alarmIntervalId: number | null = null;
let isLoopActive = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function getFreshMasterGain(ctx: AudioContext): GainNode {
  if (masterGainNode) {
    try {
      masterGainNode.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(1, ctx.currentTime);
  gain.connect(ctx.destination);
  masterGainNode = gain;
  return gain;
}

/**
 * Unlocks/resumes the shared AudioContext during a user interaction gesture
 * so iOS Safari and mobile browsers permit playback when the countdown finishes.
 */
export function unlockRadarAudio(): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Web Audio API blocked or unsupported
  }
}

function scheduleRadarPulse(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  duration: number
): void {
  // Bright dual-harmonic Radar tone (B6 + F#7 + subtle octave warmth)
  const voices: Array<{ freq: number; type: OscillatorType; peak: number }> = [
    { freq: 1975.53, type: 'triangle', peak: 0.24 },
    { freq: 2959.96, type: 'sine', peak: 0.14 },
    { freq: 987.77, type: 'sine', peak: 0.08 },
  ];

  for (const voice of voices) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = voice.type;
    osc.frequency.setValueAtTime(voice.freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(voice.peak, startTime + 0.007);
    env.gain.setValueAtTime(voice.peak * 0.85, startTime + Math.max(0.015, duration - 0.018));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

function playRadarCycle(): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const destination = masterGainNode || getFreshMasterGain(ctx);
    const t0 = ctx.currentTime + 0.02;

    // 4 rapid pulses matching the repeating Apple Radar cadence
    const offsets = [0, 0.14, 0.28, 0.42];
    for (const offset of offsets) {
      scheduleRadarPulse(ctx, destination, t0 + offset, 0.095);
    }
  } catch {
    // Web Audio API unavailable or blocked
  }
}

/**
 * Starts the looping Radar alarm cadence. Idempotent: calling while already active is a no-op.
 */
export function startRadarAlarmLoop(): void {
  if (typeof window === 'undefined' || isLoopActive) return;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  isLoopActive = true;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }
  getFreshMasterGain(ctx);
  playRadarCycle();

  alarmIntervalId = window.setInterval(() => {
    if (!isLoopActive) return;
    playRadarCycle();
  }, 1150);
}

/**
 * Immediately silences any active Radar alarm pulses and cancels the loop timer.
 */
export function stopRadarAlarmLoop(): void {
  isLoopActive = false;

  if (typeof window !== 'undefined' && alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }

  if (masterGainNode && sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    try {
      const now = sharedAudioCtx.currentTime;
      masterGainNode.gain.cancelScheduledValues(now);
      masterGainNode.gain.setValueAtTime(masterGainNode.gain.value, now);
      masterGainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      const oldNode = masterGainNode;
      masterGainNode = null;
      window.setTimeout(() => {
        try {
          oldNode.disconnect();
        } catch {
          // Ignore disconnect error
        }
      }, 40);
    } catch {
      masterGainNode = null;
    }
  }
}
