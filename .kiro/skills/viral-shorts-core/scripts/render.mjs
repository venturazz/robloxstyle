#!/usr/bin/env node
// Deterministic frame renderer: drives a scene page frame by frame and pipes PNG frames to FFmpeg.
//
// Usage:
//   node render.mjs --url "http://localhost:8080/episodes/ep001/" --out out/ep001_silent.mp4
//   Optional: --fps 30 --duration 30 --width 1080 --height 1920 --from 0 --gpu --no-sandbox
//
// The page must implement the contract in viral-shorts-core/SKILL.md:
//   window.__meta = { duration, fps }, window.__renderFrame(t), window.__ready = true
//
// Requires: npm i puppeteer ; ffmpeg on PATH.

import puppeteer from 'puppeteer';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string' },
    out: { type: 'string', default: 'out.mp4' },
    fps: { type: 'string' },
    duration: { type: 'string' },
    from: { type: 'string', default: '0' },
    width: { type: 'string', default: '1080' },
    height: { type: 'string', default: '1920' },
    crf: { type: 'string', default: '18' },
    gpu: { type: 'boolean', default: false },
    'no-sandbox': { type: 'boolean', default: false },
  },
});

if (!args.url) {
  console.error('Missing --url');
  process.exit(1);
}

const width = Number(args.width);
const height = Number(args.height);

// Without a GPU, SwiftShader gives software WebGL. It is slower but identical across machines.
const chromeArgs = args.gpu
  ? ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
if (args['no-sandbox']) chromeArgs.push('--no-sandbox', '--disable-setuid-sandbox');

const browser = await puppeteer.launch({ headless: true, args: chromeArgs });
let ff;
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.error('[page error]', e.message));

  const url = new URL(args.url);
  url.searchParams.set('render', '1');
  await page.goto(url.href, { waitUntil: 'networkidle0', timeout: 120_000 });
  await page.waitForFunction('window.__ready === true', { timeout: 180_000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);

  const meta = await page.evaluate(() => window.__meta || {});
  const fps = Number(args.fps ?? meta.fps ?? 30);
  const duration = Number(args.duration ?? meta.duration);
  if (!duration) throw new Error('No duration: set window.__meta.duration or pass --duration');
  const start = Number(args.from);
  const total = Math.round((duration - start) * fps);

  mkdirSync(dirname(args.out) || '.', { recursive: true });
  ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', args.crf,
    '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart',
    args.out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });

  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    const t = start + i / fps;
    await page.evaluate((time) => window.__renderFrame(time), t);
    const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width, height } });
    if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % fps === 0) {
      const rate = (i + 1) / ((Date.now() - t0) / 1000);
      process.stdout.write(`\rframe ${i + 1}/${total}  (${rate.toFixed(1)} fps)   `);
    }
  }
  ff.stdin.end();
  await ffDone;
  console.log(`\nWrote ${args.out} (${total} frames at ${fps} fps)`);
} catch (err) {
  if (ff && ff.exitCode === null) ff.kill('SIGKILL');
  console.error('\nRender failed:', err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
