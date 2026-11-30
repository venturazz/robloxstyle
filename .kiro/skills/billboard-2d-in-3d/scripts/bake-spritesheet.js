// bake-spritesheet.js: turn an animated 3D model (Mixamo, Quaternius, Kenney, VRoid GLB) into a 2D sprite sheet.
// This is the "pre-rendered sprite" technique: consistent, free, any number of directions, optional pixel-art look.
//
// Output layout: one row per view direction, one column per frame.
// Row 0 = facing the camera, then the character turns left by 360/directions per row.
// That matches SpriteActor's direction convention, so: clips: { walk: { sheet, row: 0, frames, fps } }.
//
// Browser usage (serve over http, open bake.html that imports this module):
//   const { object, animations } = await loadGLB('../../assets/models/hero.glb');
//   const { canvas, meta } = await bakeSpriteSheet({ object, animations, clip: 'Walk', frames: 8, directions: 8, cell: 256, pixelScale: 4 });
//   downloadCanvas(canvas, 'hero_walk.png'); downloadJSON(meta, 'hero_walk.json');
//
// Headless: add window.__ready and expose the PNG as a data URL, then fetch it with Puppeteer
// (page.evaluate(() => window.__sheetDataURL)).
import * as THREE from 'three';

export async function bakeSpriteSheet({
  object, animations = [], clip, frames = 8, directions = 8, cell = 256,
  elevation = 0.35,           // camera pitch in radians (0 = side view, 0.6 = top-down-ish)
  pixelScale = 1,             // >1 renders smaller and upscales with nearest-neighbour for pixel art
  outline = 0,                // outline thickness in output pixels (0 = none)
  outlineColor = '#000000',
  padding = 0.12,
  light = { ambient: 1.4, key: 2.2 },
  toon = false,               // swap materials to MeshToonMaterial for a flatter, drawn look
} = {}) {
  const renderSize = Math.max(16, Math.round(cell / pixelScale));
  const renderer = new THREE.WebGLRenderer({ antialias: pixelScale === 1, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(renderSize, renderSize, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight('#ffffff', light.ambient));
  const key = new THREE.DirectionalLight('#ffffff', light.key);
  key.position.set(2, 4, 3);
  scene.add(key);

  const holder = new THREE.Group();
  holder.add(object);
  scene.add(holder);
  if (toon) object.traverse((o) => {
    if (o.isMesh && !Array.isArray(o.material)) {
      const old = o.material;
      o.material = new THREE.MeshToonMaterial({ color: old.color, map: old.map || null });
    }
  });

  const mixer = new THREE.AnimationMixer(object);
  const anim = clip ? animations.find((a) => a.name === clip) : animations[0];
  if (clip && !anim) throw new Error(`Clip "${clip}" not found. Available: ${animations.map((a) => a.name).join(', ')}`);
  const duration = anim ? anim.duration : 1;
  if (anim) mixer.clipAction(anim).play();

  // Fit a fixed frame around every sampled pose of every direction, so sprites never jitter between frames.
  const box = new THREE.Box3();
  for (let d = 0; d < directions; d++) {
    holder.rotation.y = (d / directions) * Math.PI * 2;
    for (let f = 0; f < frames; f++) {
      mixer.setTime((f / frames) * duration);
      holder.updateMatrixWorld(true);
      box.union(new THREE.Box3().setFromObject(holder, true));
    }
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const half = (Math.max(size.x, size.y, size.z) / 2) * (1 + padding);

  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, half * 20);
  const dist = half * 6;
  cam.position.set(center.x, center.y + Math.sin(elevation) * dist, center.z + Math.cos(elevation) * dist);
  cam.lookAt(center);

  const sheet = document.createElement('canvas');
  sheet.width = cell * frames; sheet.height = cell * directions;
  const g = sheet.getContext('2d');
  g.imageSmoothingEnabled = pixelScale === 1;

  const cellCanvas = document.createElement('canvas');
  cellCanvas.width = cellCanvas.height = cell;
  const cg = cellCanvas.getContext('2d');

  for (let d = 0; d < directions; d++) {
    holder.rotation.y = (d / directions) * Math.PI * 2;
    for (let f = 0; f < frames; f++) {
      mixer.setTime((f / frames) * duration);
      renderer.render(scene, cam);
      cg.clearRect(0, 0, cell, cell);
      cg.imageSmoothingEnabled = pixelScale === 1;
      cg.drawImage(renderer.domElement, 0, 0, cell, cell);
      if (outline > 0) drawOutline(g, cellCanvas, f * cell, d * cell, outline, outlineColor);
      g.drawImage(cellCanvas, f * cell, d * cell);
    }
  }
  renderer.dispose();
  const meta = { cols: frames, rows: directions, cell, fps: Math.round(frames / duration) || 12, clip: anim?.name ?? null, directions };
  return { canvas: sheet, meta };
}

// Silhouette outline: stamp a tinted copy of the sprite in a ring of offsets behind it.
function drawOutline(g, src, x, y, px, color) {
  const tint = document.createElement('canvas');
  tint.width = src.width; tint.height = src.height;
  const tg = tint.getContext('2d');
  tg.drawImage(src, 0, 0);
  tg.globalCompositeOperation = 'source-in';
  tg.fillStyle = color; tg.fillRect(0, 0, tint.width, tint.height);
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    g.drawImage(tint, x + Math.round(Math.cos(ang) * px), y + Math.round(Math.sin(ang) * px));
  }
}

export function downloadCanvas(canvas, name = 'sheet.png') {
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png'); a.download = name; a.click();
}
export function downloadJSON(obj, name = 'sheet.json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  a.download = name; a.click();
}
