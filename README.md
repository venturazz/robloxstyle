# robloxstyle

Kiro skills for producing vertical short videos (YouTube Shorts, TikTok, Reels) from code on a VPS.

| Skill | What it covers |
|---|---|
| `.kiro/skills/viral-shorts-core` | Workflow with approval gates, story formats, measured retention rules (hooks, pacing, camera, acting, voice, captions, sound, endings), scorecard, renderer with parallel workers, stills sheets and staging checks, Kokoro TTS with pronunciation control, script-aligned captions, leveled audio mix, numeric QA, critic loop, growth loop |
| `.kiro/skills/roblox-style-shorts` | Roblox-style worlds, acted blocky characters with blinks, HUD counters and chat toasts, Roblox formats, the Roblox Studio route with Claude through the Studio MCP server, pointers to Blender routes |
| `.kiro/skills/billboard-2d-in-3d` | 2D characters in 3D worlds: sprite sheets with 1/4/8 directions, paper-cutout rigs with lip-flap, 3D-to-sprite baking, measured 2D acting rules, ink outlines and lens blur |
| `.kiro/skills/minecraft-style-shorts` | Voxel worlds with procedural textures, squash-and-slam self-building structures, dust puffs, stepped lighting, pixel titles, Minecraft formats, the real Minecraft Java route with Flashback/Replay Mod and mineflayer bot actors |

Version 2 folds in techniques from 13 public community skills; credits and licenses are in `.kiro/skills/viral-shorts-core/references/sources.md`.

Kiro loads skills from `.kiro/skills/` when this repo is the workspace. To use them in every project, copy the folders to `~/.kiro/skills/`. Invoke them with `/viral-shorts-core`, `/roblox-style-shorts`, `/billboard-2d-in-3d` or `/minecraft-style-shorts`, or just describe the video you want.

## Quick start (three.js route)

```bash
sudo apt install ffmpeg espeak-ng
npm i puppeteer
pip install kokoro soundfile numpy faster-whisper

mkdir -p shorts/kit shorts/episodes shorts/out shorts/assets/{sfx,music}
cp .kiro/skills/viral-shorts-core/scripts/* .kiro/skills/roblox-style-shorts/scripts/* shorts/kit/
cp -r .kiro/skills/viral-shorts-core/templates/episode shorts/episodes/ep001
cd shorts
python kit/tts_kokoro.py episodes/ep001/script.json --samples am_adam,am_michael   # pick a voice
python kit/tts_kokoro.py episodes/ep001/script.json episodes/ep001/vo.wav
python kit/transcribe_words.py episodes/ep001/vo.wav episodes/ep001/words.json --script episodes/ep001/script.json
python3 -m http.server 8080 &      # preview: http://localhost:8080/episodes/ep001/?preview
node kit/render.mjs --url http://localhost:8080/episodes/ep001/ --check
node kit/render.mjs --url http://localhost:8080/episodes/ep001/ --stills auto --out out/ep001_stills/
node kit/render.mjs --url http://localhost:8080/episodes/ep001/ --out out/ep001_silent.mp4 --workers 4
python kit/mix_audio.py episodes/ep001/script.json out/ep001_silent.mp4 out/ep001_final.mp4
python kit/qa_short.py out/ep001_final.mp4
```

The example `script.json` expects these sound files in `shorts/assets/`: `music/upbeat.mp3` and `sfx/{whoosh,reveal,door,coins,ding,record-scratch}.wav`. Add your own (see `free-resources.md` for CC0 sources) or remove the `music` and `sfx` entries.
