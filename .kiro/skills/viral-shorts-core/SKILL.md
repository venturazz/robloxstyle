---
name: viral-shorts-core
description: Shared pipeline for producing vertical short videos (YouTube Shorts, TikTok, Reels) from code-rendered three.js scenes on a VPS. Covers retention-first scripting, deterministic frame rendering with Puppeteer + FFmpeg, free TTS, word-level captions, SFX/music mixing, and publishing checklists. Use for any short-video episode, and together with roblox-style-shorts, billboard-2d-in-3d, or minecraft-style-shorts.
---

# Viral Shorts Core Pipeline

## Overview

This skill holds the parts every short shares: the episode format, the retention rules, the renderer, voice, captions, and audio mix. The style skills (`roblox-style-shorts`, `billboard-2d-in-3d`, `minecraft-style-shorts`) only add the world and characters.

Pipeline:

```
idea -> script.json -> vo.wav (TTS) -> words.json (Whisper) -> scene page (three.js)
     -> render.mjs (frames -> silent.mp4) -> mix_audio.py (VO + music + SFX, -14 LUFS) -> final.mp4
```

Read `references/retention-playbook.md` before writing any script. Read `references/free-resources.md` when you need assets, voices, music, or tools.

## Project layout

Create this layout in the user's project (not inside the skill folder):

```
shorts/
  kit/                      # copy of this skill's scripts/ plus the style skill's scripts/
  assets/{sfx,music,models,textures,sprites}/
  episodes/ep001-<slug>/
    script.json             # from templates/episode/script.json
    index.html              # from templates/episode/index.html
    vo.wav  words.json
  out/
```

Serve the folder with any static server (`python3 -m http.server 8080` from `shorts/`). The template loads three.js from a pinned CDN URL through an import map, so no bundler is needed.

## Workflow

1. **Pick the format and hook.** Choose one format from the playbook. Write the hook line (spoken) and hook text (on screen, 7 words or fewer). If the user wants trend-based content, web-search current trends for the niche first, because trends change weekly.
2. **Write `script.json`.** Use `templates/episode/script.json`. Every beat is 1.5 to 3 seconds. Each beat must change something on screen: a cut, camera move, expression, action, or text pop. Target 20 to 35 seconds total.
3. **Voice.** `python kit/tts_kokoro.py episodes/ep001/script.json episodes/ep001/vo.wav` (Kokoro, Apache-2.0, CPU is fine). Optional speed-up: `ffmpeg -i vo.wav -filter:a atempo=1.15 vo_fast.wav`.
4. **Word timings.** `python kit/transcribe_words.py episodes/ep001/vo.wav episodes/ep001/words.json` (faster-whisper with word timestamps). Then align beat `t` values to the words they illustrate.
5. **Build the scene** in `index.html` using the style skill's kit. Keep all motion a pure function of time `t` (see "Determinism contract").
6. **Preview** in a browser at `http://localhost:8080/episodes/ep001/?preview`. Scrub with `?t=12.5`.
7. **Render frames.** `node kit/render.mjs --url "http://localhost:8080/episodes/ep001/" --out out/ep001_silent.mp4`.
8. **Mix audio.** `python kit/mix_audio.py episodes/ep001/script.json out/ep001_silent.mp4 out/ep001_final.mp4`.
9. **QA** with the checklist below, then write the title, description, and pinned comment.

## Determinism contract (scene pages)

`render.mjs` drives the page frame by frame. Every scene page must:

- Set `window.__meta = { duration, fps }`.
- Expose `window.__renderFrame(t)` which positions everything for time `t` (seconds) and calls `renderer.render()`.
- Set `window.__ready = true` after all assets have loaded.
- Create the renderer with `preserveDrawingBuffer: true`.
- Never use `Date.now()`, `performance.now()`, `THREE.Clock`, or `Math.random()` inside animation. Use `t` and the seeded `rng()` from `shot-kit.js`.
- For `AnimationMixer` (GLB clips), call `mixer.setTime(t)` instead of `mixer.update(dt)`.
- Put captions and text overlays in HTML on top of the canvas. Puppeteer screenshots capture DOM and canvas together.

## Kit files (scripts/)

| File | Purpose |
|---|---|
| `render.mjs` | Puppeteer + FFmpeg deterministic renderer, SwiftShader fallback for GPU-less VPS |
| `shot-kit.js` | Seeded RNG, easing, keyframe `track()`, beat timeline, camera moves (push-in, orbit, follow, shake, whip) |
| `captions.js` | Word-by-word caption overlay synced to `words.json`, plus pop-up title text |
| `blocky-character.js` | Seeded blocky avatar generator (R6-style or voxel proportions), procedural clothes, hair, faces, expressions, 12 animation clips |
| `tts_kokoro.py` | Script lines to `vo.wav` with Kokoro TTS |
| `transcribe_words.py` | `vo.wav` to `words.json` with word timestamps |
| `mix_audio.py` | Builds and runs the FFmpeg mix: VO, ducked music, timed SFX, loudness normalization |

Install once on the VPS:

```bash
sudo apt install ffmpeg espeak-ng
npm i puppeteer
pip install kokoro soundfile numpy faster-whisper
```

## Output spec

- 1080x1920, 30 fps (60 fps for fast gameplay), H.264 `yuv420p`, `+faststart`.
- AAC 48 kHz, integrated loudness -14 LUFS, true peak -1.5 dB.
- Text inside the safe area: keep clear of the top ~220 px, bottom ~420 px, and right ~160 px (platform UI covers those).
- Length 20 to 35 s for story or meme formats, up to 60 s only when the payoff justifies it.

## QA checklist before publishing

- Something readable happens in frame 1 (no fade-in, no logo, no black frame).
- The hook text is on screen by 0.3 s and readable on a phone at arm's length.
- No dead air longer than 0.4 s in the VO. No beat longer than 3 s without a visual change.
- Captions are in sync (spot-check 3 points) and never overlap the safe-area margins.
- The last line leads back into the first line, or ends on a question that invites a comment.
- Audio measured: `ffmpeg -i final.mp4 -af ebur128 -f null -` reports about -14 LUFS.
- Licenses for every asset are recorded in `episodes/<ep>/CREDITS.txt`, and attribution is in the description where the license requires it.
- Audience setting is honest: if the video is made for children, mark it so on YouTube even though that disables comments. Do not misrepresent it to keep comments on.
- If you name a game brand in the title (Roblox, Minecraft), the footage must not pretend to be official, and you must not use the brand logo.
