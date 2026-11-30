---
name: minecraft-style-shorts
description: Create viral Minecraft-style vertical shorts ("what if" tests, ladder builds, "Minecraft but...", noob vs pro vs hacker, satisfying self-building houses, choice videos, traps). Three routes - real Minecraft Java filmed with Flashback or Replay Mod and bot actors (mineflayer), the free Luanti engine, or a headless three.js voxel engine with procedural textures, squash-and-slam animated builds, dust puffs, stepped lighting, pixel titles and staging checks. Use with viral-shorts-core for script, voice, captions, render, mix, QA and review.
---

# Minecraft-Style Shorts

## Overview

Load `viral-shorts-core` first. This skill adds voxel worlds, block-style characters, and the real-Minecraft route.

## Choose a route

| | Route A: Minecraft Java | Route B: Luanti | Route C: three.js voxel (VPS) |
|---|---|---|---|
| Cost | Game license required (one-time purchase); all tools below are free | Free, open source | Free |
| Look | Real Minecraft, shaders, skins | Voxel, close but not identical | Minecraft-like, generated textures |
| Automation | Bot actors with mineflayer, cinematic camera in Flashback / Replay Mod | Lua scripting | Fully scripted, batch-renderable |
| Branding | "Minecraft" in the title is accurate | Do not call it Minecraft | Do not call it Minecraft gameplay |
| Runs on | Desktop with a GPU | Desktop | Headless Linux |

Mojang's Usage Guidelines allow videos of Minecraft gameplay, including monetized ones. Read the current guidelines at minecraft.net/usage-guidelines before publishing. Do not copy Mojang's textures, logo, or sounds into Route B or C, and do not imply Mojang endorsement.

Read `references/minecraft-java-route.md` for Route A.

## Route C workflow (three.js voxel)

1. Copy into the project's `kit/`: everything in `viral-shorts-core/scripts/`, plus `minecraft-style-shorts/scripts/voxel-world.js`.
2. Copy the core episode template and change the world import to `../../kit/voxel-world.js`.
3. Pick a format. The strongest Minecraft ones in `viral-shorts-core/references/formats.md` are the game "what if" test, the ladder, the satisfying build, the choice video and noob vs pro vs hacker. Run a novelty check first (`yt-dlp "ytsearch8:minecraft <idea>" --flat-playlist -J`).
4. In `script.json` set `"style": "voxel"` and `"captions": { "preset": "pixel" }`. Characters then use Minecraft-like proportions with 8x8 pixel faces and scale to about 1.8 blocks tall (override with `"charScale"`). Leave `y` out of `acts` so actors stand on the terrain automatically.
5. Units are blocks: camera offsets around 2 to 6, for example `"offset": [1.5, 1.8, 4]` for a follow shot. For a framed subject use `framingDistance(height, fov, fill)` from `shot-kit.js`.
6. Run the core workflow: gates, voice samples, TTS sync, words, `render.mjs --check` (also reports the camera inside a block), stills, critic, render, mix, QA.

### World options (`script.world`)

```json
{
  "preset": "plains",            "size": 64, "seed": 7, "amp": 6, "waterLevel": -1, "trees": 0.012, "sky": "day",
  "structures": [
    { "type": "house", "at": [4, 1, -6] },
    { "type": "tower", "at": [-8, 1, -10], "radius": 3, "h": 14, "animate": true, "startBeat": 2, "rate": 60 },
    { "type": "house", "at": [6, 1, -12], "animate": true, "startBeat": 3, "rate": 55, "order": "ring", "slam": true, "glow": "glass" },
    { "type": "pixelArt", "at": [-6, 1, -14], "rows": ["..YY..", ".YYYY.", "YYBBYY"], "palette": { "Y": "gold", "B": "diamond" }, "animate": true, "startBeat": 4 }
  ],
  "blocks": [{ "at": [0, 1, -3], "block": "boom" }],
  "debris": [{ "at": [0, 1, -3], "block": "dirt", "count": 60, "beat": 5, "power": 9 }]
}
```

- Presets: `plains`, `island`, `flat`, `void`. The center (radius 10) is kept flat for staging.
- Blocks: `grass dirt stone sand log leaves planks water glass cobble gold diamond lava bricks snow obsidian boom ore wool_red wool_white wool_black wool_blue wool_yellow wool_green`. Add one by drawing a tile in `drawTile` and registering it in `BLOCKS`.
- Structures: `house`, `tower`, `box` (`from`, `to`, `block`, `hollow`), `sphere`, `pixelArt`. Add `"animate": true` with `startBeat` and `rate` (blocks per second) for a self-building timelapse:
  - each block falls 0.2 s from 2.4 blocks, grows and un-spins, hops, then squashes and settles;
  - `"order": "ring"` (default) sweeps each layer around the build; `"layers"` goes row by row;
  - `"slam": true` makes the last block slam in from 5.5 blocks with a 36-cube dust puff;
  - `"glow": "glass"` lights that block type in Minecraft-like steps 95 ms after the slam.
  The page logs `[world] house build 6.20s -> 9.80s, slam at 9.75s`; put a camera `kicks` hit and a hero SFX at the slam time.
- `debris` makes an explosion or block-break burst at a beat. Pair it with a camera `kicks` hit and a boom SFX.
- `dustPuff(scene, { at, t0 })` is exported for landings, footsteps and slams in custom scenes.

The module also exports `VoxelWorld`, `generateTerrain`, `addTree`, `animatedBuild`, `debrisBurst`, `dustPuff` and `blockGeometry` for custom scenes.

### Text and titles

- Captions: the `pixel` preset (Pixelify Sans, hard drop shadow, stepped motion).
- Payoff words: titles with `"style": "pixel"` (letters drop in 30 ms apart).
- What-if titles: the question with one CAPS keyword and "???", for example "What if TNT was edible???". Put the game edition and version in the description.

## Format recipes

- **Noob vs pro vs hacker builds:** three animated builds side by side with increasing `rate` and complexity. The hacker build is a `sphere` of `gold` or `diamond` with an `evil` face and neon lighting.
- **"Minecraft but every block I touch turns to gold":** walk path plus `animatedBuild` of gold blocks along the path, one per step.
- **Choice video:** three doors or chests in a row, a 1.5 s pause on "which one?", then a reveal of each (a trap with `debris`, a reward with gold).
- **Satisfying build:** one `house` with `slam` and `glow`, a slow orbit that cranes down and pushes in, a pixel title on the payoff, music only. One build, one payoff, 4 to 15 s.
- **Ladder:** each rung is a failure shot plus an animated build of the fix; finish with a pull-back over every rung and "Congratulations, you have built a ___".
- **Trap reveal:** `boom` block under a pressure plate, the victim walks in, a slow-mo `remapTime` on the explosion.
- **Story over parkour:** split screen, story narration on top, a looping parkour follow-cam on the bottom.

## Quality bar

- Low camera angles and close follow shots make block worlds feel big; avoid wide top-down shots except for reveals. Keep camera pitch between about 35 and 55 degrees on overview shots so the world never looks like a flat slab.
- Wides need a foreground element (a tree, a roof edge, a silhouette).
- Render at 60 fps for fast motion (`"fps": 60`); keep 30 fps for talking stories.
- Builds must finish on screen. Time `rate` so the last block lands on the payoff beat.
- Keep textures pixel-crisp (nearest filtering is already set). Do not add blur except a short motion-blur feel from camera moves.
