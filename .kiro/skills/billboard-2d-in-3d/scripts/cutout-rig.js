// cutout-rig.js: paper-cutout 2D characters (separate body-part images with pivots) inside a 3D scene.
// Smooth animation from very few drawings: one image per body part, rotated at joints, like South Park or Paper Mario.
//
// Part images can be PNG, SVG (give the <svg> explicit width/height), or drawn in code with `draw(ctx, w, h)`.
// Coordinates are in pixels with y up. `pivot` is the joint inside the image, normalized (0,0 = bottom-left).
// `at` is where this part's pivot sits in the parent's space, measured from the parent's pivot.
//
//   const rig = await createCutoutRig({ pxToWorld: 0.01, parts: [
//     { name: 'torso', src: 'torso.svg', size: [120, 170], pivot: [0.5, 0.1], at: [0, 150] },
//     { name: 'head', src: 'head.svg', size: [150, 150], pivot: [0.5, 0.08], parent: 'torso', at: [0, 160], z: 2 },
//     { name: 'mouth', frames: ['mouth_closed.svg', 'mouth_open.svg'], size: [40, 24], pivot: [0.5, 0.5], parent: 'head', at: [0, 40], z: 3 },
//     { name: 'armL', src: 'arm.svg', size: [40, 120], pivot: [0.5, 0.92], parent: 'torso', at: [55, 150], z: -1 },
//     ...
//   ]});
//   scene.add(rig.root);
//   rig.pose(CYCLES.walk(t));  rig.setFrame('mouth', talkFrame(words, t));
import * as THREE from 'three';
import { billboardY } from './sprite-actor.js';
import { hitEnvelope } from './shot-kit.js';
import { NOINK } from './post-kit.js';

const loader = new THREE.TextureLoader();

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function loadTex(src, size) {
  if (typeof src === 'function') return canvasTex(size[0], size[1], src);
  const t = await loader.loadAsync(src);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export async function createCutoutRig({ parts, pxToWorld = 0.01, lit = true, billboard = true, castShadow = true } = {}) {
  const root = new THREE.Group();
  const joints = {}, meshes = {}, frames = {}, rest = {};
  const Mat = lit ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial;

  for (const p of parts) {
    const [w, h] = p.size;
    const sources = p.frames || [p.draw || p.src];
    frames[p.name] = await Promise.all(sources.map((s) => loadTex(s, p.size)));
    const mat = new Mat({ map: frames[p.name][0], alphaTest: 0.5, side: THREE.DoubleSide, ...(lit ? { roughness: 1 } : {}) });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * pxToWorld, h * pxToWorld), mat);
    mesh.position.set((0.5 - p.pivot[0]) * w * pxToWorld, (0.5 - p.pivot[1]) * h * pxToWorld, 0);
    mesh.castShadow = castShadow;
    mesh.layers.set(NOINK);
    if (castShadow) mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.5 });
    const joint = new THREE.Group();
    joint.name = p.name;
    joint.add(mesh);
    const at = p.at || [0, 0];
    // z only orders layers; keep the offsets tiny so the character still reads as flat paper.
    joint.position.set(at[0] * pxToWorld, at[1] * pxToWorld, (p.z || 0) * 0.004);
    mesh.renderOrder = p.z || 0;
    (p.parent ? joints[p.parent] : root).add(joint);
    joints[p.name] = joint; meshes[p.name] = mesh;
    rest[p.name] = { x: joint.position.x, y: joint.position.y, rot: p.rot || 0 };
    joint.rotation.z = rest[p.name].rot;
  }

  const body = new THREE.Group();
  body.add(...root.children);
  root.add(body);

  return {
    root, body, joints, meshes,
    // pose: { partName: rotationRadians | { rot, dx, dy, sx, sy } , _root: { y, rot, sx, sy } }
    pose(p = {}) {
      for (const [name, j] of Object.entries(joints)) {
        const v = p[name];
        const r = rest[name];
        const o = typeof v === 'number' ? { rot: v } : (v || {});
        j.rotation.z = r.rot + (o.rot || 0);
        j.position.x = r.x + (o.dx || 0) * pxToWorld;
        j.position.y = r.y + (o.dy || 0) * pxToWorld;
        j.scale.set(o.sx ?? 1, o.sy ?? 1, 1);
      }
      const b = p._root || {};
      body.position.y = (b.y || 0) * pxToWorld;
      body.rotation.z = b.rot || 0;
      body.scale.set((b.flip ? -1 : 1) * (b.sx ?? 1), b.sy ?? 1, 1);
    },
    setFrame(name, i) {
      const list = frames[name];
      if (!list) return;
      const tex = list[Math.max(0, Math.min(list.length - 1, i))];
      const m = meshes[name];
      if (m.material.map !== tex) {
        m.material.map = tex; m.material.needsUpdate = true;
        if (m.customDepthMaterial) { m.customDepthMaterial.map = tex; m.customDepthMaterial.needsUpdate = true; }
      }
    },
    update(camera) { camera.layers.enable(NOINK); if (billboard) billboardY(root, camera); },
  };
}

// Procedural cycles for a rig with parts named torso, head, armL, armR, legL, legR (rename via the map argument).
export const CYCLES = {
  idle: (t) => ({ torso: Math.sin(t * 2) * 0.02, head: Math.sin(t * 1.3) * 0.04, armL: 0.05 + Math.sin(t * 2) * 0.03, armR: -0.05 - Math.sin(t * 2) * 0.03, _root: { sy: 1 + Math.sin(t * 2) * 0.01 } }),
  walk: (t, speed = 1) => {
    const ph = t * Math.PI * 2 * 1.8 * speed, s = Math.sin(ph);
    return { legL: s * 0.5, legR: -s * 0.5, armL: -s * 0.45, armR: s * 0.45, torso: -0.05, head: Math.sin(ph * 2) * 0.03, _root: { y: Math.abs(Math.cos(ph)) * 12 } };
  },
  run: (t) => {
    const ph = t * Math.PI * 2 * 2.8, s = Math.sin(ph);
    return { legL: s * 0.9, legR: -s * 0.9, armL: -s * 0.9, armR: s * 0.9, torso: -0.18, head: 0.08, _root: { y: Math.abs(Math.cos(ph)) * 22 } };
  },
  jump: (t) => {
    const k = (t % 1) / 1, air = Math.max(0, Math.sin(Math.min(1, k / 0.8) * Math.PI));
    return { armL: 2.4 * air, armR: -2.4 * air, legL: 0.4 * air, legR: -0.3 * air, _root: { y: air * 160, sy: 1 + air * 0.08, sx: 1 - air * 0.06 } };
  },
  talk: (t) => ({ head: Math.sin(t * 7) * 0.05, armR: -0.4 + Math.sin(t * 3) * 0.25, torso: Math.sin(t * 3.5) * 0.02 }),
  wave: (t) => ({ ...CYCLES.idle(t), armR: -2.5 + Math.sin(t * 10) * 0.35 }),
  shocked: (t) => ({ armL: 2.2, armR: -2.2, head: 0, _root: { sy: 1.06 + Math.sin(t * 40) * 0.01, sx: 0.95 } }),
};

// Pose-to-pose change landing on a word at tHit: hold, 4-frame anticipation, overshoot, settle.
// Interpolates two pose objects (numbers or { rot, dx, dy, sx, sy } per part, plus _root).
export function hitBlend(a, b, t, tHit, envelope = {}) {
  const k = hitEnvelope(t - tHit, envelope);
  const val = (v) => (typeof v === 'number' ? { rot: v } : v || {});
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = val(a[key]), vb = val(b[key]), o = {};
    for (const f of new Set([...Object.keys(va), ...Object.keys(vb)])) {
      const def = f === 'sx' || f === 'sy' ? 1 : 0;
      const x = typeof va[f] === 'number' ? va[f] : def, y = typeof vb[f] === 'number' ? vb[f] : def;
      o[f] = typeof (vb[f] ?? va[f]) === 'boolean' ? (k >= 0.5 ? vb[f] : va[f]) : x + (y - x) * k;
    }
    out[key] = o;
  }
  return out;
}

// Acting rules for cutouts (measured in community studies, see references/sources.md): 2-3 pose keys per second,
// leans up to ~28 degrees, a head nod on each word onset (talkFrame + CYCLES.talk), listeners mirror the speaker
// 2-3 frames later, nobody ever frozen, and very little squash and stretch.

// Mouth frame from words.json: open on active words, alternating fast for a cheap lip-flap.
export function talkFrame(words, t) {
  const w = words.find((x) => t >= x.s && t <= x.e);
  if (!w) return 0;
  return Math.floor((t - w.s) * 12) % 2 === 0 ? 1 : 0;
}
