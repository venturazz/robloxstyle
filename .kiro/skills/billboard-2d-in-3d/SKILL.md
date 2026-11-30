---
name: billboard-2d-in-3d
description: Put 2D characters inside 3D three.js environments for vertical shorts (Paper Mario, HD-2D, Doom-style sprites, "my drawing came to life"). Covers billboard sprites, 4/8-direction sprite sheets, paper-cutout rigs with lip-flap, baking 3D animations (Mixamo, Quaternius, Kenney) into sprite sheets, Claude-drawn SVG parts, movement in 3D space, measured 2D acting rules, ink outlines and lens blur. Use with viral-shorts-core for script, voice, captions, render, mix, QA and review.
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
| `post-kit.js` (core) | World ink outlines that skip sprites (`NOINK` layer), lens blur by shot size, bloom, `selfTest()` |

`cutout-rig.js` also exports `hitBlend(poseA, poseB, t, tHit)` for acted pose changes (anticipation, overshoot, settle).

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

## Acting for 2D characters

Measured on successful 2D-in-3D story channels (see `viral-shorts-core/references/sources.md`):
- 7 to 11 distinct poses per short and 2 to 3 pose keys per second. Change pose on words with `hitBlend` (4-frame anticipation of about 25%, fast attack, about 28% overshoot for big gestures: pass `{ back: 0.25, over: 0.28 }`).
- Leans up to about 28 degrees for emphasis.
- The speaker nods on each word onset and swaps expressions every 0.3 to 0.5 s while talking. Listeners mirror the speaker 2 to 3 frames later at half strength.
- Nobody is ever frozen: breathing of about 0.8% scale and a head re-tilt every 2 to 3 s (`CYCLES.idle` does this).
- Blinks: 4 frames (half, shut, shut, half) every 0.5 to 2.3 s; use a blink to hide an expression swap.
- Falls: about 85 degrees of accelerating rotation over 12 frames, a dust puff for 15 frames or more, the hat flying off for 25 frames.
- Hits: 3 to 4 frame wind-up, 6 to 7 frame hold, a 1-frame strike on the word, a camera `kicks` hit on the same frame.
- Squash and stretch is subtle on these characters (the sprite default is now 0.015). Big squash reads as a different, more cartoony style.
- Walk bob 3 to 7% of height, lean 1 to 7 degrees, feet planted (no sliding: match the path speed to the walk cycle).

## Ink outlines and lens blur

Use `post-kit.js` from the core skill:

```js
import { createPost } from '../../kit/post-kit.js';
const post = createPost(renderer, scene, camera, { ink: true, dof: true, bloom: true });
// in renderFrame(t): post.setFocus(heroHeadWorldPos, 'cu'); post.render();
// after loading: post.selfTest();   // logs "[FX] ... active" or a warning
```

- Post order: ink, lens blur, bloom (threshold 1.0, strength 0.5, radius 0.6), tone map. No film grain (it bloats file size).
- World ink: line width shrinks with distance (about 5 px near, 3 px far at 1080x1920) and fades out far away. Sprites and cutouts sit on the `NOINK` layer so their quads never get rectangle outlines.
- Character outlines: prefer outlines drawn into the art (SVG stroke) or a dark plum or brown tint rather than pure black. A scaled copy behind the sprite (`outlineColor`) can frame hats oddly; check close-ups.
- Lens blur per shot size (`DOF_PX`): hook close-up 16 px, close-up 14, medium close-up 12, medium 10, wides 0. Focus on the eyes. Blur is on for about a third of screen time, not every shot.
- If `selfTest()` warns, the GL backend dropped the effects. Check the `WebGL renderer` line that `render.mjs` prints.

## Staging checks

`stage-check.js` works with any actor that exposes `{ root, height, dims: { torso: [width] }, lastClip }`. Wrap sprites and rigs in that shape when you build the cast, wire `window.__stageCheck` like the template does, and run `render.mjs --check`.

## Look recipes

- **Paper Mario:** cutout or side-view sprite, `lit: true`, real cast shadows, a paper-turn (`turnAt`) on every direction change, a low-poly diorama, a slightly high camera.
- **HD-2D:** pixel sprites baked with `pixelScale: 4`, a 3D world with warm key light, `post-kit.js` with lens blur and bloom (ink off), and a tilted camera for a miniature feel.
- **Painted cartoon town:** flat bean-shaped cutout characters with ink outlines, a saturated low-poly town with world ink on, lens blur on close-ups, gliding cameras (smootherstep, 0.6 to 1.3 s), synthesized march music. This is the look of the most-starred community skill (mromidev/claude-animated-shorts); see its repo for a full Remotion implementation.
- **"My drawing came to life":** open on a flat sheet of paper (a textured plane) with the drawing, push the camera in, then the sprite peels up (rotate from flat to upright over 0.5 s) and walks into a 3D room.
- **Doom-style:** 8-direction sprites, `billboard: 'cylindrical'`, a first-person camera, and `MeshBasicMaterial` (`lit: false`) for flat, bright sprites.

## Quality bar

- Feet touch the ground: the sprite is anchored at the bottom; check with a low camera angle.
- Lighting matches: lit sprites by default, and a shadow under every character (blob or cast).
- Keep sprite resolution consistent between characters (same pixels per world unit).
- Add an outline when the background is busy so the character reads on a phone.
- Never let the camera pass behind a side-view sprite; for orbit shots use 8-direction sprites or a cutout rig.
