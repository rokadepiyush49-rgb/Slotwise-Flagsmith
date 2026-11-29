#!/usr/bin/env node
// Synthesises the film's sound from scratch (no samples, nothing licensed):
//   video/out/music.wav  warm electronic pad + pulse, ducked under the voice later
//   video/out/sfx.wav    clicks, pops, ticks, sweep and resolve, placed on the
//                        cue times walkthrough.js exported to video/cues.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { duration, cues } = JSON.parse(readFileSync(join(ROOT, 'video/cues.json'), 'utf8'));
const SR = 48000;
const N = Math.ceil(duration * SR);
const TAU = Math.PI * 2;
mkdirSync(join(ROOT, 'video/out'), { recursive: true });

// Deterministic noise
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// ---------------- music ----------------
const L = new Float32Array(N);
const R = new Float32Array(N);
const BEAT = 0.6; // 100 BPM
const BAR = BEAT * 4;
// Fmaj9 · Am7 · Dm9 · Cmaj9, two bars each
const CHORDS = [
  [41, 57, 60, 64, 67],
  [45, 57, 60, 64, 67],
  [38, 53, 57, 60, 64],
  [36, 52, 55, 59, 62],
];
const chordAt = (t) => CHORDS[Math.floor(t / (BAR * 2)) % CHORDS.length];

// Pad: detuned soft-saw voices per chord, crossfaded at chord changes.
const HARM = [1, 2, 3, 4, 5, 6].map((n) => ({ n, a: (1 / n) * Math.exp(-n * 0.45) }));
for (let ci = 0; ci * BAR * 2 < duration + BAR * 2; ci++) {
  const t0 = ci * BAR * 2 - 0.6;
  const t1 = t0 + BAR * 2 + 1.2;
  const chord = CHORDS[ci % CHORDS.length].slice(1);
  for (const note of chord) {
    for (const det of [-0.07, 0, 0.07]) {
      const f = hz(note + det);
      const pan = 0.5 + det * 4;
      const ph0 = Math.abs(rnd()) * TAU;
      for (let i = Math.max(0, Math.floor(t0 * SR)); i < Math.min(N, t1 * SR); i++) {
        const t = i / SR;
        const env = Math.min(1, (t - t0) / 0.8, (t1 - t) / 0.8);
        let v = 0;
        for (const { n, a } of HARM) v += a * Math.sin(TAU * f * n * t + ph0 * n);
        v *= env * 0.022;
        L[i] += v * (1 - pan);
        R[i] += v * pan;
      }
    }
  }
}
// Gentle low-pass on the pad, opening up over the film
for (const ch of [L, R]) {
  let y = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const fc = 900 + 1400 * Math.min(1, t / duration) + 500 * Math.sin((TAU * t) / 9.6);
    const a = 1 - Math.exp((-TAU * fc) / SR);
    y += a * (ch[i] - y);
    ch[i] = y;
  }
}
// Sub pulse on the root (8ths, side-chained feel) and soft off-beat hats, from 5 s
for (let i = Math.floor(5 * SR); i < N; i++) {
  const t = i / SR;
  const root = hz(chordAt(t)[0] - 12 + 12);
  const eighth = (t % (BEAT / 2)) / (BEAT / 2);
  const duck = 0.35 + 0.65 * Math.min(1, eighth * 3);
  const sub = Math.sin(TAU * root * t) * 0.09 * duck * Math.min(1, (t - 5) / 1.5);
  L[i] += sub;
  R[i] += sub;
}
let hp = 0;
for (let k = 0; (k + 0.5) * BEAT < duration; k++) {
  const ts = (k + 0.5) * BEAT;
  if (ts < 6) continue;
  for (let j = 0; j < 0.05 * SR; j++) {
    const i = Math.floor(ts * SR) + j;
    if (i >= N) break;
    const n = rnd();
    const h = n - hp;
    hp = n;
    const v = h * Math.exp(-j / (0.008 * SR)) * 0.035;
    L[i] += v * 0.7;
    R[i] += v;
  }
}
// Fades
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const g = Math.min(1, t / 0.6, (duration - t) / 1.4);
  L[i] *= Math.max(0, g);
  R[i] *= Math.max(0, g);
}

// ---------------- sfx ----------------
const SL = new Float32Array(N);
const SRt = new Float32Array(N);
function add(t, len, fn, pan = 0.5, gain = 1) {
  const s = Math.floor(t * SR);
  for (let j = 0; j < len * SR; j++) {
    const i = s + j;
    if (i < 0 || i >= N) continue;
    const v = fn(j / SR) * gain;
    SL[i] += v * (1 - pan) * 2 * 0.5;
    SRt[i] += v * pan * 2 * 0.5;
  }
}
const sfx = {
  click: (c) =>
    add(c.t, 0.06, (x) => (Math.sin(TAU * 2100 * x) * 0.5 + rnd() * 0.5) * Math.exp(-x / 0.008) * 0.5, 0.55),
  key: (c) => add(c.t, 0.04, (x) => (Math.sin(TAU * 2600 * x) * 0.4 + rnd() * 0.3) * Math.exp(-x / 0.006) * 0.3, 0.5),
  pop: (c) =>
    add(c.t, 0.09, (x) => Math.sin(TAU * (520 + 5200 * x) * x) * Math.exp(-x / 0.03) * (c.soft ? 0.12 : 0.28), 0.5),
  tick: (c) => add(c.t, 0.06, (x) => Math.sin(TAU * (900 + c.step * 140) * x) * Math.exp(-x / 0.02) * 0.22, 0.5),
  warn: (c) => {
    add(c.t, 0.14, (x) => Math.sin(TAU * hz(64) * x) * Math.exp(-x / 0.06) * 0.22);
    add(c.t + 0.13, 0.2, (x) => Math.sin(TAU * hz(60) * x) * Math.exp(-x / 0.08) * 0.22);
  },
  cut: (c) => {
    let y = 0;
    add(c.t - 0.12, 0.3, (x) => {
      const fc = 3000 * Math.exp(-x * 6);
      y += (1 - Math.exp((-TAU * fc) / SR)) * (rnd() - y);
      return y * Math.sin((Math.PI * x) / 0.3) * 0.18;
    });
  },
  sweep: (c) => {
    let y = 0;
    add(c.t - 0.2, 1.1, (x) => {
      const fc = 400 + 6000 * (x / 1.1) ** 2;
      y += (1 - Math.exp((-TAU * fc) / SR)) * (rnd() - y);
      return y * Math.sin((Math.PI * x) / 1.1) * 0.22;
    });
    for (const m of [76, 79, 83, 88]) add(c.t + 0.15, 1.6, (x) => Math.sin(TAU * hz(m) * x) * Math.exp(-x / 0.5) * 0.05);
  },
  resolve: (c) => {
    for (const [m, g] of [[53, 0.1], [60, 0.08], [65, 0.08], [69, 0.06], [72, 0.05], [79, 0.03]]) {
      add(c.t, 2.6, (x) => (Math.sin(TAU * hz(m) * x) + 0.3 * Math.sin(TAU * hz(m) * 2.01 * x)) * Math.exp(-x / 0.9) * g * Math.min(1, x / 0.01));
    }
  },
};
for (const c of cues) sfx[c.type]?.(c);

// ---------------- write ----------------
function writeWav(file, l, r, peakDb) {
  let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
  const gain = peak ? 10 ** (peakDb / 20) / peak : 1;
  const buf = Buffer.alloc(44 + N * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + N * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    buf.writeInt16LE(Math.round(Math.tanh(l[i] * gain) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.tanh(r[i] * gain) * 32767), 46 + i * 4);
  }
  writeFileSync(join(ROOT, 'video/out', file), buf);
}
writeWav('music.wav', L, R, -4);
writeWav('sfx.wav', SL, SRt, -3);
console.log(`music.wav + sfx.wav · ${duration}s · ${cues.length} cues`);
