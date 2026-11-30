# Sources and Credits

Version 2 of these skills folds in techniques from public community skills, studied in November 2026. Text was rewritten in our own words; code was written fresh unless noted. MIT-licensed work is credited below as its license requires. Ideas from non-MIT repositories were used only as ideas, with no text or code copied.

## MIT-licensed (ideas, numbers and adapted structure)

| Repository | Copyright | What we took |
|---|---|---|
| mromidev/claude-animated-shorts | (c) 2026 Mr omi | Post order and ranges (ink, lens blur per shot size, bloom), ink line widths by distance, camera glide and push-in numbers, blink timing, word-keyed audio ideas, frame QA checks |
| fahniazz/claude-shorts-skills | (c) 2026 Fahni; portions (c) 2026 Mr omi | Staging gate codes (mccheck), framing rules, acting measurements, critic rubric and 2-round cap, FX self-test, caption chunking and safe zones, SFX transient alignment, Minecraft ladder and what-if formulas, lessons file |
| Harishisonline/rblx-animates-skill | (c) 2026 Harish Pradhan | Hit envelope (anticipation, overshoot, settle), cut rhythm, voice pace targets, meme SFX placement, music-bed level, "In this town" rule-story structure, ending rule, approval gates, growth loop |
| BetaVersionHQ/beta-version-blox-studio | (c) 2026 Beta Version | "Everything the script names is on screen", mood switches by runtime, voice and bed levels, still-per-shot sheet before rendering |
| celticmatheus/claude-shorts-roblox | (c) 2026 celticmatheus | "What if" DAY 1/2/3 structure, day cards, game UI in every scene, rewind loop, caption band, fan-animation disclaimer |
| artemnovitckii/claude-animation-skills | (c) 2026 Artem Novitckii | Block drop and squash curve, ring build order, final slam with dust puff, stepped window light, pixel title motion |
| thuann-vn/claude-3d-animated-shorts | (c) 2026 thuann-vn; (c) mromidev | Story-first hook evidence, screen-constant outline idea, grade targets, avoid list, voice-stretch cap |
| cumalibilgic/cinematic-3d-video | (c) 2026 Cumali Bilgiç | Renderer design: GPU probe with SwiftShader fallback, JPEG capture, anti-throttling flags, partial-file rename, parallel worker blocks, stills sheet, check mode |
| echris6/motion-video-kit | (c) 2026 echris6 | Independent critic loop, frozen-time thresholds, SFX level method, loudness-range target |
| mujtabashamas/viral-reels-skill | (c) 2026 mujtabashamas | Hook families, open loops, scorecard thresholds, send-ability, cut test, retention diagnosis map |
| AgriciDaniel/claude-shorts | (c) 2026 Daniel Agrici | Caption presets, per-platform safe zones, hook overlay rule, hook scoring bonuses |

Each of these is distributed under the MIT License; the full license text is in each repository (`https://github.com/<owner>/<repo>/blob/main/LICENSE`). If you later copy code or text from them verbatim, include their copyright notice and license with it.

## Ideas only (no text or code copied)

| Repository | License | Ideas |
|---|---|---|
| adnvli/roblox-cinematic-animation | AGPL-3.0 | Leave fast and arrive slow, joint overlap, moving holds, 30-degree rule, cut on action, varied shot lengths, eye-line placement |
| coleam00/hyperframes-ai-video-generation | none stated | Beats must change information, minimum type sizes, thumbnail-grade final frame, SFX caps, pronunciation pass, metadata rules |

## Other skills worth knowing

- **Blender routes:** Harishisonline/rblx-animates-skill and BetaVersionHQ/beta-version-blox-studio (Roblox-style blocky shorts in Blender); dillydog580/animate-roblox-characters (R6/R15 animation in Blender).
- **Roblox Studio animation:** adnvli/roblox-cinematic-animation, japalarp-creator/roblox-moon-animator-skill, 1nird/animations-cutscenes-skill.
- **Remotion:** the official `remotion-dev/skills` (install with `npx remotion skills`), useful if you prefer React compositions over our plain three.js pages.
- **Minecraft engines:** fahniazz/claude-shorts-skills ships a Remotion + three.js Minecraft engine with a staging gate; PrismarineJS/prismarine-viewer renders real worlds from mineflayer bots (it uses Mojang textures, so check the licensing before monetizing).
