let audioCtx = null;
let audioUnlocked = false;

const getContext = () => {
  const Ctx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!Ctx) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

/**
 * Unlocks Web Audio on iOS Safari and Android Chrome during the first user gesture.
 */
export const unlockAudio = () => {
  if (audioUnlocked) return;
  try {
    const ctx = getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    audioUnlocked = true;
  } catch {
    // Ignore audio unlock errors in restricted environments.
  }
};

/**
 * Subtle mobile haptic vibration patterns via navigator.vibrate (safe no-op if unsupported).
 */
export const triggerHaptic = (kind = 'move', enabled = true) => {
  if (!enabled) return;
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    switch (kind) {
      case 'move':
        navigator.vibrate(10);
        break;
      case 'capture':
        navigator.vibrate([16, 18, 12]);
        break;
      case 'castle':
        navigator.vibrate([10, 22, 10]);
        break;
      case 'check':
        navigator.vibrate([24, 24, 24]);
        break;
      case 'gameover':
        navigator.vibrate([40, 35, 65]);
        break;
      case 'puzzleCorrect':
        navigator.vibrate([15, 22, 22]);
        break;
      case 'puzzleWrong':
        navigator.vibrate([38, 25, 38]);
        break;
      default:
        break;
    }
  } catch {
    // Ignore vibration errors (blocked before gesture or unsupported browser).
  }
};

const tone = (ctx, freq, startOffset, duration, volume = 0.08, type = 'triangle', endFreq = null) => {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
};

export const playSound = (kind, enabled = true) => {
  if (!enabled) return;
  try {
    const ctx = getContext();
    if (!ctx) return;
    switch (kind) {
      case 'move':
        tone(ctx, 320, 0, 0.055, 0.09, 'triangle', 170);
        tone(ctx, 640, 0.005, 0.03, 0.03, 'sine', 240);
        break;
      case 'capture':
        tone(ctx, 210, 0, 0.075, 0.14, 'sawtooth', 95);
        tone(ctx, 520, 0.01, 0.045, 0.06, 'triangle', 180);
        break;
      case 'castle':
        tone(ctx, 310, 0, 0.05, 0.08, 'triangle', 175);
        tone(ctx, 360, 0.075, 0.06, 0.09, 'triangle', 195);
        break;
      case 'promote':
        tone(ctx, 523, 0, 0.08, 0.08, 'sine');
        tone(ctx, 659, 0.07, 0.09, 0.08, 'sine');
        tone(ctx, 784, 0.14, 0.14, 0.09, 'sine');
        break;
      case 'check':
        tone(ctx, 660, 0, 0.07, 0.09, 'square', 580);
        tone(ctx, 880, 0.07, 0.12, 0.07, 'sine', 760);
        break;
      case 'gameover':
        tone(ctx, 523, 0, 0.13, 0.08, 'triangle');
        tone(ctx, 440, 0.11, 0.14, 0.08, 'triangle');
        tone(ctx, 349, 0.22, 0.25, 0.08, 'triangle');
        break;
      case 'lowtime':
        tone(ctx, 980, 0, 0.035, 0.045, 'square');
        break;
      case 'puzzleCorrect':
        tone(ctx, 587, 0, 0.09, 0.08, 'sine');
        tone(ctx, 880, 0.08, 0.16, 0.09, 'sine');
        break;
      case 'puzzleWrong':
        tone(ctx, 220, 0, 0.11, 0.09, 'sawtooth', 160);
        tone(ctx, 180, 0.09, 0.16, 0.08, 'sawtooth', 130);
        break;
      default:
        break;
    }
  } catch {
    // Audio playback is optional and may be blocked before user interaction.
  }
};
