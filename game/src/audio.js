// Skyforge Bastion — synthesized WebAudio sound. No audio files, no
// network: every blip, cannon and fanfare is an oscillator envelope.

let context = null;
let muted = false;

export function setMuted(value) { muted = Boolean(value); }
export function isMuted() { return muted; }

function audioContext() {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, duration, type = "sine", gain = 0.08, delay = 0, slideTo = null) {
  if (muted) return;
  const ctx = audioContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noiseBurst(duration = 0.18, gain = 0.12, delay = 0) {
  if (muted) return;
  const ctx = audioContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

export const sfx = {
  click() { tone(660, 0.06, "triangle", 0.05); },
  deploy() { tone(220, 0.16, "triangle", 0.1, 0, 440); noiseBurst(0.1, 0.05); },
  cast() { tone(880, 0.22, "sine", 0.08, 0, 1320); tone(1320, 0.18, "sine", 0.05, 0.06); },
  hit() { noiseBurst(0.14, 0.12); tone(140, 0.14, "square", 0.05, 0, 70); },
  hurt() { tone(180, 0.25, "sawtooth", 0.07, 0, 90); noiseBurst(0.2, 0.1); },
  kill() { tone(520, 0.12, "square", 0.06, 0, 1040); noiseBurst(0.22, 0.14, 0.03); },
  heal() { tone(523, 0.16, "sine", 0.07); tone(784, 0.2, "sine", 0.07, 0.1); },
  coin() { tone(988, 0.09, "square", 0.05); tone(1319, 0.16, "square", 0.05, 0.08); },
  draft() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, "triangle", 0.08, i * 0.09)); },
  relic() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.24, "sine", 0.09, i * 0.11)); },
  turn() { tone(440, 0.1, "triangle", 0.06); tone(587, 0.14, "triangle", 0.06, 0.09); },
  boss() { tone(98, 0.7, "sawtooth", 0.11, 0, 65); tone(147, 0.7, "sawtooth", 0.07, 0.1, 98); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.34, "triangle", 0.1, i * 0.14)); },
  loss() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, "sine", 0.09, i * 0.2)); },
};
