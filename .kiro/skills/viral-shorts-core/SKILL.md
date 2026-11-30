---
name: viral-shorts-core
description: Shared pipeline for producing vertical short videos (YouTube Shorts, TikTok, Reels) from code-rendered three.js scenes on a VPS. Covers idea gates and scorecards, story formats, measured pacing/camera/acting/voice rules, deterministic rendering with parallel workers, stills sheets and staging checks, free TTS with pronunciation control, script-aligned word captions, leveled SFX/music mixing, numeric QA, an independent critic loop, and a growth loop. Use for any short-video episode, together with roblox-style-shorts, billboard-2d-in-3d, or minecraft-style-shorts.
---

# Viral Shorts Core Pipeline

## Overview

This skill holds what every short shares: formats, retention rules, the renderer, voice, captions, mixing, QA and review. The style skills (`roblox-style-shorts`, `billboard-2d-in-3d`, `minecraft-style-shorts`) add the world and characters.

```
idea gate + scorecard -> script.json -> [GATE 1] -> voice samples -> [GATE 2] -> vo.wav + beat sync -> words.json
  -> scene page -> render --check -> render --stills -> critic -> [GATE 3] -> full render -> mix -> qa_short
  -> critic -> [GATE 4: user approves the exact file] -> publish (the user does this)
```

References, read when the step needs them:
- `references/retention-playbook.md`: hooks, pacing, camera, acting, voice, captions, sound, endings, scorecard, packaging. Read it before every script.
- `references/formats.md`: story structures with beat timing.
- `references/critic-loop.md`: how to run the independent review.
- `references/growth-loop.md`: learning from results.
- `references/free-resources.md`: free assets, voices, music, tools.
- `references/sources.md`: credits for the community skills these rules come from.

## Project layout

```
shorts/
  kit/                      # copy of this skill's scripts/ plus the style skill's scripts/
  assets/{sfx,music,models,textures,sprites}/
  LESSONS.md                # growth-loop log, read before every episode
  cast.json                 # recurring characters with fixed seeds
  episodes/ep001-<slug>/
    script.json  index.html  vo.wav  words.json  CREDITS.txt  REVIEW.md
  out/
```

Serve the folder with any static server (`python3 -m http.server 8080` from `shorts/`). The template loads three.js from a pinned CDN URL through an import map, so no bundler is needed.

## Workflow

1. **Idea.** Read `LESSONS.md`. Pick a format from `formats.md`, run the idea gate, write hooks (one per family), and score the plan with the scorecard (85 or more to build). Web-search current trends for the niche when the user wants trend content.
2. **Script.** Copy `templates/episode/` and write `script.json`. Beats are spoken lines. Use `"shots"` inside a beat to cut every 0.5 to 2.5 s. Add a `counter` when the premise has a number, `speaker` for talking characters, and `lead` for the character the shot is about. Write the 0 to 3 s plan.
3. **GATE 1:** show the user the title, hook, 0 to 3 s plan, script lines and scorecard. Wait for approval.
4. **Voice samples.** `python kit/tts_kokoro.py episodes/ep001/script.json --samples am_adam,am_michael,bm_george,af_heart`. Fill `"pronounce"` for game words and names first.
5. **GATE 2:** the user picks a voice by ear. Then `python kit/tts_kokoro.py episodes/ep001/script.json episodes/ep001/vo.wav`. This syncs beat, title and SFX times to the real voice and prints words per second (target 3.7 to 4.6).
6. **Captions timing.** `python kit/transcribe_words.py episodes/ep001/vo.wav episodes/ep001/words.json --script episodes/ep001/script.json`.
7. **Scene.** Build the world and props with the style kit. Keep everything a pure function of `t` (see the contract below). Preview at `http://localhost:8080/episodes/ep001/?preview` or scrub with `?t=12.5`.
8. **Check.** `node kit/render.mjs --url http://localhost:8080/episodes/ep001/ --check`. It verifies the page contract, determinism and staging (heads cut, blocked, floating, too small, outside safe zones, facing away) and estimates render time. Fix every problem or excuse intended cases with `"allow"`.
9. **Stills and critic.** `node kit/render.mjs --url ... --stills auto --out out/ep001_stills/`, then run a critic round (`critic-loop.md`).
10. **GATE 3:** show the user `sheet.jpg` and the critic verdict. Wait for approval before the full render. Give the render time estimate from step 8.
11. **Render.** `node kit/render.mjs --url ... --out out/ep001_silent.mp4 --workers 4` (more workers help most on a GPU-less VPS). Re-render a fixed range with `--from`/`--to`.
12. **Mix.** `python kit/mix_audio.py episodes/ep001/script.json out/ep001_silent.mp4 out/ep001_final.mp4`.
13. **QA.** `python kit/qa_short.py out/ep001_final.mp4` must PASS. Then a final critic round.
14. **GATE 4:** give the user the final file, QA result, title, description and pinned comment. Never publish for the user. The user may waive any gate; note the waiver in `REVIEW.md`.

## Determinism contract (scene pages)

`render.mjs` drives the page frame by frame. Every scene page must:

- Set `window.__meta = { duration, fps, keyTimes? }` (keyTimes feed `--stills auto`).
- Expose `window.__renderFrame(t)`, which positions everything for time `t` (seconds) and renders. It may return a Promise (for example when seeking a `<video>`).
- Set `window.__ready = true` after all assets have loaded and after rendering `t = 0` once.
- Create the renderer with `preserveDrawingBuffer: true` (the `createVerticalRenderer` helper does this).
- Never use `Date.now()`, `performance.now()`, `THREE.Clock`, `Math.random()` or CSS animations for motion. Use `t` and the seeded `rng()`. Precompute any simulation into arrays.
- For `AnimationMixer` (GLB clips), call `mixer.setTime(t)`, never `mixer.update(dt)`.
- Put captions and text overlays in HTML on top of the canvas. Puppeteer screenshots capture DOM and canvas together.
- Optionally expose `window.__stageCheck(t)` (the template wires `stage-check.js`).

## Kit files (scripts/)

| File | Purpose |
|---|---|
| `render.mjs` | Renderer: GPU probe with SwiftShader fallback, JPEG capture, parallel `--workers`, `--stills` + contact sheet, `--check` (contract, determinism, staging, speed), `--from/--to`, `--scale` supersampling, safe partial files |
| `shot-kit.js` | Seeded RNG, easing (smootherstep default), keyframe tracks, beats, `hitEnvelope` acting curve, camera shots with creep, impact kicks, roll and zoom, `framingDistance` |
| `captions.js` | Caption presets (story, bold, bounce, clean, pixel), phrase-aware chunking, safe-zone warnings, titles (hook, number, danger, day card, pixel), HUD counter, game chat toasts |
| `blocky-character.js` | Seeded blocky avatars (R6-style or voxel), clothes, hair, hats, 10 expressions with blinks, 15 clips, life layer, `act()` pose changes with anticipation and overshoot, talk nods |
| `stage-check.js` | Numeric staging checks used by `render.mjs --check` |
| `post-kit.js` | Optional post-processing: ink outlines, lens blur by shot size, bloom, plus `selfTest()` that proves the effects run |
| `tts_kokoro.py` | Kokoro TTS with pronunciation map, silence trimming, voice samples, pace report, beat sync |
| `transcribe_words.py` | faster-whisper word timings aligned to the script's exact words |
| `mix_audio.py` | Voice at -16 LUFS, music bed at a set gap under it with ducking and drop-outs, SFX peak levels, transient alignment, clustering, -14 LUFS master |
| `qa_short.py` | Numeric QA: black frames, frozen holds, dead air, loudness, format, contact sheet and phone-size test |

Install once on the VPS:

```bash
sudo apt install ffmpeg espeak-ng
npm i puppeteer
pip install kokoro soundfile numpy faster-whisper
```

## Output spec

- 1080x1920, 30 fps (60 fps for fast gameplay), H.264 `yuv420p`, `+faststart`. For extra sharpness render with `--scale 2`.
- AAC 48 kHz, -14 LUFS integrated, true peak at or below -1 dBTP, loudness range at least 3 LU.
- Text and faces inside the safe zones listed in the playbook.
- Length per format (see `formats.md`): 20 to 45 s for most, up to 60 s for rule stories.

## Rules

- Licenses for every asset go in `episodes/<ep>/CREDITS.txt`, with attribution in the description where required. Never use ripped meme sounds or copyrighted music.
- Never copy another channel's script, shots or characters. Learn structure, write your own.
- Audience setting is honest: if the video is made for children, mark it so on YouTube even though that disables comments.
- If a game brand is in the title (Roblox, Minecraft), the video must not pretend to be official; add a fan-content disclaimer and do not use the brand logo.
