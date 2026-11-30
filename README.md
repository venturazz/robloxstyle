# robloxstyle

Kiro skills for producing vertical short videos (YouTube Shorts, TikTok, Reels) from code on a VPS.

| Skill | What it covers |
|---|---|
| `.kiro/skills/viral-shorts-core` | Retention playbook, `script.json` episode format, Puppeteer + FFmpeg deterministic renderer, Kokoro TTS, Whisper word captions, audio mix at -14 LUFS, seeded blocky character generator |
| `.kiro/skills/roblox-style-shorts` | Roblox-style worlds (studded parts, obbies, doors, coin rain), character archetypes, and the real Roblox Studio route with Claude through the Studio MCP server |
| `.kiro/skills/billboard-2d-in-3d` | 2D characters in 3D worlds: sprite sheets with 1/4/8 directions, paper-cutout rigs with lip-flap, baking 3D animations into sprite sheets |
| `.kiro/skills/minecraft-style-shorts` | Voxel worlds with procedural textures, animated builds, explosions, and the real Minecraft Java route with Flashback/Replay Mod and mineflayer bot actors |

Kiro loads skills from `.kiro/skills/` when this repo is the workspace. To use them in every project, copy the folders to `~/.kiro/skills/`. Invoke them with `/viral-shorts-core`, `/roblox-style-shorts`, `/billboard-2d-in-3d`, or `/minecraft-style-shorts`, or just describe the video you want.

## Quick start (three.js route)

```bash
sudo apt install ffmpeg espeak-ng
npm i puppeteer
pip install kokoro soundfile numpy faster-whisper

mkdir -p shorts/kit shorts/episodes shorts/out shorts/assets/{sfx,music}
cp .kiro/skills/viral-shorts-core/scripts/* .kiro/skills/roblox-style-shorts/scripts/* shorts/kit/
cp -r .kiro/skills/viral-shorts-core/templates/episode shorts/episodes/ep001
cd shorts
python kit/tts_kokoro.py episodes/ep001/script.json episodes/ep001/vo.wav
python kit/transcribe_words.py episodes/ep001/vo.wav episodes/ep001/words.json
python3 -m http.server 8080 &      # preview: http://localhost:8080/episodes/ep001/?preview
node kit/render.mjs --url http://localhost:8080/episodes/ep001/ --out out/ep001_silent.mp4
python kit/mix_audio.py episodes/ep001/script.json out/ep001_silent.mp4 out/ep001_final.mp4
```

Add your own music and SFX files under `shorts/assets/` (see `free-resources.md` for CC0 sources) or remove the `music` and `sfx` entries from `script.json`.
