// shot-kit.js: deterministic helpers for time-driven short-video scenes.
// Everything here is a pure function of time t (seconds), so render.mjs output is repeatable.
import * as THREE from 'three';

// ---------- Seeded randomness ----------
export function rng(seed = 1) {
  let a = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (min, max) => min + (max - min) * next();
  next.int = (min, max) => Math.floor(next.range(min, max + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  return next;
}

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- Math and easing ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const smoothstep = (a, b, x) => { const k = invLerp(a, b, x); return k * k * (3 - 2 * k); };

export const ease = {
  linear: (k) => k,
  inQuad: (k) => k * k,
  outQuad: (k) => 1 - (1 - k) * (1 - k),
  inOutCubic: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  outCubic: (k) => 1 - Math.pow(1 - k, 3),
  outBack: (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  outElastic: (k) => (k === 0 || k === 1 ? k : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  outBounce: (k) => {
    const n1 = 7.5625, d1 = 2.75;
    if (k < 1 / d1) return n1 * k * k;
    if (k < 2 / d1) return n1 * (k -= 1.5 / d1) * k + 0.75;
    if (k < 2.5 / d1) return n1 * (k -= 2.25 / d1) * k + 0.9375;
    return n1 * (k -= 2.625 / d1) * k + 0.984375;
  },
};

// ---------- Keyframe tracks ----------
// track([[0, 0], [1.5, 10, 'outBack'], [3, [1, 2, 3]]]) -> f(t)
// Values may be numbers or arrays of numbers. The ease on a key applies to the segment ending at that key.
export function track(keys) {
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  return (t) => {
    if (t <= ks[0][0]) return ks[0][1];
    const last = ks[ks.length - 1];
    if (t >= last[0]) return last[1];
    let i = 1;
    while (ks[i][0] < t) i++;
    const [t0, v0] = ks[i - 1];
    const [t1, v1, e = 'inOutCubic'] = ks[i];
    const k = ease[e]((t - t0) / (t1 - t0));
    return Array.isArray(v0) ? v0.map((v, j) => lerp(v, v1[j], k)) : lerp(v0, v1, k);
  };
}

// Step track for discrete values (expressions, clip names, visibility).
export function stepTrack(keys) {
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  return (t) => { let v = ks[0][1]; for (const [kt, kv] of ks) if (t >= kt) v = kv; return v; };
}

// ---------- Beats ----------
// beats: [{ t: 0, ... }, { t: 2.1, ... }] sorted by t. Returns the active beat and local time.
export function activeBeat(beats, t, duration) {
  let index = 0;
  for (let i = 0; i < beats.length; i++) if (t >= beats[i].t) index = i;
  const beat = beats[index];
  const end = beats[index + 1]?.t ?? duration ?? beat.t + 3;
  const local = t - beat.t;
  return { beat, index, local, length: end - beat.t, progress: clamp(local / (end - beat.t)) };
}

// Pulse 0 -> 1 -> 0 starting at t0, for pops and impacts.
export function pulse(t, t0, dur = 0.15) {
  if (t < t0 || t > t0 + dur) return 0;
  return Math.sin(((t - t0) / dur) * Math.PI);
}

// Time remap for slow motion: ranges [{ start, end, rate }], times in output seconds.
export function remapTime(t, ranges = []) {
  let scene = 0, cursor = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (t <= r.start) break;
    scene += r.start - cursor;
    const inside = Math.min(t, r.end) - r.start;
    scene += inside * r.rate;
    cursor = Math.min(t, r.end);
    if (t <= r.end) return scene;
  }
  return scene + (t - cursor);
}

// ---------- Camera ----------
const _v = new THREE.Vector3();
const _look = new THREE.Vector3();

// Deterministic shake: layered sines, no randomness at runtime.
export function shakeOffset(t, intensity = 0.1, seed = 1) {
  const s = seed * 13.37;
  return [
    intensity * (Math.sin(t * 37 + s) * 0.6 + Math.sin(t * 71 + s * 2) * 0.4),
    intensity * (Math.sin(t * 43 + s * 3) * 0.6 + Math.sin(t * 89 + s) * 0.4),
    0,
  ];
}

// shot types:
//   { type: 'static', pos, look, fov }
//   { type: 'push', from, to, look, fov, ease }                 moves from -> to over the beat
//   { type: 'orbit', center, radius, height, startAngle, speed } speed in rad/s
//   { type: 'follow', target: 'actorName', offset, lookOffset }
//   Any shot may add shake: { intensity, seed } and zoom: [fovStart, fovEnd]
export function applyShot(camera, shot, localT, progress, actors = {}) {
  const e = ease[shot.ease || 'inOutCubic'];
  switch (shot.type) {
    case 'push': {
      const k = e(progress);
      _v.set(...shot.from).lerp(new THREE.Vector3(...shot.to), k);
      _look.set(...shot.look);
      break;
    }
    case 'orbit': {
      const a = (shot.startAngle || 0) + localT * (shot.speed ?? 0.5);
      const c = shot.center || [0, 0, 0];
      _v.set(c[0] + Math.sin(a) * shot.radius, c[1] + (shot.height ?? 3), c[2] + Math.cos(a) * shot.radius);
      _look.set(...c);
      break;
    }
    case 'follow': {
      const target = actors[shot.target];
      const p = target ? target.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
      const off = shot.offset || [0, 4, 9];
      const lo = shot.lookOffset || [0, 2.5, 0];
      _v.set(p.x + off[0], p.y + off[1], p.z + off[2]);
      _look.set(p.x + lo[0], p.y + lo[1], p.z + lo[2]);
      break;
    }
    default:
      _v.set(...(shot.pos || [0, 4, 10]));
      _look.set(...(shot.look || [0, 2.5, 0]));
  }
  if (shot.shake) {
    const [sx, sy] = shakeOffset(localT, shot.shake.intensity ?? 0.08, shot.shake.seed ?? 1);
    _v.x += sx; _v.y += sy;
  }
  camera.position.copy(_v);
  camera.lookAt(_look);
  const fov = shot.zoom ? lerp(shot.zoom[0], shot.zoom[1], e(progress)) : (shot.fov ?? 50);
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

// ---------- Renderer setup for 9:16 ----------
export function createVerticalRenderer({ width = 1080, height = 1920, container = document.body } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
  container.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000);
  return { renderer, camera };
}

// Preview loop for the browser. In render mode (?render=1) render.mjs drives __renderFrame instead.
export function startPreview(renderFrame, duration) {
  const params = new URLSearchParams(location.search);
  if (params.has('render')) return;
  if (params.has('t')) { renderFrame(Number(params.get('t'))); return; }
  const begin = performance.now(); // preview only, never used in render mode
  const loop = () => {
    const t = ((performance.now() - begin) / 1000) % duration;
    renderFrame(t);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
