#!/usr/bin/env node
// Deterministic renderer for scene pages: frames -> FFmpeg, with parallel workers, stills/contact sheets and checks.
//
// Full render:   node render.mjs --url "http://localhost:8080/episodes/ep001/" --out out/ep001_silent.mp4 [--workers 4]
// Stills+sheet:  node render.mjs --url ... --stills auto --out out/ep001_stills/      (or --stills 0,1.5,4.2)
// Check only:    node render.mjs --url ... --check        (contract, determinism, staging issues, speed estimate)
// Partial:       --from 12 --to 15 --out out/fix.mp4      (re-render a range)
// Options:       --fps 30 --duration 30 --width 1080 --height 1920 --scale 2 (supersample) --crf 18
//                --preset veryfast --gpu auto|on|off --png (lossless frames) --no-sandbox
//
// Page contract (see SKILL.md): window.__meta = { duration, fps, keyTimes? }, window.__renderFrame(t) (may return a
// Promise), window.__ready = true, optional window.__stageCheck(t) -> [{ code, actor, msg }].
//
// Requires: npm i puppeteer ; ffmpeg on PATH.
// Design notes adapted (MIT) from cumalibilgic/cinematic-3d-video: GPU probe with SwiftShader fallback, JPEG capture,
// anti-throttling flags, partial-file rename, contiguous worker blocks joined with concat.

import puppeteer from 'puppeteer';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string' }, out: { type: 'string', default: 'out.mp4' },
    fps: { type: 'string' }, duration: { type: 'string' },
    from: { type: 'string', default: '0' }, to: { type: 'string' },
    width: { type: 'string', default: '1080' }, height: { type: 'string', default: '1920' },
    scale: { type: 'string', default: '1' }, crf: { type: 'string', default: '18' },
    preset: { type: 'string', default: 'veryfast' }, workers: { type: 'string', default: '1' },
    gpu: { type: 'string', default: 'auto' }, png: { type: 'boolean', default: false },
    stills: { type: 'string' }, check: { type: 'boolean', default: false },
    'no-sandbox': { type: 'boolean', default: false },
  },
  strict: true,
});

const die = (msg) => { console.error(msg); process.exit(1); };
if (!args.url) die('Missing --url');
const W = Number(args.width), H = Number(args.height), SCALE = Number(args.scale);
if (W % 2 || H % 2) die('Width and height must be even numbers.');
if (W < 160 || H < 160) die('Viewport too small (Chrome can hang below 160 px).');

const BASE_FLAGS = [
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding', '--hide-scrollbars', '--mute-audio',
];
const GPU_FLAGS = ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'];
const SOFT_FLAGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const needNoSandbox = args['no-sandbox'] || (typeof process.getuid === 'function' && process.getuid() === 0);

const browsers = new Set();
const children = new Set();
let partialFiles = [];
async function cleanup() {
  for (const c of children) if (c.exitCode === null) c.kill('SIGKILL');
  await Promise.allSettled([...browsers].map((b) => b.close()));
  for (const f of partialFiles) if (existsSync(f)) rmSync(f, { force: true });
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { console.error(`\n${sig}: cleaning up`); await cleanup(); process.exit(130); });

async function launch(mode) {
  const flags = [...BASE_FLAGS, ...(mode === 'gpu' ? GPU_FLAGS : SOFT_FLAGS)];
  if (needNoSandbox) flags.push('--no-sandbox', '--disable-setuid-sandbox');
  // Our own SIGINT/SIGTERM handlers clean up partial files, so Puppeteer must not exit first.
  const b = await puppeteer.launch({ headless: true, args: flags, handleSIGINT: false, handleSIGTERM: false });
  browsers.add(b);
  return b;
}

async function webglRenderer(browser) {
  const p = await browser.newPage();
  const name = await p.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  await p.close();
  return name;
}

// Picks hardware WebGL when it works, otherwise SwiftShader. Logs the renderer so slow software paths are obvious.
let chosenMode = null;
async function launchBest() {
  if (chosenMode) return launch(chosenMode);
  if (args.gpu !== 'off') {
    const b = await launch('gpu');
    const name = await webglRenderer(b);
    if (name && !/swiftshader|llvmpipe|software/i.test(name)) { chosenMode = 'gpu'; console.log(`WebGL renderer: ${name}`); return b; }
    await b.close(); browsers.delete(b);
    if (args.gpu === 'on') die(`GPU requested but WebGL renderer is "${name}".`);
  }
  const b = await launch('soft');
  chosenMode = 'soft';
  console.log(`WebGL renderer: ${(await webglRenderer(b)) || 'none'} (software; expect slower renders, use --workers)`);
  return b;
}

async function openEpisode(browser) {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: SCALE });
  page.on('console', (m) => { const t = m.text(); if (!t.startsWith('[frame]')) console.log('[page]', t); });
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  const url = new URL(args.url);
  url.searchParams.set('render', '1');
  await page.goto(url.href, { waitUntil: 'networkidle0', timeout: 120_000 });
  await page.waitForFunction('window.__ready === true', { timeout: 180_000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  const meta = await page.evaluate(() => {
    if (typeof window.__renderFrame !== 'function') throw new Error('window.__renderFrame is missing');
    return window.__meta || {};
  });
  return { page, meta };
}

const withTimeout = (p, ms, what) => {
  let timer;
  const guard = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`${what} timed out after ${ms} ms`)), ms); });
  return Promise.race([p, guard]).finally(() => clearTimeout(timer));
};

async function grab(page, t, { png = args.png } = {}) {
  await withTimeout(page.evaluate(async (time) => {
    await window.__renderFrame(time);
    await new Promise((r) => { const id = setTimeout(r, 500); requestAnimationFrame(() => { clearTimeout(id); r(); }); });
  }, t), 60_000, `frame t=${t}`);
  const opts = png
    ? { type: 'png', optimizeForSpeed: true }
    : { type: 'jpeg', quality: 92, optimizeForSpeed: true };
  return withTimeout(page.screenshot({ ...opts, clip: { x: 0, y: 0, width: W, height: H } }), 60_000, `screenshot t=${t}`);
}

function encoder(out, fps) {
  const vf = [SCALE !== 1 ? `scale=${W}:${H}:flags=lanczos` : null, 'format=yuv420p'].filter(Boolean).join(',');
  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', args.png ? 'png' : 'mjpeg', '-i', '-',
    '-vf', vf, '-c:v', 'libx264', '-preset', args.preset, '-crf', args.crf,
    '-r', String(fps), '-movflags', '+faststart', '-f', 'mp4', out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  children.add(ff);
  const done = new Promise((res, rej) => { ff.on('error', rej); ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited with ${c}`)))); });
  return { ff, done };
}

async function renderBlock({ startFrame, endFrame, fps, out, label, progress }) {
  const browser = await launchBest();
  const { page } = await openEpisode(browser);
  const { ff, done } = encoder(out, fps);
  for (let f = startFrame; f < endFrame; f++) {
    const buf = await grab(page, f / fps);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    progress(label);
  }
  ff.stdin.end();
  await done;
  await browser.close(); browsers.delete(browser);
}

function ffmpegRun(argv) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...argv], { stdio: 'inherit' });
    children.add(p);
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited with ${c}`))));
  });
}

async function fullRender(meta) {
  const fps = Number(args.fps ?? meta.fps ?? 30);
  const duration = Number(args.duration ?? meta.duration);
  if (!duration) die('No duration: set window.__meta.duration or pass --duration');
  const startFrame = Math.round(Number(args.from) * fps);
  const endFrame = Math.round(Number(args.to ?? duration) * fps);
  const total = endFrame - startFrame;
  const workers = Math.max(1, Math.min(Number(args.workers), Math.floor(total / fps) || 1));
  mkdirSync(dirname(args.out) || '.', { recursive: true });
  const partial = args.out.replace(/\.mp4$/i, '') + '.partial.mp4';
  partialFiles.push(partial);

  let doneFrames = 0;
  const t0 = Date.now();
  const progress = () => {
    doneFrames++;
    if (doneFrames % fps === 0 || doneFrames === total) {
      const rate = doneFrames / ((Date.now() - t0) / 1000);
      const eta = (total - doneFrames) / rate;
      process.stdout.write(`\rframe ${doneFrames}/${total}  ${rate.toFixed(1)} fps  ETA ${eta.toFixed(0)} s   `);
    }
  };

  if (workers === 1) {
    await renderBlock({ startFrame, endFrame, fps, out: partial, label: 'w0', progress });
  } else {
    const size = Math.ceil(total / workers);
    const parts = Array.from({ length: workers }, (_, i) => ({
      startFrame: startFrame + i * size, endFrame: Math.min(endFrame, startFrame + (i + 1) * size),
      out: `${partial}.part${i}.mp4`,
    })).filter((p) => p.endFrame > p.startFrame);
    partialFiles.push(...parts.map((p) => p.out));
    console.log(`Rendering ${total} frames with ${parts.length} workers`);
    await Promise.all(parts.map((p, i) => renderBlock({ ...p, fps, label: `w${i}`, progress })));
    const list = `${partial}.txt`;
    partialFiles.push(list);
    // Absolute paths: the concat demuxer resolves relative entries against the list file's folder.
    writeFileSync(list, parts.map((p) => `file '${resolve(p.out).replace(/'/g, "'\\''")}'`).join('\n'));
    await ffmpegRun(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', partial]);
    for (const p of parts) rmSync(p.out, { force: true });
    rmSync(list, { force: true });
  }
  renameSync(partial, args.out);
  partialFiles = [];
  console.log(`\nWrote ${args.out} (${total} frames at ${fps} fps, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

async function stills(meta, page, browser) {
  const fps = Number(args.fps ?? meta.fps ?? 30);
  const duration = Number(args.duration ?? meta.duration ?? 10);
  let times = args.stills === 'auto'
    ? (meta.keyTimes?.length ? meta.keyTimes : Array.from({ length: Math.ceil(duration) }, (_, i) => i + 0.5))
    : args.stills.split(',').map(Number);
  times = times.filter((t) => t >= 0 && t <= duration);
  const dir = args.out.endsWith('.mp4') ? args.out.replace(/\.mp4$/, '_stills') : args.out;
  mkdirSync(dir, { recursive: true });
  const shots = [];
  for (const t of times) {
    const buf = await grab(page, t, { png: false });
    const name = `still_${t.toFixed(2).padStart(6, '0')}.jpg`;
    writeFileSync(join(dir, name), buf);
    shots.push({ t, frame: Math.round(t * fps), data: buf.toString('base64') });
  }
  // Contact sheet built in the browser, so no font setup is needed for labels.
  const sheet = await browser.newPage();
  const cols = 6, cellW = 270, cellH = Math.round(cellW * H / W);
  await sheet.setViewport({ width: cols * (cellW + 8) + 8, height: 400, deviceScaleFactor: 1 });
  await sheet.setContent(`<html><body style="margin:0;background:#111;font:600 15px sans-serif;color:#fff">
    <div style="display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:8px;padding:8px">
    ${shots.map((s) => `<div><img src="data:image/jpeg;base64,${s.data}" style="width:${cellW}px;height:${cellH}px;display:block">
      <div style="padding:3px 0">t=${s.t.toFixed(2)}s  f${s.frame}</div></div>`).join('')}
    </div></body></html>`, { waitUntil: 'load' });
  await sheet.screenshot({ path: join(dir, 'sheet.jpg'), type: 'jpeg', quality: 85, fullPage: true });
  console.log(`Wrote ${shots.length} stills and ${join(dir, 'sheet.jpg')}`);
}

async function check(meta, page) {
  const fps = Number(args.fps ?? meta.fps ?? 30);
  const duration = Number(args.duration ?? meta.duration);
  const problems = [];
  if (!duration) problems.push('window.__meta.duration is missing');
  if (!meta.fps) console.log('note: __meta.fps not set, using 30');
  // Determinism: same t rendered after different seek orders must give identical pixels.
  const mid = Math.round((duration / 2) * fps) / fps;
  const hash = (b) => createHash('sha1').update(b).digest('hex');
  const a = hash(await grab(page, mid, { png: true }));
  await grab(page, duration - 1 / fps, { png: true });
  await grab(page, 0, { png: true });
  const b = hash(await grab(page, mid, { png: true }));
  if (a !== b) problems.push(`NOT DETERMINISTIC: frame at t=${mid}s differs after seeking elsewhere (look for Date.now, Math.random, mixer.update, CSS animations, or state carried between frames)`);
  else console.log('determinism: ok');
  // Speed estimate.
  const t0 = Date.now();
  for (let i = 0; i < 10; i++) await grab(page, (i / 10) * duration);
  const per = (Date.now() - t0) / 10;
  console.log(`speed: ${per.toFixed(0)} ms/frame -> about ${((per * duration * fps) / 1000 / 60).toFixed(1)} min for one worker`);
  // Staging checks every 3rd frame.
  const hasStage = await page.evaluate(() => typeof window.__stageCheck === 'function');
  if (hasStage) {
    const counts = {};
    const examples = {};
    for (let f = 0; f < duration * fps; f += 3) {
      const t = f / fps;
      const issues = await page.evaluate(async (time) => { await window.__renderFrame(time); return window.__stageCheck(time); }, t);
      for (const it of issues) {
        const key = `${it.code} ${it.actor || ''}`.trim();
        counts[key] = (counts[key] || 0) + 1;
        (examples[key] ||= []).length < 4 && examples[key].push(`${t.toFixed(2)}s${it.msg ? ` (${it.msg})` : ''}`);
      }
    }
    const keys = Object.keys(counts);
    if (!keys.length) console.log('staging: ok');
    for (const k of keys) problems.push(`STAGING ${k}: ${counts[k]} sampled frames, e.g. ${examples[k].join(', ')}`);
  } else console.log('staging: no window.__stageCheck on this page (skipped)');
  if (problems.length) { console.log('\nPROBLEMS:'); for (const p of problems) console.log(' - ' + p); process.exitCode = 1; }
  else console.log('\ncheck passed');
}

try {
  if (args.check || args.stills) {
    const browser = await launchBest();
    const { page, meta } = await openEpisode(browser);
    if (args.check) await check(meta, page);
    if (args.stills) await stills(meta, page, browser);
  } else {
    const probe = await launchBest();
    const { meta } = await openEpisode(probe);
    await probe.close(); browsers.delete(probe);
    await fullRender(meta);
  }
} catch (err) {
  console.error('\nRender failed:', err.message);
  process.exitCode = 1;
} finally {
  await cleanup();
}
