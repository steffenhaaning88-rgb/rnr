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

// ================= Musik =================
// Lille generativ musik: et roligt tema om dagen, et mørkere om natten, en drone i kælderen
// og en hurtig, urolig rytme under angreb. Alt laves med oscillatorer – ingen lydfiler.

export type MusicMode = 'day' | 'night' | 'cellar' | 'raid' | 'off';

let mode: MusicMode = 'off';
let timer: number | null = null;
let step = 0;
let musicGain: GainNode | null = null;

const SCALES: Record<Exclude<MusicMode, 'off'>, number[]> = {
  day: [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3], // C-dur pentatonisk + lidt
  night: [220.0, 246.9, 261.6, 329.6, 349.2, 440.0], // a-mol
  cellar: [110.0, 130.8, 146.8, 164.8, 196.0],
  raid: [220.0, 233.1, 261.6, 277.2, 329.6, 349.2],
};
const TEMPO: Record<Exclude<MusicMode, 'off'>, number> = { day: 420, night: 650, cellar: 900, raid: 180 };

function note(freq: number, dur: number, type: OscillatorType, vol: number): void {
  const a = ac();
  if (!a || !musicGain) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicGain);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function tick(): void {
  if (mode === 'off' || muted) return;
  const scale = SCALES[mode];
  const pick = (k: number) => scale[((k % scale.length) + scale.length) % scale.length];
  step++;
  // En simpel, gentagende melodi med lidt tilfældighed.
  const phrase = [0, 2, 4, 3, 2, 4, 5, 3];
  const m = phrase[step % phrase.length] + (Math.random() < 0.2 ? 1 : 0);
  if (mode === 'day') {
    if (Math.random() < 0.85) note(pick(m), 0.5, 'triangle', 0.025);
    if (step % 4 === 0) note(pick(0) / 2, 1.4, 'sine', 0.03);
  } else if (mode === 'night') {
    if (Math.random() < 0.55) note(pick(m) , 1.1, 'sine', 0.02);
    if (step % 4 === 0) note(pick(0) / 2, 2.4, 'sine', 0.025);
  } else if (mode === 'cellar') {
    if (step % 2 === 0) note(pick(0) / 2, 2.0, 'sine', 0.03);
    if (Math.random() < 0.3) note(pick(m) * 2, 0.25, 'sine', 0.012); // dryp
  } else if (mode === 'raid') {
    note(pick(m), 0.16, 'square', 0.018);
    if (step % 2 === 0) note(pick(0) / 2, 0.3, 'sawtooth', 0.02);
    if (step % 4 === 0) noise(0.08, 0.05, 300);
  }
}

/** Skift musik (gør intet, hvis det allerede spiller). */
export function setMusic(next: MusicMode): void {
  if (next === mode) return;
  mode = next;
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  if (next === 'off') return;
  const a = ac();
  if (!a) return;
  if (!musicGain) {
    musicGain = a.createGain();
    musicGain.gain.value = 0.9;
    musicGain.connect(a.destination);
  }
  timer = window.setInterval(tick, TEMPO[next]);
}
