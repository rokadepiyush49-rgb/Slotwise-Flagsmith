#!/usr/bin/env node
// Renders video/walkthrough.html frame by frame with headless Chrome and pipes
// the frames to ffmpeg. Every frame is a GSAP seek, so the output is exact.
//
//   node video/render.mjs                    -> video/out/silent.mp4 (+ video/cues.json)
//   node video/render.mjs --stills 1,5.5,12  -> video/out/stills/*.jpg
import http from 'node:http';
import { createReadStream, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'video/out');
const FPS = 30;
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2);
const stillsArg = args.includes('--stills') ? args[args.indexOf('--stills') + 1] : null;
mkdirSync(OUT, { recursive: true });

// Tiny static server rooted at the repo, so the page can import ../shared/model.js.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || statSync(p).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(p)] ?? 'application/octet-stream' });
  createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/video/walkthrough.html`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__ready === true', { timeout: 30000 });
  const { duration, cues } = await page.evaluate(() => ({ duration: window.__duration, cues: window.__cues }));
  writeFileSync(join(ROOT, 'video/cues.json'), JSON.stringify({ duration, cues }, null, 1) + '\n');

  const cdp = await page.createCDPSession();
  const shot = async (t) => {
    await page.evaluate((x) => window.__seek(x), t);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
    return Buffer.from(data, 'base64');
  };

  if (stillsArg) {
    mkdirSync(join(OUT, 'stills'), { recursive: true });
    for (const t of stillsArg.split(',').map(Number)) {
      const file = join(OUT, 'stills', `t${t.toFixed(2).padStart(5, '0')}.jpg`);
      writeFileSync(file, await shot(t));
      console.log(file);
    }
  } else {
    const frames = Math.round(duration * FPS);
    const file = join(OUT, 'silent.mp4');
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((r, j) => ff.on('close', (code) => (code === 0 ? r() : j(new Error(`ffmpeg exited ${code}`)))));
    const t0 = Date.now();
    for (let i = 0; i < frames; i++) {
      const buf = await shot(i / FPS);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 150 === 0) console.log(`frame ${i}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
    ff.stdin.end();
    await done;
    console.log(`${file} · ${frames} frames · ${duration}s`);
  }
} finally {
  await browser.close();
  server.close();
}
