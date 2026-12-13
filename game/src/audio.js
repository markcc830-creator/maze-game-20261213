// Tiny synthesized sound: no audio files, everything is oscillators and noise
// shaped on the fly. The context is created on the first user gesture.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.08, freq = 800, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  shard: (combo = 0) => tone(880 + Math.min(combo, 12) * 60, 0.16, { type: 'triangle', gain: 0.10 }),
  sigil: () => { tone(523, 0.35, { type: 'triangle', gain: 0.14 }); tone(784, 0.4, { type: 'triangle', gain: 0.12, delay: 0.09 }); tone(1046, 0.55, { type: 'sine', gain: 0.12, delay: 0.18 }); },
  door: () => { noise(0.45, { gain: 0.10, freq: 220 }); tone(98, 0.45, { type: 'sawtooth', gain: 0.05, slide: 40 }); },
  bump: () => tone(140, 0.08, { type: 'square', gain: 0.035, slide: -50 }),
  dash: () => noise(0.18, { gain: 0.06, freq: 1400 }),
  hurt: () => { tone(320, 0.28, { type: 'sawtooth', gain: 0.12, slide: -210 }); noise(0.2, { gain: 0.08, freq: 500 }); },
  vent: () => noise(0.35, { gain: 0.05, freq: 900 }),
  sealed: () => { tone(196, 0.22, { type: 'triangle', gain: 0.12 }); tone(185, 0.3, { type: 'triangle', gain: 0.12, delay: 0.14 }); },
  heart: () => { tone(659, 0.2, { type: 'sine', gain: 0.12 }); tone(988, 0.32, { type: 'sine', gain: 0.10, delay: 0.1 }); },
  clear: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.11 })),
  over: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, { type: 'triangle', gain: 0.12, delay: i * 0.16 })),
  click: () => tone(660, 0.07, { type: 'triangle', gain: 0.07 }),
  step: () => noise(0.05, { gain: 0.018, freq: 420 }),
};
