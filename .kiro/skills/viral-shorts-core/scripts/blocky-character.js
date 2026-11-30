// blocky-character.js: seeded blocky avatar generator with procedural clothing, hair, faces, and animation.
// Styles: 'r6' (Roblox-like proportions) and 'voxel' (Minecraft-like proportions, pixel textures).
// All animation is a pure function of t, so it works with render.mjs.
//
//   const hero = createBlockyCharacter({ seed: 'hero', style: 'r6', shirt: { style: 'hoodie', color: '#e63946' } });
//   scene.add(hero.root);
//   hero.setExpression('shocked');
//   hero.pose('run', t);                    // or hero.poseBlend('walk', 'run', 0.5, t)
//   hero.act({ from: 'idle', to: 'point', t, tHit: 3.2 });   // anticipation + overshoot landing on a word at 3.2 s
//   hero.updateFace(t);                      // blinks (4 frames, every 1.8-4 s) on top of the current expression
//   hero.moveAlong([[0,0],[5,0],[5,5]], t, { speed: 4 });
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, hitEnvelope } from './shot-kit.js';

export const PALETTE = {
  skin: ['#F5D7B8', '#EAC086', '#C68642', '#8D5524', '#5C3A21', '#FFDBAC', '#F1C27D', '#F8E26C' /* classic yellow */],
  cloth: ['#E63946', '#1D3557', '#457B9D', '#2A9D8F', '#E9C46A', '#F4A261', '#8338EC', '#FF006E', '#111111', '#F1FAEE', '#3A86FF', '#06D6A0', '#6D4C41', '#9E9E9E'],
  hair: ['#1B1B1B', '#4E342E', '#8D6E63', '#F9D976', '#E65100', '#FAFAFA', '#7E57C2', '#EC407A', '#26C6DA'],
  shoes: ['#222222', '#FFFFFF', '#5D4037', '#C62828'],
};
export const SHIRT_STYLES = ['tee', 'hoodie', 'stripes', 'jacket', 'suit', 'tank', 'logo'];
export const PANTS_STYLES = ['solid', 'jeans', 'shorts'];
export const HAIR_STYLES = ['none', 'short', 'spiky', 'long', 'bob', 'mohawk', 'bun', 'curly', 'ponytail'];
export const HATS = ['none', 'cap', 'beanie', 'crown', 'headphones', 'tophat', 'horns', 'halo'];
export const BACK_ITEMS = ['none', 'cape', 'backpack', 'wings', 'sword'];
export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'shocked', 'smug', 'cry', 'cool', 'dead', 'evil'];

const DIMS = {
  r6: { torso: [2, 2, 1], head: [1.25, 1.25, 1.25], arm: [1, 2, 1], leg: [1, 2, 1], rounded: 0.08, px: 128 },
  voxel: { torso: [2, 3, 1], head: [2, 2, 2], arm: [1, 3, 1], leg: [1, 3, 1], rounded: 0, px: 16 },
};

// ---------- Random configuration ----------
export function randomConfig(seed = 1, style = 'r6') {
  const r = rng(seed);
  const shirtColor = r.pick(PALETTE.cloth);
  return {
    seed, style,
    skin: r.pick(PALETTE.skin),
    shirt: { style: r.pick(SHIRT_STYLES), color: shirtColor, accent: r.pick(PALETTE.cloth.filter((c) => c !== shirtColor)) },
    pants: { style: r.pick(PANTS_STYLES), color: r.pick(['#1D3557', '#264653', '#111111', '#6D4C41', '#3A5A9B', '#9E9E9E']) },
    shoes: r.pick(PALETTE.shoes),
    hair: { style: r.pick(HAIR_STYLES.slice(1)), color: r.pick(PALETTE.hair) },
    hat: r.chance(0.35) ? r.pick(HATS.slice(1)) : 'none',
    back: r.chance(0.2) ? r.pick(BACK_ITEMS.slice(1)) : 'none',
    eyes: r.pick(['dots', 'ovals', 'anime']),
    blush: r.chance(0.3),
    expression: 'neutral',
  };
}

// ---------- Canvas helpers ----------
function canvasTexture(w, h, draw, pixel) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = !pixel;
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (pixel) { tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; }
  else tex.anisotropy = 4;
  return tex;
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + amt, 0, 1));
  return '#' + c.getHexString();
}

// Adds subtle per-pixel noise in voxel style so flat colors read as Minecraft-like texture.
function voxelNoise(g, w, h, seed) {
  const r = rng(seed);
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 26;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function drawShirtFront(cfg, pixel) {
  const { style, color, accent } = cfg.shirt;
  return (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    const u = w / 16;
    if (style === 'stripes') {
      g.fillStyle = accent;
      for (let y = 0; y < h; y += 4 * u) g.fillRect(0, y, w, 2 * u);
    }
    if (style === 'tank') { g.fillStyle = cfg.skin; g.fillRect(0, 0, 4 * u, 3 * u); g.fillRect(w - 4 * u, 0, 4 * u, 3 * u); }
    if (style === 'tee' || style === 'logo' || style === 'stripes' || style === 'tank') {
      g.fillStyle = cfg.skin; g.beginPath(); g.ellipse(w / 2, 0, 3 * u, 2.2 * u, 0, 0, Math.PI); g.fill();
    }
    if (style === 'logo') {
      g.fillStyle = accent; star(g, w / 2, h * 0.45, 3.6 * u, 1.6 * u);
    }
    if (style === 'hoodie') {
      g.fillStyle = shade(color, -0.12);
      g.fillRect(4 * u, 10 * u, 8 * u, 4 * u);
      g.beginPath(); g.ellipse(w / 2, 0, 4.5 * u, 3 * u, 0, 0, Math.PI); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, u * 0.5);
      g.beginPath(); g.moveTo(7 * u, 2 * u); g.lineTo(7 * u, 6 * u); g.moveTo(9 * u, 2 * u); g.lineTo(9 * u, 6 * u); g.stroke();
    }
    if (style === 'jacket' || style === 'suit') {
      g.fillStyle = style === 'suit' ? '#FFFFFF' : accent;
      g.beginPath(); g.moveTo(5.5 * u, 0); g.lineTo(10.5 * u, 0); g.lineTo(8 * u, 9 * u); g.closePath(); g.fill();
      if (style === 'jacket') g.fillRect(6 * u, 0, 4 * u, h);
      g.fillStyle = shade(color, -0.15);
      g.fillRect(7.6 * u, 9 * u, 0.8 * u, 7 * u);
      if (style === 'suit') {
        g.fillStyle = accent;
        g.beginPath(); g.moveTo(7.3 * u, 1 * u); g.lineTo(8.7 * u, 1 * u); g.lineTo(9 * u, 8 * u); g.lineTo(8 * u, 9.5 * u); g.lineTo(7 * u, 8 * u); g.closePath(); g.fill();
      }
    }
    if (pixel) voxelNoise(g, w, h, cfg.seed + ':shirt');
  };
}

function star(g, cx, cy, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  g.closePath(); g.fill();
}

function drawArm(cfg, pixel) {
  const { style, color, accent } = cfg.shirt;
  const sleeve = { tee: 0.4, logo: 0.4, stripes: 1, tank: 0, hoodie: 1, jacket: 1, suit: 1 }[style] ?? 1;
  return (g, w, h) => {
    g.fillStyle = cfg.skin; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, 0, w, h * sleeve);
    if (style === 'stripes') { g.fillStyle = accent; for (let y = 0; y < h * sleeve; y += h / 8) g.fillRect(0, y, w, h / 16); }
    if (style === 'suit' || style === 'jacket') { g.fillStyle = '#FFFFFF'; g.fillRect(0, h * 0.86, w, h * 0.04); g.fillStyle = cfg.skin; g.fillRect(0, h * 0.9, w, h * 0.1); }
    if (pixel) voxelNoise(g, w, h, cfg.seed + ':arm');
  };
}

function drawLeg(cfg, pixel) {
  const { style, color } = cfg.pants;
  return (g, w, h) => {
    g.fillStyle = cfg.skin; g.fillRect(0, 0, w, h);
    const len = style === 'shorts' ? 0.45 : 1;
    g.fillStyle = color; g.fillRect(0, 0, w, h * len);
    if (style === 'jeans') {
      g.fillStyle = shade(color, 0.08); g.fillRect(w * 0.15, h * 0.05, w * 0.7, h * 0.8);
      g.fillStyle = '#E9C46A'; g.fillRect(w * 0.48, 0, Math.max(1, w * 0.04), h * 0.85);
    }
    g.fillStyle = cfg.shoes; g.fillRect(0, h * 0.86, w, h * 0.14);
    if (pixel) voxelNoise(g, w, h, cfg.seed + ':leg');
  };
}

function drawFace(cfg, expression, pixel, blink = false) {
  return (g, w, h) => {
    g.fillStyle = cfg.skin; g.fillRect(0, 0, w, h);
    if (pixel) { drawPixelFace(g, w, h, cfg, expression, blink); voxelNoise(g, w, h, cfg.seed + ':face'); return; }
    const ink = '#1A1A1A';
    g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = w * 0.045;
    const ey = h * 0.42, ex = w * 0.17;
    const eye = (x, kind) => {
      if (blink && kind !== 'x') kind = 'closed';
      if (kind === 'closed') { g.beginPath(); g.arc(x, ey + h * 0.02, w * 0.06, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); return; }
      if (kind === 'x') { const s = w * 0.05; g.beginPath(); g.moveTo(x - s, ey - s); g.lineTo(x + s, ey + s); g.moveTo(x + s, ey - s); g.lineTo(x - s, ey + s); g.stroke(); return; }
      if (kind === 'wide') { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, ey, w * 0.085, 0, 7); g.fill(); g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(x, ey, w * 0.035, 0, 7); g.fill(); return; }
      if (kind === 'half') { g.beginPath(); g.ellipse(x, ey + h * 0.02, w * 0.05, h * 0.03, 0, 0, 7); g.fill(); g.fillRect(x - w * 0.07, ey - h * 0.01, w * 0.14, h * 0.02); return; }
      if (cfg.eyes === 'dots') { g.beginPath(); g.arc(x, ey, w * 0.04, 0, 7); g.fill(); }
      else if (cfg.eyes === 'anime') {
        g.beginPath(); g.ellipse(x, ey, w * 0.055, h * 0.085, 0, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x + w * 0.018, ey - h * 0.035, w * 0.018, 0, 7); g.fill(); g.fillStyle = ink;
      } else { g.beginPath(); g.ellipse(x, ey, w * 0.04, h * 0.065, 0, 0, 7); g.fill(); }
    };
    const brows = (tilt) => {
      g.beginPath();
      g.moveTo(w / 2 - ex - w * 0.07, ey - h * 0.13 - tilt * h); g.lineTo(w / 2 - ex + w * 0.07, ey - h * 0.13 + tilt * h);
      g.moveTo(w / 2 + ex + w * 0.07, ey - h * 0.13 - tilt * h); g.lineTo(w / 2 + ex - w * 0.07, ey - h * 0.13 + tilt * h);
      g.stroke();
    };
    const my = h * 0.68;
    const mouth = {
      smile: () => { g.beginPath(); g.arc(w / 2, my - h * 0.08, w * 0.17, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); },
      frown: () => { g.beginPath(); g.arc(w / 2, my + h * 0.12, w * 0.14, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); },
      line: () => { g.beginPath(); g.moveTo(w * 0.4, my); g.lineTo(w * 0.6, my); g.stroke(); },
      o: () => { g.beginPath(); g.ellipse(w / 2, my, w * 0.06, h * 0.08, 0, 0, 7); g.fill(); },
      smirk: () => { g.beginPath(); g.moveTo(w * 0.4, my); g.quadraticCurveTo(w * 0.55, my + h * 0.04, w * 0.65, my - h * 0.05); g.stroke(); },
      grin: () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w * 0.32, my - h * 0.04); g.quadraticCurveTo(w / 2, my + h * 0.16, w * 0.68, my - h * 0.04); g.closePath(); g.fill(); g.stroke(); g.fillStyle = ink; },
      wail: () => { g.beginPath(); g.ellipse(w / 2, my + h * 0.02, w * 0.1, h * 0.06, 0, Math.PI, 0); g.fill(); },
    };
    const tears = (stream) => {
      g.fillStyle = '#4FC3F7';
      for (const x of [w / 2 - ex, w / 2 + ex]) {
        if (stream) g.fillRect(x - w * 0.02, ey + h * 0.05, w * 0.04, h * 0.35);
        else { g.beginPath(); g.ellipse(x + w * 0.03, ey + h * 0.12, w * 0.02, h * 0.035, 0, 0, 7); g.fill(); }
      }
      g.fillStyle = ink;
    };
    switch (expression) {
      case 'happy': eye(w / 2 - ex); eye(w / 2 + ex); mouth.smile(); break;
      case 'sad': brows(-0.03); eye(w / 2 - ex); eye(w / 2 + ex); mouth.frown(); tears(false); break;
      case 'angry': brows(0.035); eye(w / 2 - ex); eye(w / 2 + ex); mouth.frown(); break;
      case 'shocked': eye(w / 2 - ex, 'wide'); eye(w / 2 + ex, 'wide'); mouth.o(); break;
      case 'smug': eye(w / 2 - ex, 'half'); eye(w / 2 + ex, 'half'); mouth.smirk(); break;
      case 'cry': eye(w / 2 - ex, 'closed'); eye(w / 2 + ex, 'closed'); mouth.wail(); tears(true); break;
      case 'cool':
        g.fillRect(w * 0.18, ey - h * 0.07, w * 0.64, h * 0.12); g.fillRect(w * 0.18, ey - h * 0.07, w * 0.27, h * 0.17); g.fillRect(w * 0.55, ey - h * 0.07, w * 0.27, h * 0.17);
        mouth.smirk(); break;
      case 'dead': eye(w / 2 - ex, 'x'); eye(w / 2 + ex, 'x'); mouth.line(); break;
      case 'evil': brows(0.04); g.fillStyle = '#D50000'; eye(w / 2 - ex); eye(w / 2 + ex); g.fillStyle = ink; mouth.grin(); break;
      default: eye(w / 2 - ex); eye(w / 2 + ex); mouth.line();
    }
    if (cfg.blush && expression !== 'dead') {
      g.fillStyle = 'rgba(255,90,120,0.35)';
      g.beginPath(); g.ellipse(w * 0.2, h * 0.58, w * 0.07, h * 0.04, 0, 0, 7); g.ellipse(w * 0.8, h * 0.58, w * 0.07, h * 0.04, 0, 0, 7); g.fill();
    }
  };
}

// 8x8 grid face for the voxel style.
function drawPixelFace(g, w, h, cfg, expression, blink = false) {
  const p = w / 8;
  const px = (x, y, c) => { g.fillStyle = c; g.fillRect(x * p, y * p, p, p); };
  const eyeWhite = '#FFFFFF', iris = expression === 'evil' ? '#D50000' : '#3B5BA9';
  const hair = cfg.hair.style === 'none' ? null : cfg.hair.color;
  if (hair) for (let x = 0; x < 8; x++) { px(x, 0, hair); if (x === 0 || x === 7) px(x, 1, hair); }
  if (expression === 'dead') { px(1, 4, '#000'); px(2, 3, '#000'); px(5, 3, '#000'); px(6, 4, '#000'); }
  else if (expression === 'cry') { px(1, 4, '#000'); px(2, 4, '#000'); px(5, 4, '#000'); px(6, 4, '#000'); px(1, 5, '#4FC3F7'); px(6, 5, '#4FC3F7'); }
  else if (expression === 'cool') { for (let x = 1; x < 7; x++) px(x, 4, '#111'); px(1, 3, '#111'); px(2, 3, '#111'); px(5, 3, '#111'); px(6, 3, '#111'); }
  else if (blink) { px(1, 4, '#3a2a20'); px(2, 4, '#3a2a20'); px(5, 4, '#3a2a20'); px(6, 4, '#3a2a20'); }
  else { px(1, 4, eyeWhite); px(2, 4, iris); px(5, 4, iris); px(6, 4, eyeWhite); }
  if (expression === 'angry' || expression === 'evil') { px(2, 3, '#000'); px(5, 3, '#000'); }
  if (expression === 'sad') { px(1, 3, '#000'); px(6, 3, '#000'); px(2, 5, '#4FC3F7'); }
  const mouthC = '#7A3B2E';
  if (expression === 'happy' || expression === 'evil') { px(2, 6, mouthC); px(5, 6, mouthC); px(3, 7, mouthC); px(4, 7, mouthC); }
  else if (expression === 'shocked') { px(3, 6, '#000'); px(4, 6, '#000'); px(3, 7, '#000'); px(4, 7, '#000'); px(1, 4, '#000'); px(6, 4, '#000'); }
  else if (expression === 'sad' || expression === 'cry') { px(3, 6, mouthC); px(4, 6, mouthC); px(2, 7, mouthC); px(5, 7, mouthC); }
  else { px(3, 6, mouthC); px(4, 6, mouthC); }
}

// ---------- Geometry helpers ----------
function box(size, mats, radius) {
  const geo = radius > 0 ? new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius) : new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, ...opts });

function buildHair(cfg, hs, mat) {
  const g = new THREE.Group();
  const add = (geo, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  const W = hs[0] * 1.08, top = hs[1] / 2;
  const cap = () => { add(new THREE.BoxGeometry(W, hs[1] * 0.28, hs[2] * 1.08), 0, top, 0); add(new THREE.BoxGeometry(W, hs[1] * 0.75, hs[2] * 0.18), 0, top * 0.35, -hs[2] / 2); };
  switch (cfg.hair.style) {
    case 'short': cap(); break;
    case 'spiky': cap(); for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(hs[0] * 0.16, hs[1] * 0.45, 4), (i - 2) * hs[0] * 0.2, top + hs[1] * 0.3, (i % 2 ? -0.1 : 0.1) * hs[2], (i % 2 ? -0.3 : 0.3)); break;
    case 'long': cap(); add(new THREE.BoxGeometry(W, hs[1] * 1.6, hs[2] * 0.22), 0, -hs[1] * 0.2, -hs[2] * 0.52); add(new THREE.BoxGeometry(hs[0] * 0.14, hs[1] * 1.1, hs[2] * 0.7), -W / 2, -hs[1] * 0.05, -hs[2] * 0.12); add(new THREE.BoxGeometry(hs[0] * 0.14, hs[1] * 1.1, hs[2] * 0.7), W / 2, -hs[1] * 0.05, -hs[2] * 0.12); break;
    case 'bob': cap(); add(new THREE.BoxGeometry(hs[0] * 0.16, hs[1] * 0.75, hs[2] * 1.0), -W / 2, top * 0.25, 0); add(new THREE.BoxGeometry(hs[0] * 0.16, hs[1] * 0.75, hs[2] * 1.0), W / 2, top * 0.25, 0); break;
    case 'mohawk': add(new THREE.BoxGeometry(hs[0] * 0.22, hs[1] * 0.5, hs[2] * 1.05), 0, top + hs[1] * 0.2, 0); break;
    case 'bun': cap(); add(new THREE.SphereGeometry(hs[0] * 0.26, 12, 10), 0, top + hs[1] * 0.15, -hs[2] * 0.35); break;
    case 'curly': for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; add(new THREE.SphereGeometry(hs[0] * 0.3, 10, 8), Math.sin(a) * hs[0] * 0.38, top + Math.cos(a * 2) * 0.05, Math.cos(a) * hs[2] * 0.38 - 0.05); } break;
    case 'ponytail': cap(); add(new THREE.BoxGeometry(hs[0] * 0.25, hs[1] * 0.9, hs[2] * 0.25), 0, -hs[1] * 0.1, -hs[2] * 0.75, 0.35); break;
    default: break;
  }
  return g;
}

function buildHat(type, hs, accent) {
  const g = new THREE.Group();
  const top = hs[1] / 2;
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const gold = std({ color: '#FFC107', metalness: 0.8, roughness: 0.3 });
  const col = std({ color: accent });
  switch (type) {
    case 'cap': add(new THREE.BoxGeometry(hs[0] * 1.12, hs[1] * 0.32, hs[2] * 1.12), col, 0, top + hs[1] * 0.1, 0); add(new THREE.BoxGeometry(hs[0] * 1.0, hs[1] * 0.06, hs[2] * 0.55), col, 0, top - hs[1] * 0.02, hs[2] * 0.75); break;
    case 'beanie': add(new THREE.BoxGeometry(hs[0] * 1.14, hs[1] * 0.45, hs[2] * 1.14), col, 0, top + hs[1] * 0.08, 0); add(new THREE.SphereGeometry(hs[0] * 0.14, 10, 8), std({ color: '#fff' }), 0, top + hs[1] * 0.4, 0); break;
    case 'crown': { const c = add(new THREE.CylinderGeometry(hs[0] * 0.5, hs[0] * 0.5, hs[1] * 0.3, 8, 1, true), gold, 0, top + hs[1] * 0.15, 0); c.material.side = THREE.DoubleSide; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(new THREE.ConeGeometry(hs[0] * 0.08, hs[1] * 0.22, 4), gold, Math.sin(a) * hs[0] * 0.5, top + hs[1] * 0.4, Math.cos(a) * hs[0] * 0.5); } break; }
    case 'headphones': { const band = add(new THREE.TorusGeometry(hs[0] * 0.62, hs[0] * 0.06, 8, 24, Math.PI), col, 0, 0, 0); band.rotation.z = 0; band.position.y = top * 0.1; [-1, 1].forEach((s) => { const cup = add(new THREE.CylinderGeometry(hs[0] * 0.22, hs[0] * 0.22, hs[0] * 0.14, 16), std({ color: '#222' }), s * hs[0] * 0.6, 0, 0); cup.rotation.z = Math.PI / 2; }); break; }
    case 'tophat': add(new THREE.CylinderGeometry(hs[0] * 0.75, hs[0] * 0.75, hs[1] * 0.06, 20), std({ color: '#111' }), 0, top + hs[1] * 0.03, 0); add(new THREE.CylinderGeometry(hs[0] * 0.45, hs[0] * 0.45, hs[1] * 0.8, 20), std({ color: '#111' }), 0, top + hs[1] * 0.43, 0); break;
    case 'horns': [-1, 1].forEach((s) => { const h = add(new THREE.ConeGeometry(hs[0] * 0.12, hs[1] * 0.5, 10), std({ color: '#B71C1C' }), s * hs[0] * 0.35, top + hs[1] * 0.2, 0); h.rotation.z = -s * 0.35; }); break;
    case 'halo': { const h = add(new THREE.TorusGeometry(hs[0] * 0.45, hs[0] * 0.06, 10, 32), std({ color: '#FFF59D', emissive: '#FFEB3B', emissiveIntensity: 1.5 }), 0, top + hs[1] * 0.45, 0); h.rotation.x = Math.PI / 2; break; }
    default: break;
  }
  return g;
}

function buildBack(type, d, accent) {
  const g = new THREE.Group();
  const [tw, th, td] = d.torso;
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  switch (type) {
    case 'cape': {
      // Pivot at the top edge (shoulders) so rotation.x swings the cape backwards.
      const geo = new THREE.BoxGeometry(tw * 1.05, th * 1.6, 0.06); geo.translate(0, -th * 0.8, 0);
      const c = add(geo, std({ color: accent, side: THREE.DoubleSide }), 0, th, -td / 2 - 0.05);
      g.userData.cape = c; break;
    }
    case 'backpack': add(new THREE.BoxGeometry(tw * 0.7, th * 0.75, td * 0.6), std({ color: accent }), 0, th * 0.55, -td / 2 - td * 0.3); break;
    case 'wings': [-1, 1].forEach((s) => { const w = add(new THREE.BoxGeometry(tw * 1.1, th * 0.9, 0.05), std({ color: '#FFFFFF' }), s * tw * 0.6, th * 0.75, -td / 2 - 0.15); w.rotation.y = s * 0.5; g.userData['wing' + s] = w; }); break;
    case 'sword': { const s = add(new THREE.BoxGeometry(0.15, th * 1.6, 0.05), std({ color: '#CFD8DC', metalness: 0.9, roughness: 0.2 }), 0, th * 0.5, -td / 2 - 0.1); s.rotation.z = 0.7; break; }
    default: break;
  }
  return g;
}

// ---------- Poses ----------
// Each pose returns joint rotations in radians. Joints: rig (y, rx), body (y, rx, ry, rz), neck, armL, armR, legL, legR.
const Z = () => ({ rig: { y: 0, rx: 0, ry: 0 }, body: { y: 0, rx: 0, ry: 0, rz: 0 }, neck: { rx: 0, ry: 0, rz: 0 }, armL: { rx: 0, ry: 0, rz: 0 }, armR: { rx: 0, ry: 0, rz: 0 }, legL: { rx: 0, ry: 0, rz: 0 }, legR: { rx: 0, ry: 0, rz: 0 } });

export const POSES = {
  idle(t) { const p = Z(), b = Math.sin(t * 2); p.body.y = b * 0.03; p.armL.rz = 0.05 + b * 0.03; p.armR.rz = -0.05 - b * 0.03; p.neck.rz = Math.sin(t * 0.7) * 0.05; return p; },
  walk(t, s = 1) { const p = Z(), ph = t * Math.PI * 2 * 1.7 * s, a = Math.sin(ph) * 0.65; p.legL.rx = a; p.legR.rx = -a; p.armL.rx = -a; p.armR.rx = a; p.body.y = Math.abs(Math.cos(ph)) * 0.08; p.body.ry = Math.sin(ph) * 0.05; return p; },
  run(t, s = 1) { const p = Z(), ph = t * Math.PI * 2 * 2.6 * s, a = Math.sin(ph) * 1.1; p.legL.rx = a; p.legR.rx = -a; p.armL.rx = -a; p.armR.rx = a; p.body.rx = 0.22; p.body.y = Math.abs(Math.cos(ph)) * 0.15; p.neck.rx = -0.15; return p; },
  jump(t) { const p = Z(), k = (t % 1.1) / 1.1, air = Math.max(0, Math.sin(Math.min(1, k / 0.8) * Math.PI)); p.rig.y = air * 2.2; p.armL.rz = 2.6 * air; p.armR.rz = -2.6 * air; p.legL.rx = -0.4 * air; p.legR.rx = 0.3 * air; if (k > 0.85) p.rig.y = -0.15 * Math.sin(((k - 0.85) / 0.15) * Math.PI); return p; },
  wave(t) { const p = POSES.idle(t); p.armR.rz = -2.6 + Math.sin(t * 9) * 0.35; p.neck.rz = 0.1; return p; },
  dance(t) { const p = Z(), ph = t * Math.PI * 2 * 2; p.body.y = Math.abs(Math.sin(ph)) * 0.25; p.body.ry = Math.sin(ph / 2) * 0.4; p.armL.rz = 1.4 + Math.sin(ph) * 1.2; p.armR.rz = -1.4 + Math.sin(ph) * 1.2; p.legL.rz = 0.15 + Math.sin(ph) * 0.15; p.legR.rz = -0.15 + Math.sin(ph) * 0.15; p.neck.rz = Math.sin(ph) * 0.2; return p; },
  sad(t) { const p = Z(); p.neck.rx = 0.45; p.body.rx = 0.12; p.armL.rz = 0.02; p.armR.rz = -0.02; p.body.y = Math.sin(t * 1.2) * 0.02; p.body.rz = Math.sin(t * 0.8) * 0.02; return p; },
  celebrate(t) { const p = Z(), ph = t * Math.PI * 2 * 2.2, up = Math.abs(Math.sin(ph)); p.rig.y = up * 0.5; p.armL.rz = 2.7 + Math.sin(ph) * 0.2; p.armR.rz = -2.7 - Math.sin(ph) * 0.2; p.neck.rx = -0.25; return p; },
  flail(t) { const p = Z(); p.armL.rx = Math.sin(t * 17) * 2; p.armR.rx = Math.cos(t * 15) * 2; p.armL.rz = 1 + Math.sin(t * 11) * 0.8; p.armR.rz = -1 - Math.cos(t * 13) * 0.8; p.legL.rx = Math.sin(t * 14) * 0.9; p.legR.rx = -Math.sin(t * 14) * 0.9; p.neck.rx = -0.3; return p; },
  sit(t, s, d) { const p = Z(); p.legL.rx = -Math.PI / 2; p.legR.rx = -Math.PI / 2; p.rig.y = -(d.leg[1] - d.leg[2] / 2); p.armL.rx = -0.5; p.armR.rx = -0.5; p.body.y = Math.sin(t * 2) * 0.02; return p; },
  point(t) { const p = POSES.idle(t); p.armR.rx = -Math.PI / 2; p.armR.rz = 0; return p; },
  think(t) { const p = POSES.idle(t); p.armR.rx = -2.3; p.armR.rz = 0.35; p.neck.rz = -0.15; p.neck.rx = 0.1; return p; },
  scared(t) { const p = Z(), j = Math.sin(t * 45) * 0.04; p.armL.rx = -1.9; p.armR.rx = -1.9; p.armL.rz = -0.3; p.armR.rz = 0.3; p.body.rz = j; p.neck.rx = -0.1 + j; p.legL.rz = 0.15; p.legR.rz = -0.15; return p; },
  punch(t) { const p = POSES.idle(t), k = (t % 0.6) / 0.6, hit = k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7; p.armR.rx = -Math.PI / 2 * hit - 0.3; p.body.ry = -0.4 * hit; p.armL.rx = -0.9; return p; },
  lie(t, s, d) { const p = Z(); p.rig.rx = -Math.PI / 2; p.rig.y = d.torso[2] / 2; p.armL.rz = 0.25; p.armR.rz = -0.25; return p; },
};

// Life layer: nobody is ever frozen. Breathing (~4 s), slow head drift and re-tilts, tiny arm drift.
function addLife(p, t, seed) {
  const o = (typeof seed === 'number' ? seed : [...String(seed)].reduce((n, c) => n + c.charCodeAt(0), 0)) % 97;
  p.body.y += Math.sin((t + o) * (Math.PI * 2 / 4)) * 0.015;
  p.body.rx += Math.sin((t + o) * (Math.PI * 2 / 4)) * 0.012;
  p.neck.rz += Math.sin((t + o) * 0.9) * 0.035;
  p.neck.ry += Math.sin((t + o * 1.7) * 0.6) * 0.05;
  p.armL.rz += Math.sin((t + o) * 1.3) * 0.02;
  p.armR.rz -= Math.sin((t + o * 1.3) * 1.1) * 0.02;
  return p;
}

// Additive offsets, e.g. { neck: { rx: 0.1 } } for a nod.
function addPose(p, extra) {
  if (!extra) return p;
  for (const [j, v] of Object.entries(extra)) for (const [c, x] of Object.entries(v)) p[j][c] = (p[j][c] ?? 0) + x;
  return p;
}

// Head nod on each word onset while a character speaks (words: [{ s, e }]).
export function talkNod(t, words = []) {
  let rx = 0;
  for (const w of words) {
    const dt = t - w.s;
    if (dt >= 0 && dt < 0.25) rx += Math.sin((dt / 0.25) * Math.PI) * 0.07;
  }
  return { neck: { rx } };
}

function lerpPose(a, b, k) {
  const out = Z();
  for (const j of Object.keys(out)) for (const c of Object.keys(out[j])) out[j][c] = (a[j][c] ?? 0) + ((b[j][c] ?? 0) - (a[j][c] ?? 0)) * k;
  return out;
}

// ---------- Character factory ----------
export function createBlockyCharacter(options = {}) {
  const style = options.style || 'r6';
  const base = randomConfig(options.seed ?? 1, style);
  const cfg = { ...base, ...options, shirt: { ...base.shirt, ...options.shirt }, pants: { ...base.pants, ...options.pants }, hair: { ...base.hair, ...options.hair } };
  const d = DIMS[style];
  const pixel = style === 'voxel';
  const R = pixel ? 1 : d.px;
  const texSize = (w, h) => [R, R * (h / w)];

  const skinMat = std({ color: cfg.skin });
  const shirtMat = std({ color: cfg.shirt.color });
  const pantsMat = std({ color: cfg.pants.color });
  const shoeMat = std({ color: cfg.shoes });

  const [fw, fh] = pixel ? [8, 12] : [R, R];
  const front = std({ map: canvasTexture(fw, fh, drawShirtFront(cfg, pixel), pixel) });
  const backTex = std({ map: canvasTexture(fw, fh, (g, w, h) => { g.fillStyle = cfg.shirt.color; g.fillRect(0, 0, w, h); if (cfg.shirt.style === 'hoodie') { g.fillStyle = shade(cfg.shirt.color, -0.12); g.fillRect(w * 0.25, 0, w * 0.5, h * 0.25); } if (cfg.shirt.style === 'stripes') { g.fillStyle = cfg.shirt.accent; for (let y = 0; y < h; y += h / 4) g.fillRect(0, y, w, h / 8); } if (pixel) voxelNoise(g, w, h, cfg.seed + ':back'); }, pixel) });
  const [aw, ah] = pixel ? [4, 12] : texSize(1, 2);
  const armMat = std({ map: canvasTexture(aw, ah, drawArm(cfg, pixel), pixel) });
  const legMat = std({ map: canvasTexture(aw, ah, drawLeg(cfg, pixel), pixel) });

  const faceTextures = {};
  const faceSize = pixel ? 8 : R;
  const faceMat = std({});
  const showFace = (name, blink) => {
    const key = blink ? `${name}:blink` : name;
    if (!faceTextures[key]) faceTextures[key] = canvasTexture(faceSize, faceSize, drawFace(cfg, name, pixel, blink), pixel);
    if (faceMat.map !== faceTextures[key]) { faceMat.map = faceTextures[key]; faceMat.needsUpdate = true; }
  };
  const setExpression = (name) => { api.expression = name; showFace(name, false); };
  // Deterministic blink schedule: 4-frame blinks every 1.8-4 s.
  const blinkTimes = (() => { const r = rng(`${cfg.seed}:blink`); const out = []; for (let t = r.range(0.5, 2); t < 900; t += r.range(1.8, 4)) out.push(t); return out; })();
  const isBlinking = (t) => { for (const b of blinkTimes) { if (b > t) return false; if (t - b < 4 / 30) return true; } return false; };

  // Material order for BoxGeometry faces: +x, -x, +y, -y, +z (front), -z (back)
  const hairColorMat = std({ color: cfg.hair.color });
  const headSideMat = pixel && cfg.hair.style !== 'none'
    ? std({ map: canvasTexture(8, 8, (g, w, h) => { g.fillStyle = cfg.skin; g.fillRect(0, 0, w, h); g.fillStyle = cfg.hair.color; g.fillRect(0, 0, w, 2); voxelNoise(g, w, h, cfg.seed + ':hs'); }, true) })
    : skinMat;
  const headTopMat = pixel && cfg.hair.style !== 'none' ? hairColorMat : skinMat;
  const headBackMat = pixel && cfg.hair.style !== 'none' ? hairColorMat : skinMat;

  const root = new THREE.Group(); root.name = options.name || `char-${cfg.seed}`;
  const rig = new THREE.Group(); root.add(rig);
  const legH = d.leg[1], torsoH = d.torso[1];

  const body = new THREE.Group(); body.position.y = legH; rig.add(body);
  const torso = box(d.torso, [shirtMat, shirtMat, shirtMat, pantsMat, front, backTex], d.rounded); torso.position.y = torsoH / 2; body.add(torso);

  const neck = new THREE.Group(); neck.position.y = torsoH; body.add(neck);
  const head = box(d.head, [headSideMat, headSideMat, headTopMat, skinMat, faceMat, headBackMat], pixel ? 0 : d.rounded * 2.5); head.position.y = d.head[1] / 2; neck.add(head);

  // Voxel style draws hair into the head texture; extra hair meshes only for the r6 style (or long voxel hair).
  if (!pixel || ['long', 'ponytail', 'mohawk', 'spiky'].includes(cfg.hair.style)) {
    const hair = buildHair(cfg, d.head, pixel ? std({ color: cfg.hair.color, flatShading: true }) : hairColorMat);
    hair.position.y = d.head[1] / 2; neck.add(hair);
  }
  if (cfg.hat !== 'none') { const hat = buildHat(cfg.hat, d.head, cfg.shirt.accent); hat.position.y = d.head[1] / 2; neck.add(hat); }
  const back = buildBack(cfg.back, d, cfg.shirt.accent); body.add(back);

  const limb = (size, mats, x, y, parent) => {
    const joint = new THREE.Group(); joint.position.set(x, y, 0); parent.add(joint);
    const m = box(size, mats, d.rounded); m.position.y = -(size[1] / 2 - size[0] / 2); joint.add(m);
    return joint;
  };
  const armMats = [armMat, armMat, shirtMat, skinMat, armMat, armMat];
  const legMats = [legMat, legMat, pantsMat, shoeMat, legMat, legMat];
  const shoulderY = torsoH - d.arm[0] / 2;
  const armL = limb(d.arm, armMats, d.torso[0] / 2 + d.arm[0] / 2, shoulderY, body);
  const armR = limb(d.arm, armMats, -(d.torso[0] / 2 + d.arm[0] / 2), shoulderY, body);
  // Legs pivot at the hip; their mesh hangs the full leg length.
  const hip = (x) => { const j = new THREE.Group(); j.position.set(x, legH, 0); rig.add(j); const m = box(d.leg, legMats, d.rounded); m.position.y = -legH / 2; j.add(m); return j; };
  const legL = hip(d.leg[0] / 2);
  const legR = hip(-d.leg[0] / 2);

  const joints = { rig, body, neck, armL, armR, legL, legR };
  const applyPose = (p) => {
    rig.position.y = p.rig.y; rig.rotation.set(p.rig.rx, p.rig.ry || 0, 0);
    body.position.y = legH + p.body.y; body.rotation.set(p.body.rx, p.body.ry, p.body.rz);
    for (const j of ['neck', 'armL', 'armR', 'legL', 'legR']) joints[j].rotation.set(p[j].rx, p[j].ry, p[j].rz);
    if (back.userData.cape) back.userData.cape.rotation.x = 0.15 + Math.max(0, p.body.y) * 0.8 + Math.max(0, p.body.rx) * 1.5;
  };

  const api = {
    root, rig, joints, config: cfg, dims: d,
    height: legH + torsoH + d.head[1],
    expression: 'neutral',
    setExpression,
    // opts: { life: true, extra: additive pose offsets (e.g. talkNod(t, words)) }
    pose(name, t, speed = 1, { life = true, extra } = {}) {
      const p = (POSES[name] || POSES.idle)(t, speed, d);
      applyPose(addPose(life ? addLife(p, t, cfg.seed) : p, extra));
    },
    poseBlend(a, b, k, t, speed = 1, { life = true, extra } = {}) {
      const p = lerpPose((POSES[a] || POSES.idle)(t, speed, d), (POSES[b] || POSES.idle)(t, speed, d), k);
      applyPose(addPose(life ? addLife(p, t, cfg.seed) : p, extra));
    },
    // Pose-to-pose change that lands on a word: hold, 4-frame anticipation, overshoot to 112%, settle.
    // localFrom/localTo are the clip-local times for each clip (defaults to t).
    act({ from = 'idle', to, t, tHit, localFrom = t, localTo = t, speed = 1, envelope = {}, life = true, extra } = {}) {
      const k = hitEnvelope(t - tHit, envelope);
      const a = (POSES[from] || POSES.idle)(localFrom, speed, d);
      const b = (POSES[to] || POSES.idle)(localTo, speed, d);
      const p = lerpPose(a, b, k);
      applyPose(addPose(life ? addLife(p, t, cfg.seed) : p, extra));
      return k;
    },
    // Show the current expression (or a new one) with blinks layered on top.
    updateFace(t, expression = api.expression) {
      api.expression = expression;
      const noBlink = ['dead', 'cool', 'cry'].includes(expression);
      showFace(expression, !noBlink && isBlinking(t));
    },
    // Move along a polyline of [x, z] points at constant speed. Returns { done, distance }.
    moveAlong(points, t, { speed = 4, start = 0, y = 0 } = {}) {
      let dist = Math.max(0, (t - start) * speed);
      for (let i = 1; i < points.length; i++) {
        const [x0, z0] = points[i - 1], [x1, z1] = points[i];
        const seg = Math.hypot(x1 - x0, z1 - z0) || 1e-6;
        if (dist <= seg || i === points.length - 1) {
          const k = Math.min(1, dist / seg);
          root.position.set(x0 + (x1 - x0) * k, y, z0 + (z1 - z0) * k);
          root.rotation.y = Math.atan2(x1 - x0, z1 - z0);
          return { done: k >= 1 && i === points.length - 1, distance: dist };
        }
        dist -= seg;
      }
      return { done: true, distance: dist };
    },
    // Face a world point on the ground plane.
    faceTowards(x, z) { root.rotation.y = Math.atan2(x - root.position.x, z - root.position.z); },
    // Attach any Object3D (for example a GLB accessory) to a joint: 'neck', 'body', 'armL', 'armR', 'legL', 'legR'.
    attach(object, joint = 'neck', offset = [0, 0, 0]) { object.position.set(...offset); joints[joint].add(object); return object; },
  };
  setExpression(cfg.expression || 'neutral');
  applyPose(POSES.idle(0, 1, d));
  return api;
}

// Build a cast from a cast.json-like object: { hero: { seed: 'hero-01', shirt: {...} }, ... }
export function createCast(castDef, style = 'r6') {
  const cast = {};
  for (const [name, def] of Object.entries(castDef)) cast[name] = createBlockyCharacter({ style, name, ...def });
  return cast;
}
