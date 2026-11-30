// voxel-world.js: Minecraft-style voxel worlds for three.js shorts, with procedurally drawn 16x16 textures
// (no Mojang assets, so no licensing problem). 1 block = 1 world unit.
// Contract used by the episode template: buildWorld(scene, worldOptions, { beats, beatTime }) -> { update(t), groundY(x, z), world }
import * as THREE from 'three';
import { rng, ease, clamp } from './shot-kit.js';

// ---------- Block registry ----------
// tiles: [top, side, bottom] tile names. flags: transparent (water), cutout (leaves, glass).
export const BLOCKS = {
  air: { id: 0 },
  grass: { id: 1, tiles: ['grass_top', 'grass_side', 'dirt'] },
  dirt: { id: 2, tiles: ['dirt', 'dirt', 'dirt'] },
  stone: { id: 3, tiles: ['stone', 'stone', 'stone'] },
  sand: { id: 4, tiles: ['sand', 'sand', 'sand'] },
  log: { id: 5, tiles: ['log_top', 'log_side', 'log_top'] },
  leaves: { id: 6, tiles: ['leaves', 'leaves', 'leaves'], cutout: true },
  planks: { id: 7, tiles: ['planks', 'planks', 'planks'] },
  water: { id: 8, tiles: ['water', 'water', 'water'], transparent: true },
  glass: { id: 9, tiles: ['glass', 'glass', 'glass'], cutout: true },
  cobble: { id: 10, tiles: ['cobble', 'cobble', 'cobble'] },
  gold: { id: 11, tiles: ['gold', 'gold', 'gold'] },
  diamond: { id: 12, tiles: ['diamond', 'diamond', 'diamond'] },
  lava: { id: 13, tiles: ['lava', 'lava', 'lava'], emissive: true },
  bricks: { id: 14, tiles: ['bricks', 'bricks', 'bricks'] },
  snow: { id: 15, tiles: ['snow', 'snow_side', 'dirt'] },
  obsidian: { id: 16, tiles: ['obsidian', 'obsidian', 'obsidian'] },
  boom: { id: 17, tiles: ['boom_top', 'boom_side', 'boom_top'] },
  ore: { id: 18, tiles: ['ore', 'ore', 'ore'] },
  wool_red: { id: 19, tiles: ['wool_red', 'wool_red', 'wool_red'] },
  wool_white: { id: 20, tiles: ['wool_white', 'wool_white', 'wool_white'] },
  wool_black: { id: 21, tiles: ['wool_black', 'wool_black', 'wool_black'] },
  wool_blue: { id: 22, tiles: ['wool_blue', 'wool_blue', 'wool_blue'] },
  wool_yellow: { id: 23, tiles: ['wool_yellow', 'wool_yellow', 'wool_yellow'] },
  wool_green: { id: 24, tiles: ['wool_green', 'wool_green', 'wool_green'] },
};
const BY_ID = Object.fromEntries(Object.entries(BLOCKS).map(([name, b]) => [b.id, { name, ...b }]));
const idOf = (b) => (typeof b === 'number' ? b : BLOCKS[b]?.id ?? 0);

// ---------- Procedural 16x16 texture atlas ----------
const T = 16;
const TILE_NAMES = [...new Set(Object.values(BLOCKS).flatMap((b) => b.tiles || []))];
const ATLAS_COLS = 8;
const ATLAS_ROWS = Math.ceil(TILE_NAMES.length / ATLAS_COLS);

function drawTile(g, name, ox, oy) {
  const r = rng('tile:' + name);
  const px = (x, y, c) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, 1, 1); };
  const noise = (base, amt) => { const c = new THREE.Color(base); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, clamp(hsl.l + (r() - 0.5) * amt, 0, 1)); return '#' + c.getHexString(); };
  const fill = (base, amt = 0.12) => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, noise(base, amt)); };
  const wool = (c) => { fill(c, 0.08); for (let i = 0; i < 18; i++) px(r.int(0, 15), r.int(0, 15), noise(c, 0.25)); };
  switch (name) {
    case 'grass_top': fill('#5FA83A', 0.16); break;
    case 'dirt': fill('#8B5E3C', 0.14); break;
    case 'grass_side': fill('#8B5E3C', 0.14); for (let x = 0; x < T; x++) { const h = 3 + r.int(0, 2); for (let y = 0; y < h; y++) px(x, y, noise('#5FA83A', 0.16)); } break;
    case 'stone': fill('#8A8A8A', 0.12); break;
    case 'cobble': fill('#7A7A7A', 0.1); for (let i = 0; i < 26; i++) { const x = r.int(0, 15), y = r.int(0, 15); px(x, y, '#4E4E4E'); } break;
    case 'sand': fill('#E3D59A', 0.08); break;
    case 'log_side': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, noise(x % 4 === 0 ? '#5A3E24' : '#6E4C2C', 0.1)); break;
    case 'log_top': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); px(x, y, d > 6.5 ? '#5A3E24' : noise(Math.floor(d) % 2 ? '#B28B57' : '#9C7646', 0.06)); } break;
    case 'leaves': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { if (r() < 0.18) g.clearRect(ox + x, oy + y, 1, 1); else px(x, y, noise('#3E8E2F', 0.2)); } break;
    case 'planks': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, y % 4 === 3 ? '#7A5A30' : noise('#B48A50', 0.08)); for (let y = 0; y < 4; y++) { px(4, y, '#7A5A30'); px(12, y + 8, '#7A5A30'); px(0, y + 4, '#7A5A30'); px(8, y + 12, '#7A5A30'); } break;
    case 'water': fill('#2F6FD6', 0.08); break;
    case 'glass': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { if (x === 0 || y === 0 || x === 15 || y === 15) px(x, y, '#DDEFFF'); else if (x === y + 3 || x === y + 4) px(x, y, '#FFFFFF'); else g.clearRect(ox + x, oy + y, 1, 1); } break;
    case 'gold': fill('#F5C542', 0.12); for (let i = 0; i < 10; i++) px(r.int(1, 14), r.int(1, 14), '#FFF3B0'); break;
    case 'diamond': fill('#5FE3E0', 0.12); for (let i = 0; i < 10; i++) px(r.int(1, 14), r.int(1, 14), '#E6FFFF'); break;
    case 'lava': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, noise(r() < 0.3 ? '#FFB300' : '#FF5A00', 0.12)); break;
    case 'bricks': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const row = Math.floor(y / 4), mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7; px(x, y, mortar ? '#C9C2B8' : noise('#A4473A', 0.1)); } break;
    case 'snow': fill('#F4F8FF', 0.05); break;
    case 'snow_side': fill('#8B5E3C', 0.14); for (let x = 0; x < T; x++) { const h = 3 + r.int(0, 2); for (let y = 0; y < h; y++) px(x, y, noise('#F4F8FF', 0.05)); } break;
    case 'obsidian': fill('#1A1028', 0.1); for (let i = 0; i < 14; i++) px(r.int(0, 15), r.int(0, 15), '#3B2560'); break;
    case 'boom_side': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, y >= 6 && y <= 9 ? noise('#F0F0F0', 0.05) : noise('#D7332B', 0.1)); for (let x = 3; x < 13; x++) if (x % 2) px(x, 7, '#222'); break;
    case 'boom_top': fill('#D7332B', 0.1); for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) px(x, y, '#333'); break;
    case 'ore': fill('#8A8A8A', 0.12); for (let i = 0; i < 6; i++) { const x = r.int(2, 12), y = r.int(2, 12); px(x, y, '#5FE3E0'); px(x + 1, y, '#5FE3E0'); px(x, y + 1, '#3FB8B5'); } break;
    case 'wool_red': wool('#C8312A'); break;
    case 'wool_white': wool('#ECECEC'); break;
    case 'wool_black': wool('#1E1E22'); break;
    case 'wool_blue': wool('#2F4FB8'); break;
    case 'wool_yellow': wool('#F2C21B'); break;
    case 'wool_green': wool('#5E9E2A'); break;
    default: fill('#FF00FF', 0);
  }
}

let atlasCache = null;
export function getAtlas() {
  if (atlasCache) return atlasCache;
  const c = document.createElement('canvas');
  c.width = ATLAS_COLS * T; c.height = ATLAS_ROWS * T;
  const g = c.getContext('2d');
  const index = {};
  TILE_NAMES.forEach((name, i) => { index[name] = i; drawTile(g, name, (i % ATLAS_COLS) * T, Math.floor(i / ATLAS_COLS) * T); });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  atlasCache = { texture: tex, index, canvas: c };
  return atlasCache;
}

function tileUV(tileName, u, v) {
  const { index } = getAtlas();
  const i = index[tileName] ?? 0;
  const e = 0.01; // half-texel-ish inset to prevent atlas bleeding
  const tu = (i % ATLAS_COLS + e + u * (1 - 2 * e)) / ATLAS_COLS;
  const tv = 1 - (Math.floor(i / ATLAS_COLS) + e + (1 - v) * (1 - 2 * e)) / ATLAS_ROWS;
  return [tu, tv];
}

// Faces: normal, 4 corners with uv; tile slot 0 = top, 1 = side, 2 = bottom.
const FACES = [
  { dir: [-1, 0, 0], slot: 1, shade: 0.8, corners: [[0, 1, 0, 0, 1], [0, 0, 0, 0, 0], [0, 1, 1, 1, 1], [0, 0, 1, 1, 0]] },
  { dir: [1, 0, 0], slot: 1, shade: 0.8, corners: [[1, 1, 1, 0, 1], [1, 0, 1, 0, 0], [1, 1, 0, 1, 1], [1, 0, 0, 1, 0]] },
  { dir: [0, -1, 0], slot: 2, shade: 0.55, corners: [[1, 0, 1, 1, 0], [0, 0, 1, 0, 0], [1, 0, 0, 1, 1], [0, 0, 0, 0, 1]] },
  { dir: [0, 1, 0], slot: 0, shade: 1.0, corners: [[0, 1, 1, 1, 1], [1, 1, 1, 0, 1], [0, 1, 0, 1, 0], [1, 1, 0, 0, 0]] },
  { dir: [0, 0, -1], slot: 1, shade: 0.7, corners: [[1, 0, 0, 0, 0], [0, 0, 0, 1, 0], [1, 1, 0, 0, 1], [0, 1, 0, 1, 1]] },
  { dir: [0, 0, 1], slot: 1, shade: 0.9, corners: [[0, 0, 1, 0, 0], [1, 0, 1, 1, 0], [0, 1, 1, 0, 1], [1, 1, 1, 1, 1]] },
];

// ---------- Voxel storage and meshing ----------
export class VoxelWorld {
  constructor() { this.cells = new Map(); }
  key(x, y, z) { return `${x},${y},${z}`; }
  set(x, y, z, block) { const id = idOf(block); if (id) this.cells.set(this.key(x, y, z), id); else this.cells.delete(this.key(x, y, z)); }
  get(x, y, z) { return this.cells.get(this.key(x, y, z)) || 0; }
  fill([x0, y0, z0], [x1, y1, z1], block) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
        for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, y, z, block);
  }
  topY(x, z, maxY = 128) { for (let y = maxY; y >= -64; y--) { const id = this.get(x, y, z); if (id && id !== BLOCKS.water.id) return y; } return -Infinity; }

  // Builds { opaque, water } meshes with hidden faces culled.
  buildMeshes() {
    const make = () => ({ pos: [], nrm: [], uv: [], col: [], idx: [] });
    const buckets = { opaque: make(), water: make() };
    for (const [k, id] of this.cells) {
      const [x, y, z] = k.split(',').map(Number);
      const b = BY_ID[id];
      const bucket = b.transparent ? buckets.water : buckets.opaque;
      for (const f of FACES) {
        const nid = this.get(x + f.dir[0], y + f.dir[1], z + f.dir[2]);
        const nb = BY_ID[nid];
        const visible = !nid || (nb.cutout && nid !== id) || (nb.transparent && !b.transparent);
        if (!visible) continue;
        const start = bucket.pos.length / 3;
        for (const [cx, cy, cz, u, v] of f.corners) {
          bucket.pos.push(x + cx, y + cy, z + cz);
          bucket.nrm.push(...f.dir);
          bucket.uv.push(...tileUV(b.tiles[f.slot], u, v));
          bucket.col.push(f.shade, f.shade, f.shade);
        }
        bucket.idx.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
      }
    }
    const { texture } = getAtlas();
    const toMesh = (bk, mat) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bk.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(bk.nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(bk.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(bk.col, 3));
      geo.setIndex(bk.idx);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    };
    return {
      opaque: toMesh(buckets.opaque, new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, alphaTest: 0.5, side: THREE.FrontSide })),
      water: toMesh(buckets.water, new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false })),
    };
  }
}

// Single block geometry with atlas UVs (for animated or instanced blocks).
const blockGeoCache = {};
export function blockGeometry(block) {
  const id = idOf(block);
  if (blockGeoCache[id]) return blockGeoCache[id];
  const b = BY_ID[id];
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const uv = geo.attributes.uv;
  const slots = [1, 1, 0, 2, 1, 1]; // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const vi = f * 4 + i;
    const [u, v] = tileUV(b.tiles[slots[f]], uv.getX(vi), uv.getY(vi));
    uv.setXY(vi, u, v);
  }
  geo.translate(0.5, 0.5, 0.5); // match voxel cell origin
  return (blockGeoCache[id] = geo);
}

// ---------- Terrain ----------
function valueNoise2D(seed) {
  const r = rng(seed);
  const perm = Array.from({ length: 512 }, () => r());
  const h = (x, z) => perm[((x * 73856093) ^ (z * 19349663)) & 511];
  const sm = (k) => k * k * (3 - 2 * k);
  return (x, z) => {
    const x0 = Math.floor(x), z0 = Math.floor(z), fx = sm(x - x0), fz = sm(z - z0);
    const a = h(x0, z0), b = h(x0 + 1, z0), c = h(x0, z0 + 1), d = h(x0 + 1, z0 + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

export function generateTerrain(world, { size = 64, seed = 1, base = 0, amp = 6, waterLevel = -1, trees = 0.012, preset = 'plains' } = {}) {
  const half = Math.floor(size / 2);
  if (preset === 'flat' || preset === 'void') {
    if (preset === 'flat') { world.fill([-half, -3, -half], [half, -2, half], 'dirt'); world.fill([-half, -1, -half], [half, -1, half], 'grass'); }
    return;
  }
  const n = valueNoise2D(seed);
  const r = rng('trees:' + seed);
  for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++) {
    let hgt = 0, f = 1 / 24, a = 1;
    for (let o = 0; o < 3; o++) { hgt += n(x * f, z * f) * a; f *= 2; a *= 0.5; }
    hgt = Math.round(base + (hgt / 1.75 - 0.5) * 2 * amp);
    if (preset === 'island') { const d = Math.hypot(x, z) / half; hgt = Math.round(hgt * (1 - d) + (1 - d * 1.6) * amp); }
    // Keep the middle flat for staging characters and camera moves.
    const center = clamp(1 - Math.hypot(x, z) / 10);
    hgt = Math.round(hgt * (1 - center) + base * center);
    const minY = Math.min(hgt - 4, waterLevel - 3);
    for (let y = minY; y <= hgt; y++) {
      const top = y === hgt;
      const beach = hgt <= waterLevel + 1;
      world.set(x, y, z, y < hgt - 3 ? 'stone' : top ? (beach ? 'sand' : hgt > base + amp * 0.8 ? 'snow' : 'grass') : beach ? 'sand' : 'dirt');
    }
    for (let y = hgt + 1; y <= waterLevel; y++) world.set(x, y, z, 'water');
    if (hgt > waterLevel + 1 && center === 0 && r() < trees) addTree(world, x, hgt + 1, z, r);
  }
}

export function addTree(world, x, y, z, r = rng(`${x},${z}`)) {
  const h = r.int(4, 6);
  for (let i = 0; i < h; i++) world.set(x, y + i, z, 'log');
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = h - 2; dy <= h; dy++) {
    if (Math.abs(dx) + Math.abs(dz) > (dy === h ? 2 : 3)) continue;
    if (!world.get(x + dx, y + dy, z + dz)) world.set(x + dx, y + dy, z + dz, 'leaves');
  }
  world.set(x, y + h + 1, z, 'leaves');
}

// ---------- Structures (return block lists so they can be static or animated) ----------
export const STRUCTURES = {
  house({ at = [0, 0, 0], w = 7, d = 6, h = 4 }) {
    const [ox, oy, oz] = at, out = [];
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push([ox + x, oy - 1, oz + z, 'cobble']);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
      const edgeX = x === 0 || x === w - 1, edgeZ = z === 0 || z === d - 1;
      if (!edgeX && !edgeZ) continue;
      const corner = edgeX && edgeZ;
      const door = z === d - 1 && x === Math.floor(w / 2) && y < 2;
      if (door) continue;
      const isWindow = !corner && y === 1 && (x % 2 === 0 || z % 2 === 0);
      out.push([ox + x, oy + y, oz + z, corner ? 'log' : isWindow ? 'glass' : 'planks']);
    }
    for (let s = 0; s <= Math.ceil(d / 2); s++) for (let x = -1; x <= w; x++) {
      out.push([ox + x, oy + h + s, oz + s - 1, 'bricks']);
      out.push([ox + x, oy + h + s, oz + d - s, 'bricks']);
    }
    return out;
  },
  tower({ at = [0, 0, 0], radius = 3, h = 12, block = 'cobble' }) {
    const [ox, oy, oz] = at, out = [];
    for (let y = 0; y < h; y++) for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) {
      const dd = Math.hypot(x, z);
      if (dd <= radius + 0.5 && dd >= radius - 0.5) out.push([ox + x, oy + y, oz + z, y % 4 === 2 && (x === 0 || z === 0) ? 'glass' : block]);
    }
    return out;
  },
  box({ from, to, block = 'stone', hollow = false }) {
    const out = [];
    const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
    const [y0, y1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
    const [z0, z1] = [Math.min(from[2], to[2]), Math.max(from[2], to[2])];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      if (hollow && x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) continue;
      out.push([x, y, z, block]);
    }
    return out;
  },
  sphere({ at = [0, 0, 0], radius = 5, block = 'gold', hollow = true }) {
    const out = [];
    for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++) for (let z = -radius; z <= radius; z++) {
      const dd = Math.hypot(x, y, z);
      if (dd <= radius + 0.5 && (!hollow || dd >= radius - 0.5)) out.push([at[0] + x, at[1] + y, at[2] + z, block]);
    }
    return out;
  },
  // Vertical pixel art in the x/y plane. rows[0] is the top row; palette maps characters to blocks.
  pixelArt({ at = [0, 0, 0], rows = [], palette = {} }) {
    const out = [];
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => { if (palette[ch]) out.push([at[0] + rx, at[1] + rows.length - 1 - ry, at[2], palette[ch]]); }));
    return out;
  },
};

// Animated build ("satisfying" self-building). One InstancedMesh per block type.
// Motion adapted (MIT) from artemnovitckii/claude-animation-skills (minecraft): each block falls 0.2 s from 2.4 blocks
// on an accelerating path while growing 0.5 -> 1 and un-spinning, then a 0.16 s hop of 0.2 blocks and a decaying
// squash 0.22*e^(-15v)*cos(36v) with 0.45x sideways bulge. Layers sweep around the build in a ring, each layer
// overlapping the previous by 0.04 s, with +-5 ms jitter.
// options: { start, rate (blocks/s), order: 'ring' | 'layers', slam: true (last block slams from 5.5 with a dust puff),
//            glow: 'glass' (that block type lights up in Minecraft-like steps 95 ms after the slam) }
export function animatedBuild(scene, blocks, { start = 0, rate = 40, order = 'ring', slam = false, glow = null, seed = 'build' } = {}) {
  const r = rng(seed);
  const list = blocks.map((b) => ({ p: b }));
  const cx = list.reduce((n, b) => n + b.p[0], 0) / Math.max(1, list.length) + 0.5;
  const cz = list.reduce((n, b) => n + b.p[2], 0) / Math.max(1, list.length) + 0.5;
  let sorted;
  if (order === 'ring') {
    const layers = {};
    for (const b of list) (layers[b.p[1]] ||= []).push(b);
    const ys = Object.keys(layers).map(Number).sort((x, y) => x - y);
    sorted = [];
    let tCursor = start;
    ys.forEach((y, li) => {
      const L = layers[y];
      const a0 = li * 0.6;
      if (li === 0 && L.length > 12) L.sort((m, n) => Math.hypot(m.p[0] + 0.5 - cx, m.p[2] + 0.5 - cz) - Math.hypot(n.p[0] + 0.5 - cx, n.p[2] + 0.5 - cz));
      else L.sort((m, n) => ((Math.atan2(m.p[2] + 0.5 - cz, m.p[0] + 0.5 - cx) - a0 + 20 * Math.PI) % (2 * Math.PI)) - ((Math.atan2(n.p[2] + 0.5 - cz, n.p[0] + 0.5 - cx) - a0 + 20 * Math.PI) % (2 * Math.PI)));
      L.forEach((b, i) => { b.at = tCursor + i / rate + r.range(-0.005, 0.005); sorted.push(b); });
      tCursor += Math.max(0, L.length / rate - 0.04);
    });
  } else {
    sorted = [...list].sort((m, n) => m.p[1] - n.p[1] || m.p[0] - n.p[0] || m.p[2] - n.p[2]);
    sorted.forEach((b, i) => { b.at = start + i / rate + r.range(-0.005, 0.005); });
  }
  const slamItem = slam && sorted.length ? sorted[sorted.length - 1] : null;
  if (slamItem) slamItem.at += 0.25; // a beat of anticipation before the final block
  sorted.forEach((b) => { b.spin = r.range(-0.45, 0.45); b.h0 = b === slamItem ? 5.5 : 2.4; b.sq = b === slamItem ? 0.4 : 0.22; });
  const D = 0.2;
  const slamTime = slamItem ? slamItem.at + D : null;

  const groups = {};
  for (const b of sorted) (groups[idOf(b.p[3])] ||= []).push(b);
  const { texture } = getAtlas();
  const dummy = new THREE.Object3D();
  const meshes = Object.entries(groups).map(([id, items]) => {
    const bl = BY_ID[id];
    const mat = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5, transparent: !!bl.transparent, opacity: bl.transparent ? 0.72 : 1 });
    if (glow && bl.name === glow) { mat.emissive = new THREE.Color('#FFB347'); mat.emissiveIntensity = 0; }
    const geo = blockGeometry(Number(id)).clone();
    geo.translate(-0.5, 0, -0.5); // pivot at the bottom center so squash keeps the block on the ground
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.frustumCulled = false; // instances move after the first frame; a stale bounding sphere would cull them
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesh, items, mat, glows: !!(glow && bl.name === glow) };
  });
  const dust = slamItem ? dustPuff(scene, { at: [slamItem.p[0] + 0.5, slamItem.p[1], slamItem.p[2] + 0.5], t0: slamTime, seed: seed + ':dust' }) : null;

  return {
    endTime: (slamTime ?? (sorted.at(-1)?.at ?? start) + D) + 0.3,
    slamTime,
    update(t) {
      for (const { mesh, items, mat, glows } of meshes) {
        items.forEach((it, i) => {
          const dt = t - it.at;
          let y = 0, sxz = 1, sy = 1, rot = 0, scale = 1;
          if (dt < 0) { scale = 0.0001; y = -100; }
          else if (dt < D) {
            const u = dt / D;
            y = it.h0 * (1 - u * u);
            scale = 0.5 + 0.5 * u;
            rot = it.spin * (1 - u);
          } else {
            const v = dt - D;
            if (v < 0.16) y = 0.2 * Math.sin((v / 0.16) * Math.PI) * (it.h0 > 3 ? 0.5 : 1);
            const sq = it.sq * Math.exp(-15 * v) * Math.cos(36 * v);
            sy = 1 - sq; sxz = 1 + 0.45 * sq;
          }
          dummy.position.set(it.p[0] + 0.5, it.p[1] + y, it.p[2] + 0.5);
          dummy.rotation.set(0, rot, rot * 0.5);
          dummy.scale.set(sxz * scale, sy * scale, sxz * scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (glows && slamTime !== null) {
          const g = t - (slamTime + 0.095);
          mat.emissiveIntensity = g < 0 ? 0 : g < 0.04 ? 0.35 : g < 0.08 ? 0.7 : 1.0 + Math.sin(t * 23) * 0.04;
        }
      }
      dust?.update(t);
    },
  };
}

// Cube dust puff (block landings, slams, footsteps). 36 grey cubes, 0.5-0.85 s life, radial spread slowing
// exponentially (k = 5), small upward kick, gravity 2.6, shrinking with (age/life)^1.8.
export function dustPuff(scene, { at = [0, 0, 0], t0 = 0, count = 36, spread = 3.2, seed = 'dust' } = {}) {
  const r = rng(seed);
  const greys = ['#BDBDBD', '#9E9E9E', '#E0E0E0', '#8D8D8D'];
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshLambertMaterial({ color: '#ffffff' }), count);
  mesh.frustumCulled = false;
  const parts = Array.from({ length: count }, (_, i) => {
    const a = r.range(0, Math.PI * 2);
    mesh.setColorAt(i, new THREE.Color(greys[i % greys.length]));
    return { dx: Math.cos(a), dz: Math.sin(a), sp: r.range(0.6, 1) * spread, up: r.range(0.6, 1.6), life: r.range(0.5, 0.85), s: r.range(0.6, 1.3) };
  });
  mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  const dummy = new THREE.Object3D();
  return {
    update(t) {
      const age = t - t0;
      parts.forEach((p, i) => {
        if (age < 0 || age > p.life) { dummy.position.set(0, -100, 0); dummy.scale.setScalar(0.0001); }
        else {
          const out = (p.sp / 5) * (1 - Math.exp(-5 * age));
          dummy.position.set(at[0] + p.dx * out, at[1] + 0.15 + p.up * age - 1.3 * age * age, at[2] + p.dz * out);
          dummy.scale.setScalar(p.s * (1 - Math.pow(age / p.life, 1.8)));
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Debris burst (explosions, block breaking). Deterministic ballistic motion.
export function debrisBurst(scene, { at = [0, 0, 0], block = 'dirt', count = 40, t0 = 0, power = 8, seed = 'boom' } = {}) {
  const r = rng(seed);
  const geo = blockGeometry(block).clone();
  geo.translate(-0.5, -0.5, -0.5); geo.scale(0.35, 0.35, 0.35);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: getAtlas().texture }), count);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const parts = Array.from({ length: count }, () => ({ v: [r.range(-1, 1) * power, r.range(0.5, 1.5) * power, r.range(-1, 1) * power], spin: r.range(3, 10) }));
  const dummy = new THREE.Object3D();
  scene.add(mesh);
  return {
    update(t) {
      const dt = t - t0;
      parts.forEach((p, i) => {
        if (dt < 0 || dt > 3) { dummy.scale.setScalar(0.0001); dummy.position.set(0, -100, 0); }
        else {
          dummy.position.set(at[0] + p.v[0] * dt, Math.max(at[1] - 5, at[1] + p.v[1] * dt - 12 * dt * dt), at[2] + p.v[2] * dt);
          dummy.rotation.set(p.spin * dt, p.spin * dt * 0.7, 0);
          dummy.scale.setScalar(clamp(1.5 - dt / 2, 0.0001, 1));
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- Sky, light, clouds ----------
const SKY = { day: ['#7FB4FF', '#C9E2FF', 1.0], sunset: ['#3A2A6B', '#FF9A6B', 0.75], night: ['#050816', '#101A3A', 0.3] };
function setupSky(scene, kind) {
  const [top, horizon, k] = SKY[kind] || SKY.day;
  const c = document.createElement('canvas'); c.width = 2; c.height = 256;
  const g = c.getContext('2d'); const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top); grad.addColorStop(1, horizon); g.fillStyle = grad; g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
  scene.fog = new THREE.Fog(horizon, 40, 110);
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a4a3a', 1.2 * k));
  const sun = new THREE.DirectionalLight('#fff6e0', 2.2 * k);
  sun.position.set(30, 50, 18); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 150 });
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);
}

function clouds(scene, seed) {
  const r = rng('clouds:' + seed);
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
  const group = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(r.int(8, 18), 1.5, r.int(5, 10)), mat);
    m.position.set(r.range(-80, 80), 38 + r.range(0, 4), r.range(-80, 80));
    group.add(m);
  }
  scene.add(group);
  return (t) => { group.position.x = ((t * 0.8 + 80) % 160) - 80; };
}

// ---------- Episode contract ----------
// options: { preset: 'plains'|'island'|'flat'|'void', size, seed, amp, waterLevel, trees, sky,
//   structures: [{ type, ...params, animate: true, startBeat, startOffset, start, rate, order, slam, glow }],
//   blocks: [{ at: [x,y,z], block: 'gold' }], debris: [{ at, block, count, beat, offset, power }] }
export async function buildWorld(scene, options = {}, ctx = { beats: [], beatTime: (x) => x.t ?? 0 }) {
  const updaters = [];
  const events = [];
  setupSky(scene, options.sky || 'day');
  if (options.clouds !== false) updaters.push(clouds(scene, options.seed ?? 1));
  const world = new VoxelWorld();
  generateTerrain(world, { preset: options.preset || 'plains', size: options.size ?? 64, seed: options.seed ?? 1, amp: options.amp ?? 6, waterLevel: options.waterLevel ?? -1, trees: options.trees ?? 0.012 });
  for (const b of options.blocks || []) world.set(...b.at, b.block);
  for (const s of options.structures || []) {
    const make = STRUCTURES[s.type];
    if (!make) { console.warn('Unknown structure', s.type); continue; }
    const blocks = make(s);
    if (s.animate) {
      const start = s.startBeat !== undefined ? ctx.beatTime({ beat: s.startBeat, offset: s.startOffset ?? 0 }) : (s.start ?? 0);
      const anim = animatedBuild(scene, blocks, { start, rate: s.rate ?? 40, order: s.order ?? 'ring', slam: !!s.slam, glow: s.glow ?? null, seed: `${s.type}:${start}` });
      updaters.push(anim.update);
      events.push({ type: 'build', structure: s.type, start, end: anim.endTime, slam: anim.slamTime });
      console.log(`[world] ${s.type} build ${start.toFixed(2)}s -> ${anim.endTime.toFixed(2)}s${anim.slamTime ? `, slam at ${anim.slamTime.toFixed(2)}s (add a camera kick + SFX there)` : ''}`);
    } else for (const [x, y, z, blk] of blocks) world.set(x, y, z, blk);
  }
  for (const d of options.debris || []) {
    const t0 = d.beat !== undefined ? ctx.beatTime({ beat: d.beat, offset: d.offset ?? 0 }) : (d.t ?? 0);
    updaters.push(debrisBurst(scene, { ...d, t0 }).update);
  }
  const { opaque, water } = world.buildMeshes();
  scene.add(opaque, water);
  return {
    world,
    events,
    groundY: (x, z) => { const y = world.topY(Math.floor(x), Math.floor(z)); return Number.isFinite(y) ? y + 1 : 0; },
    update(t, camera) { for (const u of updaters) u(t, camera); },
  };
}
