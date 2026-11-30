# Route A: Real Minecraft Java Footage

## Tools (all free except the game)

| Tool | Use |
|---|---|
| Minecraft Java Edition | The game (license required) |
| Fabric loader + Fabric API | Mod loader |
| Flashback (by Moulberry) | Records a session in the background, then gives a free camera, keyframes, and an in-game video exporter. Check the Modrinth page for supported game versions. |
| Replay Mod | The older alternative with camera paths and rendering |
| Iris Shaders + a free shader pack (for example Complementary or BSL) | Cinematic lighting. Check each pack's license for video use. |
| Distant Horizons | Far terrain for big reveal shots |
| mineflayer + mineflayer-pathfinder | Bot "actors" for scripted scenes (`scripts/mineflayer-actors.mjs`) |
| WorldEdit / Axiom | Fast building of sets |
| OBS Studio | Screen recording if you don't use the mod exporters |

## Workflow

1. **Script first** with `viral-shorts-core` (`script.json`, hook, beats). Generate the voice with `tts_kokoro.py` so you know beat timing before filming.
2. **Build the set** on a local server in creative mode. WorldEdit schematics make sets reusable across episodes.
3. **Cast:** your own player plus bot actors. Bots get skins through a skin plugin on your server, or use player-shaped entities (armor stands, mannequins in recent versions) for static extras.
4. **Choreograph:** convert the beats into `choreo.json` steps (goto, look, chat, jump, sneak, sprint, swing, equip, command) and run `node mineflayer-actors.mjs choreo.json`. Start the Flashback recording before the countdown ends.
5. **Film:** in Flashback or Replay Mod, place camera keyframes per beat: push-ins on faces, low follow shots, orbits on reveals. Export at 1080x1920 (or 2160x3840, then downscale) at 60 fps.
6. **Finish:** run captions through the three.js caption page or an editor, then `mix_audio.py`.

## Server notes

- Bots without accounts need `online-mode=false`. Only do this on a private local server that is not reachable from the internet.
- Give bots operator status only if a step uses commands.
- Freeze time and weather for continuity: `/gamerule doDaylightCycle false`, `/gamerule doWeatherCycle false`, `/time set day`.

## Rules

- Follow Mojang's Usage Guidelines (minecraft.net/usage-guidelines) and the EULA. Videos are allowed; do not sell Mojang assets or imply official endorsement.
- Do not show other players' names or skins from public servers without consent.
- Music from the game is covered by separate rules; check Mojang's article on using Minecraft music before including it.
