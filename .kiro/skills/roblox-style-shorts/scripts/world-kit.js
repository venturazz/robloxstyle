// world-kit.js: Roblox-style worlds for three.js shorts (studded baseplates, plastic/neon parts, obbies, props).
// Contract used by the episode template: buildWorld(scene, worldOptions, { beats, beatTime }) -> { update(t, camera) }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rng, ease, clamp } from './shot-kit.js';

// ---------- Materials ----------
const studTexCache = {};
function studTexture(color) {
  if (studTexCache[color]) return studTexCache[color];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.10)'; g.beginPath(); g.arc(33, 34, 17, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(31, 31, 16, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  return (studTexCache[color] = tex);
}

export function material(kind = 'plastic', color = '#A3A2A5') {
  switch (kind) {
    case 'neon': return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.4 });
    case 'metal': return new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness: 0.25 });
    case 'gold': return new THREE.MeshStandardMaterial({ color: '#FFC107', metalness: 0.85, roughness: 0.25, emissive: '#5a3d00', emissiveIntensity: 0.4 });
    case 'glass': return new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.35, roughness: 0.05, transmission: 0.6 });
    case 'wood': return new THREE.MeshStandardMaterial({ color: color === '#A3A2A5' ? '#8D6E63' : color, roughness: 0.9 });
    case 'lava': return new THREE.MeshStandardMaterial({ color: '#FF3D00', emissive: '#FF3D00', emissiveIntensity: 1.6, roughness: 0.6 });
    default: return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0 });
  }
}

// A Roblox-like part. size in studs, at = center position.
export function part({ size = [4, 1, 4], at = [0, 0.5, 0], color = '#A3A2A5', kind = 'plastic', rotY = 0, studs = false } = {}) {
  const mat = material(kind, color);
  if (studs && kind === 'plastic') { mat.map = studTexture(color); mat.color.set('#ffffff'); mat.map = mat.map.clone(); mat.map.repeat.set(size[0] / 2, size[2] / 2); mat.map.needsUpdate = true; }
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...at); m.rotation.y = rotY;
  m.castShadow = kind !== 'glass'; m.receiveShadow = true;
  return m;
}

export function textSign(text, { width = 6, height = 2, bg = '#1D3557', fg = '#FFFFFF', font = 'bold 120px Arial Black, sans-serif' } = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * (height / width));
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2, c.width * 0.92);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.2), [material('plastic', bg), material('plastic', bg), material('plastic', bg), material('plastic', bg), new THREE.MeshStandardMaterial({ map: tex }), material('plastic', bg)]);
  m.castShadow = true;
  return m;
}

// ---------- GLB helpers (Kenney, Quaternius, KayKit CC0 assets) ----------
const gltfCache = {};
export async function loadGLB(url) {
  if (!gltfCache[url]) gltfCache[url] = new GLTFLoader().loadAsync(url);
  const gltf = await gltfCache[url];
  const object = SkeletonUtils.clone(gltf.scene);
  object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { object, animations: gltf.animations };
}

// Deterministic clip playback: call every frame with absolute time.
export function createClipPlayer(object, animations) {
  const mixer = new THREE.AnimationMixer(object);
  const actions = Object.fromEntries(animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  let current = null;
  return {
    names: Object.keys(actions),
    play(name, localT) {
      const a = actions[name];
      if (!a) return;
      if (current !== a) { mixer.stopAllAction(); a.play(); current = a; }
      mixer.setTime(localT);
    },
  };
}

// ---------- Sky and light ----------
const SKIES = {
  day: ['#4FA3FF', '#BFE3FF', '#ffffff', 1.0],
  sunset: ['#2B1B5A', '#FF7E5F', '#FFD3A5', 0.8],
  night: ['#03030F', '#14143A', '#8FA6FF', 0.35],
  void: ['#7EC8FF', '#E6F6FF', '#ffffff', 1.0],
};
function skyTexture([top, mid]) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, top); grad.addColorStop(0.75, mid); grad.addColorStop(1, mid);
  g.fillStyle = grad; g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addLights(scene, sky) {
  const s = SKIES[sky] || SKIES.day;
  scene.background = skyTexture(s);
  scene.fog = new THREE.Fog(s[1], 60, 220);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6b7a5a', 1.1 * s[3]));
  const sun = new THREE.DirectionalLight(s[2], 2.4 * s[3]);
  sun.position.set(25, 45, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 140 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  return sun;
}

// ---------- Props ----------
function house({ at = [0, 0], color = '#E9C46A', rotY = 0 }) {
  const g = new THREE.Group();
  g.add(part({ size: [8, 6, 7], at: [0, 3, 0], color }));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.2, 3.2, 4, 1), material('plastic', '#B23A48'));
  roof.position.y = 7.6; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.85); roof.castShadow = true; g.add(roof);
  g.add(part({ size: [1.8, 3.4, 0.2], at: [0, 1.7, 3.55], color: '#6D4C41' }));
  for (const x of [-2.6, 2.6]) g.add(part({ size: [1.6, 1.6, 0.2], at: [x, 3.6, 3.55], color: '#BFE3FF', kind: 'glass' }));
  g.position.set(at[0], 0, at[1]); g.rotation.y = rotY;
  return g;
}

function tree({ at = [0, 0], seed = at.join(',') }) {
  const r = rng(seed);
  const g = new THREE.Group();
  const h = r.range(3, 5);
  g.add(part({ size: [1, h, 1], at: [0, h / 2, 0], color: '#6D4C41', kind: 'wood' }));
  const leaf = r.pick(['#2E7D32', '#388E3C', '#43A047']);
  for (let i = 0; i < 4; i++) g.add(part({ size: [r.range(2.6, 3.6), r.range(1.6, 2.4), r.range(2.6, 3.6)], at: [r.range(-0.6, 0.6), h + i * 0.8, r.range(-0.6, 0.6)], color: leaf }));
  g.position.set(at[0], 0, at[1]);
  return g;
}

function spawn({ at = [0, 0] }) {
  const g = new THREE.Group();
  g.add(part({ size: [6, 0.4, 6], at: [0, 0.2, 0], color: '#9E9E9E', studs: true }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.0, 32), material('plastic', '#E0E0E0'));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.42; g.add(ring);
  g.position.set(at[0], 0, at[1]);
  return g;
}

// Door that swings open at a beat. Faces +z by default.
function door(opts, ctx, updaters) {
  const { at = [0, 0], color = '#FFC107', rotY = 0 } = opts;
  const g = new THREE.Group();
  const frameMat = opts.color === '#FFC107' || opts.kind === 'gold' ? material('gold') : material('plastic', color);
  g.add(part({ size: [0.6, 7, 0.8], at: [-2.3, 3.5, 0] }), part({ size: [0.6, 7, 0.8], at: [2.3, 3.5, 0] }), part({ size: [5.2, 0.6, 0.8], at: [0, 7.1, 0] }));
  g.children.forEach((m) => (m.material = frameMat));
  const hinge = new THREE.Group(); hinge.position.set(-2, 0, 0); g.add(hinge);
  const panel = part({ size: [4, 6.8, 0.3], at: [2, 3.4, 0] }); panel.material = frameMat; hinge.add(panel);
  const glow = new THREE.PointLight('#FFE082', 0, 18, 1.5); glow.position.set(0, 3.5, -1.5); g.add(glow);
  g.position.set(at[0], 0, at[1]); g.rotation.y = rotY;
  const openAt = opts.openBeat !== undefined ? ctx.beatTime({ beat: opts.openBeat, offset: opts.openOffset ?? 0 }) : opts.openT;
  if (openAt !== undefined) updaters.push((t) => {
    const k = ease.outBack(clamp((t - openAt) / 0.9));
    hinge.rotation.y = -1.9 * k;
    glow.intensity = 60 * clamp((t - openAt) / 0.6);
  });
  return g;
}

// Pile of coins that rains in at a beat (InstancedMesh, deterministic).
function coins(opts, ctx, updaters) {
  const { at = [0, 0], count = 120, radius = 2.8, seed = 'coins' } = opts;
  const r = rng(seed);
  const geo = new THREE.CylinderGeometry(0.35, 0.35, 0.08, 20);
  const mesh = new THREE.InstancedMesh(geo, material('gold'), count);
  mesh.frustumCulled = false; // coins start hidden far below; keep them from being culled later
  mesh.castShadow = true;
  const items = Array.from({ length: count }, (_, i) => {
    const a = r.range(0, Math.PI * 2), d = Math.sqrt(r()) * radius;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: 0.05 + (radius - d) * 0.45 + r.range(0, 0.3), delay: (i / count) * 1.2, rx: r.range(-0.5, 0.5), spin: r.range(2, 6) };
  });
  const appearAt = opts.appearBeat !== undefined ? ctx.beatTime({ beat: opts.appearBeat, offset: opts.appearOffset ?? 0 }) : (opts.appearT ?? 0);
  const dummy = new THREE.Object3D();
  updaters.push((t) => {
    items.forEach((c, i) => {
      const k = clamp((t - appearAt - c.delay) / 0.7);
      dummy.position.set(c.x, k <= 0 ? -50 : c.y + (1 - ease.outBounce(k)) * 9, c.z);
      dummy.rotation.set(c.rx + (1 - k) * c.spin * 3, (1 - k) * c.spin, 0);
      dummy.scale.setScalar(k <= 0 ? 0.0001 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  const g = new THREE.Group(); g.add(mesh); g.position.set(at[0], 0, at[1]);
  return g;
}

// Obby: a line of floating platforms with optional kill bricks.
function obby(opts) {
  const { from = [0, 4, 0], dir = [0, 0, -1], count = 10, gap = 5, seed = 'obby', colors = ['#FF006E', '#3A86FF', '#FFBE0B', '#06D6A0', '#8338EC'] } = opts;
  const r = rng(seed);
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const x = from[0] + dir[0] * gap * i + r.range(-1.5, 1.5);
    const y = from[1] + Math.sin(i * 0.9) * 1.2;
    const z = from[2] + dir[2] * gap * i;
    const kill = opts.killEvery && i > 0 && i % opts.killEvery === 0;
    g.add(part({ size: kill ? [3, 0.6, 3] : [r.range(2.5, 4), 1, r.range(2.5, 4)], at: [x, y, z], color: kill ? '#FF1744' : colors[i % colors.length], kind: kill ? 'neon' : 'plastic', studs: !kill }));
  }
  return g;
}

function lavaFloor(opts, ctx, updaters) {
  const { size = 200, y = 0 } = opts;
  const mat = material('lava');
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  updaters.push((t) => { mat.emissiveIntensity = 1.4 + Math.sin(t * 3) * 0.35; });
  return m;
}

const PROPS = {
  house, tree, spawn, door, coins, obby, lava: lavaFloor,
  part: (o) => part({ ...o, at: o.at3 || [o.at?.[0] ?? 0, (o.size?.[1] ?? 1) / 2 + (o.y ?? 0), o.at?.[1] ?? 0] }),
  sign: (o) => { const s = textSign(o.text || 'SIGN', o); s.position.set(o.at?.[0] ?? 0, o.y ?? 4, o.at?.[1] ?? 0); s.rotation.y = o.rotY ?? 0; return s; },
};

// ---------- World presets ----------
export async function buildWorld(scene, options = {}, ctx = { beats: [], beatTime: (x) => x.t ?? 0 }) {
  const updaters = [];
  addLights(scene, options.sky || (options.preset === 'obby' ? 'void' : 'day'));
  const preset = options.preset || 'baseplate';
  if (preset === 'baseplate' || preset === 'grass') {
    const color = preset === 'grass' ? '#4CAF50' : (options.groundColor || '#A3A2A5');
    scene.add(part({ size: [512, 2, 512], at: [0, -1, 0], color, studs: true }));
  } else if (preset === 'obby') {
    scene.add(part({ size: [12, 1, 12], at: [0, -0.5, 0], color: '#9E9E9E', studs: true }));
  } else if (preset === 'lava') {
    scene.add(lavaFloor({ y: -0.2 }, ctx, updaters));
    scene.add(part({ size: [10, 1, 10], at: [0, -0.5, 0], color: '#9E9E9E', studs: true }));
  }
  for (const p of options.props || []) {
    const make = PROPS[p.type];
    if (!make) { console.warn('Unknown prop type', p.type); continue; }
    const obj = make(p, ctx, updaters);
    if (p.rotY !== undefined && p.type !== 'house' && p.type !== 'door' && p.type !== 'sign') obj.rotation.y = p.rotY;
    scene.add(obj);
  }
  for (const m of options.models || []) {
    // { "url": "../../assets/models/kenney/car.glb", "at": [x, y, z], "scale": 1, "rotY": 0 }
    const { object } = await loadGLB(m.url);
    object.position.set(...(m.at || [0, 0, 0])); object.scale.setScalar(m.scale ?? 1); object.rotation.y = m.rotY ?? 0;
    scene.add(object);
  }
  return { update(t, camera) { for (const u of updaters) u(t, camera); } };
}
