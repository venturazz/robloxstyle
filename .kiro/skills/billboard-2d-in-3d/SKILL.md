---
name: billboard-2d-in-3d
description: Put 2D characters inside 3D three.js environments for vertical shorts (Paper Mario, HD-2D, Doom-style sprites, "my drawing came to life"). Covers billboard sprites, 4/8-direction sprite sheets, paper-cutout rigs with lip-flap, baking 3D animations (Mixamo, Quaternius, Kenney) into sprite sheets, Claude-drawn SVG parts, and movement in 3D space. Use with viral-shorts-core for script, voice, captions, render, and mix.
---

# 2D Characters in 3D Environments

## Overview

Load `viral-shorts-core` first. This skill adds 2D actors that live in a lit 3D world: they stand on the ground, cast shadows, get occluded by 3D objects, and the camera can move around them.

Kit files to copy into the project's `kit/` (next to the core scripts):

| File | Purpose |
|---|---|
| `sprite-actor.js` | `loadSheet`, `SpriteActor` (frame animation, cylindrical billboard, 1/4/8 directions, auto flip, paper-turn, squash and stretch, blob or real shadows, outline) |
| `cutout-rig.js` | `createCutoutRig` (body-part images with pivots), `CYCLES` (idle, walk, run, jump, talk, wave, shocked), `talkFrame` lip-flap from `words.json` |
| `bake-spritesheet.js` | Renders an animated GLB into a sprite sheet from N directions, with optional pixel-art downscale, outline, and toon shading |

## Pick a technique

| Technique | Looks like | Asset cost | Best for |
|---|---|---|---|
| Side-view sprite + auto flip (`directions: 1`) | Paper Mario, 2D platformer hero in 3D | One sprite sheet per clip | Stories, comedy, a fast series |
| Directional sprites (`directions: 8`) | Doom, Octopath, Ragnarok | 8 rows per clip | Orbit and follow cameras around the character |
| Cutout rig | South Park, paper puppets | One image per body part | Talking characters, lip-flap, many expressions |
| Baked from 3D | Pre-rendered 90s sprites, pixel art | Free from Mixamo or Quaternius GLBs | Lots of motion clips with no drawing |

Rule of thumb: talking-head stories use a cutout rig; action uses baked directional sprites; quick comedy uses side-view sprites.

## Getting 2D assets for free

1. **Claude draws SVG parts (recommended for cutout rigs).** Ask Claude for each part as a standalone SVG with explicit `width` and `height`, flat colors, a 6 to 8 px dark outline, and the joint location stated (for example "pivot at top center"). Keep one shared palette so the cast looks consistent. Variations (outfits, hair, expressions) are cheap: change one part file.
2. **Bake from 3D** with `bake-spritesheet.js`: pick a GLB character (Quaternius and Kenney are CC0; Mixamo animations are free with an Adobe account), choose clips, `directions: 8`, `pixelScale: 4` for pixel art or `toon: true` with `outline: 3` for a drawn look.
3. **Pixel art in code:** draw 32x32 or 64x64 frames on a canvas from a palette and a pixel map. Claude can write the pixel maps directly.
4. **Free packs:** Kenney 2D (CC0), OpenGameArt (check each license; LPC sprites are CC-BY-SA/GPL and need attribution).
5. **Local image generation (optional, needs a GPU):** ComfyUI with an open model, a fixed seed, and a reference image for character consistency. Remove the background with `rembg`, then cut the image into parts for a cutout rig. Claude cannot generate raster images itself.

## Scene setup

The episode template in `viral-shorts-core` builds blocky 3D characters. For 2D actors, keep the template's structure (`__meta`, `__renderFrame`, `__ready`, beats, captions, titles) and replace the cast creation:

```js
import { loadSheet, SpriteActor } from '../../kit/sprite-actor.js';
import { createCutoutRig, CYCLES, talkFrame } from '../../kit/cutout-rig.js';
import { buildWorld } from '../../kit/world-kit.js';   // or voxel-world.js, or load a CC0 GLB diorama

const walk = await loadSheet('../../assets/sprites/hero_walk.png', { cols: 8, rows: 8 });
const idle = await loadSheet('../../assets/sprites/hero_idle.png', { cols: 4, rows: 8 });
const hero = new SpriteActor({ height: 3, directions: 8, shadow: 'cast', outlineColor: '#111',
  clips: { walk: { sheet: walk, row: 0, frames: 8, fps: 12 }, idle: { sheet: idle, row: 0, frames: 4, fps: 6 } } });
scene.add(hero.root);

// in renderFrame(t), after the camera is placed:
hero.root.position.set(x, 0, z);
hero.update(t, camera, { clip: moving ? 'walk' : 'idle', localT: t - beatStart, facing: yaw });
```

Movement in 3D: move `root` along a path, and set `facing = Math.atan2(dx, dz)` from the path direction. The direction row or flip updates automatically. Do not rotate `root` itself; the billboard handles that.

Cutout rig per frame: `rig.pose(CYCLES.walk(localT))`, `rig.setFrame('mouth', talkFrame(words, t))`, `rig.update(camera)`. To flip the rig toward travel direction, pass `_root: { flip: true }` in the pose.

## Look recipes

- **Paper Mario:** cutout or side-view sprite, `lit: true`, real cast shadows, a paper-turn (`turnAt`) on every direction change, a low-poly diorama, a slightly high camera.
- **HD-2D:** pixel sprites baked with `pixelScale: 4`, a 3D world with warm key light, `EffectComposer` with `BokehPass` (depth of field) and `UnrealBloomPass`, and a tilted camera for a miniature feel.
- **"My drawing came to life":** open on a flat sheet of paper (a textured plane) with the drawing, push the camera in, then the sprite peels up (rotate from flat to upright over 0.5 s) and walks into a 3D room.
- **Doom-style:** 8-direction sprites, `billboard: 'cylindrical'`, a first-person camera, and `MeshBasicMaterial` (`lit: false`) for flat, bright sprites.

## Quality bar

- Feet touch the ground: the sprite is anchored at the bottom; check with a low camera angle.
- Lighting matches: lit sprites by default, and a shadow under every character (blob or cast).
- Keep sprite resolution consistent between characters (same pixels per world unit).
- Add an outline when the background is busy so the character reads on a phone.
- Never let the camera pass behind a side-view sprite; for orbit shots use 8-direction sprites or a cutout rig.
