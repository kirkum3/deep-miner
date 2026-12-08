import Phaser from 'phaser';

// Sounds are made in code at start (WebAudio buffers), so the project has no audio files.
// sfx() skips a sound if the same one played a moment ago.

type Wave = 'sine' | 'square' | 'tri' | 'noise';

interface Voice {
  wave: Wave;
  from: number; // Hz (for noise: lowpass amount 0..1)
  to?: number;
  dur: number;
  vol?: number;
  at?: number; // start, seconds
  attack?: number;
}

function render(rate: number, voices: Voice[]): Float32Array {
  const total = Math.max(...voices.map((v) => (v.at ?? 0) + v.dur)) + 0.02;
  const out = new Float32Array(Math.ceil(total * rate));
  for (const v of voices) {
    const start = Math.floor((v.at ?? 0) * rate);
    const len = Math.floor(v.dur * rate);
    const vol = v.vol ?? 0.5;
    const att = Math.max(1, Math.floor((v.attack ?? 0.005) * rate));
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.min(1, i / att) * Math.pow(1 - t, 1.6);
      let s: number;
      if (v.wave === 'noise') {
        const k = v.from + ((v.to ?? v.from) - v.from) * t;
        lp += (Math.random() * 2 - 1 - lp) * k;
        s = lp * 1.6;
      } else {
        const f = v.from + ((v.to ?? v.from) - v.from) * t;
        phase += f / rate;
        const p = phase % 1;
        if (v.wave === 'sine') s = Math.sin(p * Math.PI * 2);
        else if (v.wave === 'square') s = p < 0.5 ? 0.6 : -0.6;
        else s = 1 - 4 * Math.abs(p - 0.5);
      }
      const k = start + i;
      if (k < out.length) out[k] += s * env * vol;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i]));
  return out;
}

// loops: no envelope, ends are blended so there is no click
function renderLoop(rate: number, sec: number, fn: (t: number, i: number) => number): Float32Array {
  const n = Math.floor(sec * rate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fn(i / rate, i);
  const fade = Math.floor(rate * 0.25);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] = out[i] * k + out[n - fade + i] * (1 - k);
  }
  return out.subarray(0, n - fade);
}

const SFX: Record<string, Voice[]> = {
  'dig-soft': [{ wave: 'noise', from: 0.15, dur: 0.09, vol: 0.5 }],
  'dig-hard': [{ wave: 'noise', from: 0.5, dur: 0.07, vol: 0.4 }, { wave: 'tri', from: 1400, to: 1100, dur: 0.05, vol: 0.2 }],
  clink: [{ wave: 'tri', from: 2200, to: 2000, dur: 0.12, vol: 0.3 }, { wave: 'tri', from: 3300, dur: 0.08, vol: 0.15 }],
  break: [{ wave: 'noise', from: 0.2, to: 0.05, dur: 0.22, vol: 0.6 }],
  ore: [{ wave: 'square', from: 880, dur: 0.06, vol: 0.2 }, { wave: 'square', from: 1320, dur: 0.08, vol: 0.2, at: 0.06 }],
  coins: [0, 0.05, 0.1, 0.15, 0.2].map((at, i) => ({ wave: 'square' as Wave, from: 1200 + i * 150, dur: 0.07, vol: 0.15, at })),
  buy: [{ wave: 'tri', from: 523, dur: 0.1, vol: 0.35 }, { wave: 'tri', from: 659, dur: 0.1, vol: 0.35, at: 0.08 }, { wave: 'tri', from: 784, dur: 0.18, vol: 0.35, at: 0.16 }],
  nope: [{ wave: 'square', from: 220, to: 160, dur: 0.15, vol: 0.2 }],
  ladder: [{ wave: 'tri', from: 320, to: 260, dur: 0.06, vol: 0.4 }, { wave: 'noise', from: 0.3, dur: 0.04, vol: 0.2 }],
  land: [{ wave: 'noise', from: 0.06, dur: 0.15, vol: 0.6 }, { wave: 'sine', from: 120, to: 60, dur: 0.12, vol: 0.4 }],
  hurt: [{ wave: 'square', from: 500, to: 150, dur: 0.25, vol: 0.3 }, { wave: 'noise', from: 0.3, dur: 0.1, vol: 0.3 }],
  shake: [{ wave: 'noise', from: 0.04, dur: 0.9, vol: 0.5, attack: 0.3 }],
  hiss: [{ wave: 'noise', from: 0.9, dur: 1.2, vol: 0.25, attack: 0.05 }],
  boom: [{ wave: 'noise', from: 0.12, to: 0.02, dur: 0.9, vol: 0.9 }, { wave: 'sine', from: 90, to: 40, dur: 0.6, vol: 0.6 }],
  fuse: [{ wave: 'noise', from: 0.8, dur: 0.05, vol: 0.15 }],
  bat: [{ wave: 'sine', from: 2600, to: 3600, dur: 0.08, vol: 0.15 }, { wave: 'sine', from: 2800, to: 3800, dur: 0.06, vol: 0.12, at: 0.1 }],
  mole: [{ wave: 'square', from: 700, to: 900, dur: 0.07, vol: 0.15 }, { wave: 'square', from: 900, to: 600, dur: 0.07, vol: 0.15, at: 0.08 }],
  kill: [{ wave: 'noise', from: 0.4, dur: 0.1, vol: 0.4 }, { wave: 'square', from: 600, to: 200, dur: 0.15, vol: 0.2 }],
  lowoil: [{ wave: 'sine', from: 880, dur: 0.1, vol: 0.25 }, { wave: 'sine', from: 660, dur: 0.15, vol: 0.25, at: 0.15 }],
  drink: [{ wave: 'sine', from: 300, to: 500, dur: 0.1, vol: 0.3 }, { wave: 'sine', from: 350, to: 600, dur: 0.1, vol: 0.3, at: 0.12 }],
  death: [{ wave: 'tri', from: 440, to: 110, dur: 0.9, vol: 0.4 }],
  surface: [{ wave: 'tri', from: 392, dur: 0.12, vol: 0.3 }, { wave: 'tri', from: 523, dur: 0.2, vol: 0.3, at: 0.1 }],
  layer: [{ wave: 'sine', from: 196, dur: 0.6, vol: 0.3, attack: 0.05 }, { wave: 'sine', from: 294, dur: 0.6, vol: 0.2, at: 0.15 }],
  win: [262, 330, 392, 523, 659, 784].map((f, i) => ({ wave: 'tri' as Wave, from: f, dur: 0.5, vol: 0.25, at: i * 0.12 })),
  click: [{ wave: 'square', from: 1000, dur: 0.03, vol: 0.12 }],
  type: [{ wave: 'square', from: 1600, dur: 0.015, vol: 0.05 }],
};

const AMBIENT = ['wind', 'drip', 'cave', 'magma'] as const;
export type AmbientKey = (typeof AMBIENT)[number];

export function buildSounds(scene: Phaser.Scene): void {
  const sound = scene.sound as Phaser.Sound.WebAudioSoundManager;
  const ctx = sound.context;
  if (!ctx) return; // no WebAudio, game runs silent
  const rate = ctx.sampleRate;
  const add = (key: string, data: Float32Array) => {
    const buf = ctx.createBuffer(1, data.length, rate);
    buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    scene.cache.audio.add(key, buf);
  };
  for (const [key, voices] of Object.entries(SFX)) add(key, render(rate, voices));

  let lp = 0;
  let lp2 = 0;
  add('wind', renderLoop(rate, 6, (t) => {
    lp += (Math.random() * 2 - 1 - lp) * 0.02;
    return lp * (0.5 + 0.3 * Math.sin(t * 1.1) + 0.2 * Math.sin(t * 2.7)) * 1.2;
  }));
  const drips = [0.7, 2.1, 3.3, 4.8];
  add('drip', renderLoop(rate, 6, (t) => {
    lp += (Math.random() * 2 - 1 - lp) * 0.01;
    let s = lp * 0.25;
    for (const d of drips) {
      const k = t - d;
      if (k > 0 && k < 0.15) s += Math.sin(k * (1800 - k * 4000) * Math.PI * 2) * Math.exp(-k * 30) * 0.25;
    }
    return s;
  }));
  add('cave', renderLoop(rate, 6, (t) => {
    lp += (Math.random() * 2 - 1 - lp) * 0.008;
    let s = lp * 0.5 * (0.7 + 0.3 * Math.sin(t * 0.8));
    const k = (t % 2.9) - 1.3;
    if (k > 0 && k < 0.12) s += Math.sin(k * 2400 * Math.PI * 2) * Math.exp(-k * 40) * 0.12;
    return s;
  }));
  add('magma', renderLoop(rate, 6, (t) => {
    lp += (Math.random() * 2 - 1 - lp) * 0.004;
    lp2 += (Math.random() * 2 - 1 - lp2) * 0.05;
    const bubble = Math.max(0, Math.sin(t * 3.1)) ** 8 * lp2 * 0.6;
    return lp * 1.4 * (0.8 + 0.2 * Math.sin(t * 0.5)) + bubble + Math.sin(t * 2 * Math.PI * 41) * 0.05;
  }));
}

const last = new Map<string, number>();

export function sfx(scene: Phaser.Scene, key: string, opts: { volume?: number; detune?: number; gap?: number } = {}): void {
  if (!scene.cache.audio.exists(key)) return;
  const now = scene.time.now;
  const gap = opts.gap ?? 40;
  if (now - (last.get(key) ?? -1e9) < gap) return;
  last.set(key, now);
  scene.sound.play(key, { volume: opts.volume ?? 0.6, detune: opts.detune ?? 0 });
}

// background loops: all four play all the time, only volume changes
const loops = new Map<AmbientKey, Phaser.Sound.BaseSound>();

export function setAmbient(scene: Phaser.Scene, key: AmbientKey | null): void {
  for (const k of AMBIENT) {
    if (!scene.cache.audio.exists(k)) return;
    let s = loops.get(k);
    if (!s) {
      s = scene.sound.add(k, { loop: true, volume: 0 });
      s.play();
      loops.set(k, s);
    }
    scene.tweens.add({ targets: s, volume: k === key ? (k === 'magma' ? 0.5 : 0.35) : 0, duration: 1500 });
  }
}

export function stopAmbient(): void {
  loops.forEach((s) => s.destroy());
  loops.clear();
}

export function toggleMute(scene: Phaser.Scene): boolean {
  scene.sound.mute = !scene.sound.mute;
  try {
    localStorage.setItem('deep-miner-mute', scene.sound.mute ? '1' : '0');
  } catch {
    // ignore
  }
  return scene.sound.mute;
}

export function loadMute(scene: Phaser.Scene): void {
  try {
    scene.sound.mute = localStorage.getItem('deep-miner-mute') === '1';
  } catch {
    // ignore
  }
}
