#!/usr/bin/env node
// Mixes the final film: video/out/silent.mp4 + music + sound effects, plus the
// voiceover if video/vo.mp3 (or vo.wav) exists. The music ducks under the voice.
//   node video/mix.mjs  ->  video/out/slotwise-walkthrough.mp4
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => join(ROOT, 'video/out', f);
const vo = ['vo.mp3', 'vo.wav'].map((f) => join(ROOT, 'video', f)).find(existsSync);
const T = JSON.parse(readFileSync(join(ROOT, 'video/timing.json'), 'utf8'));

const inputs = ['-i', out('silent.mp4'), '-i', out('music.wav'), '-i', out('sfx.wav')];
let filter;
if (vo) {
  const delayMs = Math.max(0, Math.round((T.voOffset ?? 0) * 1000));
  inputs.push('-i', vo);
  filter = [
    `[3:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=delays=${delayMs}:all=1,apad,asplit=2[vo][sc]`,
    `[1:a][sc]sidechaincompress=threshold=0.02:ratio=10:attack=25:release=450[duck]`,
    `[duck]volume=0.75[m]`,
    `[2:a]volume=0.8[fx]`,
    `[m][fx][vo]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.93[a]`,
  ].join(';');
} else {
  filter = `[1:a]volume=0.95[m];[m][2:a]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.93[a]`;
}
const file = out('slotwise-walkthrough.mp4');
const r = spawnSync(
  'ffmpeg',
  ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', file],
  { stdio: 'inherit' },
);
if (r.status !== 0) process.exit(r.status ?? 1);
console.log(`${file}${vo ? ` (with voiceover ${vo.split('/').pop()})` : ' (music and sound effects, no voiceover)'}`);
