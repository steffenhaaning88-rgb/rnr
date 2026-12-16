/**
 * Små lydeffekter lavet med Web Audio – ingen lydfiler.
 * Kan senere erstattes af rigtige lyde med samme navne.
 */
type Sfx = 'click' | 'coin' | 'dig' | 'plant' | 'alarm' | 'talk' | 'sleep' | 'fail' | 'thump' | 'spore' | 'door';

let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem('rnr-muted') === '1';
} catch {
  /* ingen adgang til localStorage */
}

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.06, slide = 0, delay = 0): void {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.08, cutoff = 800, delay = 0): void {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export function sfx(name: Sfx): void {
  switch (name) {
    case 'click':
      return tone(880, 0.05, 'square', 0.03);
    case 'coin':
      tone(988, 0.08, 'square', 0.05);
      return tone(1319, 0.18, 'square', 0.05, 0, 0.07);
    case 'dig':
      return noise(0.12, 0.12, 500);
    case 'thump':
      return noise(0.2, 0.15, 250);
    case 'plant':
      return tone(330, 0.12, 'triangle', 0.08, 220);
    case 'talk':
      tone(520, 0.05, 'square', 0.03);
      return tone(660, 0.05, 'square', 0.03, 0, 0.06);
    case 'sleep':
      return tone(440, 0.6, 'sine', 0.06, -300);
    case 'fail':
      return tone(180, 0.15, 'square', 0.05, -60);
    case 'spore':
      return noise(0.5, 0.08, 1500);
    case 'door':
      return tone(150, 0.12, 'triangle', 0.08, -50);
    case 'alarm':
      for (let k = 0; k < 3; k++) {
        tone(660, 0.14, 'sawtooth', 0.05, 0, k * 0.3);
        tone(440, 0.14, 'sawtooth', 0.05, 0, k * 0.3 + 0.15);
      }
      return;
  }
}

export function toggleMute(): boolean {
  muted = !muted;
  try {
    localStorage.setItem('rnr-muted', muted ? '1' : '0');
  } catch {
    /* ignorer */
  }
  return muted;
}

export function isMuted(): boolean {
  return muted;
}
