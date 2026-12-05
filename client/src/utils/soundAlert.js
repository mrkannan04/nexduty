/**
 * Web Audio API Sound Alert Synthesizer
 * Generates Rapido / Zomato style incoming order ringtone & status chimes
 * without relying on external audio files.
 */

let audioCtx = null;
let ringInterval = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    return true;
  } catch {
    return false;
  }
}

function playTone(freq, startOffset, duration, volume = 0.25, type = "sine") {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Play one cycle of the urgent Rapido/Zomato incoming order ringtone
 */
export function playOrderRingOnce() {
  try {
    // Crisp dual-tone ring pattern (Da-ding! Da-ding!)
    playTone(784, 0.0, 0.14, 0.28, "triangle");   // G5
    playTone(1046.5, 0.14, 0.22, 0.32, "triangle"); // C6
    playTone(784, 0.42, 0.14, 0.28, "triangle");   // G5
    playTone(1046.5, 0.56, 0.28, 0.32, "triangle"); // C6
  } catch {}
}

/**
 * Start looping ringtone until stopped
 */
export function startRingingLoop() {
  stopRingingLoop();
  playOrderRingOnce();
  ringInterval = setInterval(() => {
    playOrderRingOnce();
  }, 1500);
}

/**
 * Stop looping ringtone
 */
export function stopRingingLoop() {
  if (ringInterval) {
    clearInterval(ringInterval);
    ringInterval = null;
  }
}

/**
 * Celebratory chime when worker accepts or order updates
 */
export function playAcceptChime() {
  try {
    playTone(523.25, 0.0, 0.12, 0.22, "sine");  // C5
    playTone(659.25, 0.11, 0.12, 0.24, "sine"); // E5
    playTone(783.99, 0.22, 0.25, 0.26, "sine"); // G5
  } catch {}
}

/**
 * Completion / Wallet credit chime
 */
export function playSuccessChime() {
  try {
    playTone(587.33, 0.0, 0.12, 0.22, "triangle");
    playTone(880.0, 0.12, 0.3, 0.25, "triangle");
  } catch {}
}
