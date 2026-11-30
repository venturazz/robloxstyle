// sprite-actor.js: 2D sprite-sheet characters living in a 3D three.js world (Paper Mario / HD-2D / Doom style).
// Deterministic: everything is driven by t.
//
//   const sheet = await loadSheet('../../assets/sprites/hero_walk.png', { cols: 8, rows: 8 });
//   const hero = new SpriteActor({
//     height: 3,
//     clips: { walk: { sheet, row: 0, frames: 8, fps: 12 }, idle: { sheet: idleSheet, row: 0, frames: 4, fps: 6 } },
//     directions: 8,                 // rows row..row+7 hold the 8 view directions (see bake-spritesheet.js)
//   });
//   scene.add(hero.root);
//   hero.update(t, camera, { clip: 'walk', localT: t - beatStart, facing: yaw });
import * as THREE from 'three';
import { clamp } from './shot-kit.js';
import { NOINK } from './post-kit.js';

export async function loadSheet(url, { cols, rows, pixel = true } = {}) {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (pixel) { texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter; texture.generateMipmaps = false; }
  return { texture, cols, rows, aspect: (texture.image.width / cols) / (texture.image.height / rows) };
}

// Yaw (around +y) of the direction from `pos` to the camera, in the same convention as Object3D.rotation.y.
export function viewYaw(pos, camera) {
  return Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z);
}

// Rotate an object so its +z face looks at the camera around the vertical axis only (keeps sprites upright).
export function billboardY(object, camera) {
  const p = object.getWorldPosition(new THREE.Vector3());
  object.rotation.y = viewYaw(p, camera);
}

function blobShadow(radius) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = -1;
  return m;
}

export class SpriteActor {
  constructor({
    height = 3, clips = {}, directions = 1, spriteFaces = 'right', lit = true,
    shadow = 'blob', billboard = 'cylindrical', squash = 0.015, outlineColor = null,
  } = {}) {
    this.clips = clips;
    this.directions = directions;
    this.spriteFaces = spriteFaces; // for 1-direction side-view sprites: which way the art faces
    this.billboard = billboard;
    this.squash = squash;
    this.root = new THREE.Group();
    this.facing = 0;

    const first = Object.values(clips)[0];
    const aspect = first?.sheet?.aspect ?? 1;
    this.height = height;
    this.width = height * aspect;

    const geo = new THREE.PlaneGeometry(this.width, height);
    geo.translate(0, height / 2, 0); // anchor at the feet
    const Mat = lit ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial;
    this.material = new Mat({ alphaTest: 0.5, side: THREE.DoubleSide, ...(lit ? { roughness: 1, metalness: 0 } : {}) });
    this.plane = new THREE.Mesh(geo, this.material);
    this.pivot = new THREE.Group();
    this.pivot.add(this.plane);
    this.root.add(this.pivot);

    // One texture clone per sheet so several actors can share an image but show different frames.
    this.textures = new Map();
    for (const clip of Object.values(clips)) {
      if (!this.textures.has(clip.sheet)) {
        const tex = clip.sheet.texture.clone();
        tex.repeat.set(1 / clip.sheet.cols, 1 / clip.sheet.rows);
        tex.needsUpdate = true;
        this.textures.set(clip.sheet, tex);
      }
    }

    if (shadow === 'blob') { const blob = blobShadow(this.width * 0.35); blob.layers.set(NOINK); this.root.add(blob); }
    // Sprites never get world ink lines (see post-kit.js); the camera must have the NOINK layer enabled.
    this.plane.layers.set(NOINK);
    if (shadow === 'cast') {
      this.plane.castShadow = true;
      this.depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
      this.plane.customDepthMaterial = this.depthMaterial;
    }
    if (outlineColor) {
      // Slightly larger dark copy behind the sprite: a cheap outline that keeps 2D characters readable on busy 3D backgrounds.
      this.outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: outlineColor, alphaTest: 0.5, side: THREE.DoubleSide }));
      this.outline.scale.set(1.06, 1.03, 1); this.outline.position.z = -0.01;
      this.outline.layers.set(NOINK);
      this.pivot.add(this.outline);
    }
  }

  // opts: { clip, localT, facing (world yaw), turnAt (time of the last facing flip, for a paper-turn effect), hop }
  update(t, camera, { clip = 'idle', localT = t, facing = this.facing, turnAt = null, hop = 0 } = {}) {
    this.facing = facing;
    camera.layers.enable(NOINK); // sprites live on the NOINK layer only
    const c = this.clips[clip] || Object.values(this.clips)[0];
    const tex = this.textures.get(c.sheet);
    const pos = this.root.getWorldPosition(new THREE.Vector3());
    const yawToCam = viewYaw(pos, camera);

    // Billboard
    if (this.billboard === 'cylindrical') this.pivot.rotation.set(0, yawToCam - this.root.rotation.y, 0);
    else if (this.billboard === 'spherical') { this.pivot.quaternion.copy(camera.quaternion); }

    // Direction row (8- or 4-direction sheets): 0 = facing the camera, increasing as the character turns left.
    let dirIndex = 0, flip = false;
    if (this.directions > 1) {
      const rel = THREE.MathUtils.euclideanModulo(facing - yawToCam, Math.PI * 2);
      dirIndex = Math.round(rel / (Math.PI * 2 / this.directions)) % this.directions;
    } else {
      // Side-view sprite: flip so the art faces the direction of travel on screen.
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const fwd = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
      const movingRight = fwd.dot(right) >= 0;
      flip = this.spriteFaces === 'right' ? !movingRight : movingRight;
    }

    // Frame
    const frame = Math.floor(localT * c.fps) % c.frames;
    const col = (c.col ?? 0) + frame;
    const row = c.row + dirIndex;
    const { cols, rows } = c.sheet;
    tex.repeat.x = (flip ? -1 : 1) / cols;
    tex.offset.set((col + (flip ? 1 : 0)) / cols, 1 - (row + 1) / rows);
    // Paper turn: squash width to 0 and back over 0.18 s around a facing flip.
    // During the first half the old orientation is still shown, so the art flips while edge-on.
    let sx = 1;
    if (turnAt !== null) {
      const k = clamp((t - turnAt) / 0.18);
      sx = k < 1 ? Math.abs(1 - 2 * k) : 1;
      if (k < 0.5 && this.directions === 1) {
        flip = !flip;
        tex.repeat.x = (flip ? -1 : 1) / cols;
        tex.offset.x = (col + (flip ? 1 : 0)) / cols;
      }
    }
    if (this.material.map !== tex) {
      this.material.map = tex; this.material.needsUpdate = true;
      if (this.depthMaterial) { this.depthMaterial.map = tex; this.depthMaterial.needsUpdate = true; }
      if (this.outline) { this.outline.material.map = tex; this.outline.material.needsUpdate = true; }
    }

    // Squash and stretch twice per animation cycle (once per step), plus an optional hop height.
    const beat = Math.sin((localT * c.fps / c.frames) * Math.PI * 4);
    const sy = 1 + beat * this.squash;
    this.plane.scale.set(sx / sy, sy, 1);
    if (this.outline) this.outline.scale.set(1.06 * sx / sy, 1.03 * sy, 1);
    this.pivot.position.y = hop;
  }
}
