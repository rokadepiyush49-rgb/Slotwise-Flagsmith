#!/usr/bin/env node
// Re-times the film to a voiceover. Finds where each narration line starts in
// video/vo.mp3 (or vo.wav) from the pauses between lines, and rewrites
// video/timing.json so every scene cuts on its line.
//   node video/retime.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vo = ['vo.mp3', 'vo.wav'].map((f) => join(ROOT, 'video', f)).find(existsSync);
if (!vo) throw new Error('Put the voiceover at video/vo.mp3 (or vo.wav) first. Script: video/voiceover.md');

// The narration, one entry per scene line (must match video/voiceover.md).
const LINES = {
  a: 'At 7 PM, delivery riders are swamped.',
  b: 'At 3 PM, they sit idle.',
  c: 'Can price alone move the rush?',
  d: 'Meet Slotwise — a delivery-slot pricing experiment.',
  e: 'One Flagsmith flag splits shoppers: a flat ₹30 on every slot,',
  f: 'or ₹15 when riders are free and ₹40 at peak.',
  g: 'Every pick and every order is tracked as an event.',
  h: 'We ran 820 simulated shoppers through it.',
  i: 'Off-peak orders jumped 83%.',
  j: "But the guardrail — orders placed — hasn't cleared yet.",
  k: 'So the call is: keep testing.',
  l: 'Slotwise. Flatten the 7 PM rush.',
};

const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', vo], { encoding: 'utf8' });
const voDur = Number(probe.stdout.trim());
const det = spawnSync('ffmpeg', ['-i', vo, '-af', 'silencedetect=noise=-36dB:d=0.18', '-f', 'null', '-'], { encoding: 'utf8' });
const ends = [...det.stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
const starts = [...det.stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
// Speech onsets: the end of every silence, plus 0 if the file opens with speech.
const onsets = [...(starts[0] > 0.05 || starts.length === 0 ? [0] : []), ...ends].filter((t) => t < voDur - 0.3);

// Expected start of each line from its share of the characters, then snap each
// line, in order, to the nearest onset after the previous line's.
const keys = Object.keys(LINES);
const total = keys.reduce((s, k) => s + LINES[k].length, 0);
const speechStart = onsets[0] ?? 0;
const speechLen = (starts.at(-1) ?? voDur) - speechStart;
let cum = 0;
let prev = -1;
const found = {};
keys.forEach((k, idx) => {
  const expected = speechStart + (cum / total) * speechLen;
  cum += LINES[k].length;
  const remaining = keys.length - idx - 1;
  const pool = onsets.filter((t, i) => t > prev && onsets.length - 1 - i >= remaining);
  const pick = pool.reduce((best, t) => (Math.abs(t - expected) < Math.abs(best - expected) ? t : best), pool[0] ?? expected);
  found[k] = pick;
  prev = pick;
});

const LEAD_IN = 0.35; // first word lands 0.35 s into the film
const voOffset = LEAD_IN - found.a;
const timing = Object.fromEntries(keys.map((k) => [k, +(found[k] + voOffset).toFixed(3)]));
timing.end = +(voDur + voOffset + 1.4).toFixed(3);
timing.voOffset = +voOffset.toFixed(3);
writeFileSync(join(ROOT, 'video/timing.json'), JSON.stringify(timing, null, 1) + '\n');
for (const k of keys) console.log(`${k}  ${timing[k].toFixed(2)}s  ${LINES[k]}`);
console.log(`end ${timing.end}s · voice offset ${timing.voOffset}s · ${onsets.length} onsets detected`);
console.log('Check the mapping above; edit video/timing.json by hand if a line landed on the wrong pause.');
