# Free Resources (checked November 2026)

Licenses change. Before using an asset, open its page, confirm the license, and record it in `CREDITS.txt`. CC0 means no attribution needed. CC-BY means credit the author. CC-BY-SA means credit and share derivatives under the same license. Avoid "NC" (non-commercial) licenses on a monetized channel.

## 3D characters and animation

| Resource | License | Use |
|---|---|---|
| Kenney "Blocky Characters" (kenney.nl/assets/blocky-characters) | CC0 | 18 skins, 27 embedded animations. Closest free match to a Roblox look. |
| Kenney 3D packs (city, furniture, nature, platformer kits) | CC0 | Buildings and props |
| Quaternius (quaternius.com), including the Universal Animation Library | CC0 | Low-poly characters, modular outfits, retargetable humanoid animations |
| KayKit by Kay Lousberg (kaylousberg.itch.io) | CC0 | Characters, dungeon, city, furniture |
| Poly Pizza (poly.pizza) | Mixed CC0 / CC-BY | Search engine for low-poly models, filter by license |
| Mixamo (mixamo.com) | Free with Adobe account, royalty-free in your projects, no raw redistribution | Thousands of mocap clips, auto-rigging |
| VRoid Studio | Free tool; you own your models | Anime-style humanoids with hair and clothing editors, exports VRM (load with `@pixiv/three-vrm`) |
| MPFB2 (MakeHuman for Blender) | CC0 output | Realistic humans with clothes and hair |

Ready Player Me shut down on January 31, 2026, so do not plan on it.

## Engines and editors

- **Roblox Studio** (free): real Roblox avatars, the Creator Store with free models, and the built-in Animation Editor. Studio has a built-in MCP server, and Roblox publishes an official plugin that connects Claude to it, so Claude can build scenes and write Luau for you.
- **Blender** (free): highest quality renders. `blender-mcp` (open source) lets Claude drive Blender. Blender can also be scripted headless with Python (`blender -b -P script.py`).
- **Luanti** (formerly Minetest, free, open source): a voxel engine for Minecraft-like footage with its own free texture packs.
- **three.js** (MIT): the code-first route used by these skills.

## Voice, captions, music, SFX

- **Kokoro-82M** TTS (Apache-2.0): good quality on CPU.
- **Piper** TTS (MIT engine, check each voice's license).
- **faster-whisper** (MIT): word-level timestamps for captions.
- **Music:** YouTube Audio Library (free for YouTube; check per track for other platforms), Pixabay Music (check the current Pixabay license), Kevin MacLeod / incompetech (CC-BY).
- **SFX:** Kenney audio packs (CC0), Freesound (filter by CC0), Sonniss GDC bundles (royalty-free).
- **Fonts:** Google Fonts (OFL), for example Luckiest Guy, Bangers, Montserrat Black.

## 2D assets

- Kenney 2D packs (CC0), OpenGameArt (check each license; LPC sprites are CC-BY-SA / GPL).
- LibreSprite (free pixel editor), Krita (free painting), Inkscape (free SVG).
- DragonBones (free) or Spine (paid) for skeletal 2D. The cutout rig in `billboard-2d-in-3d` needs neither.
- Local image generation: ComfyUI with open models on a GPU machine. `rembg` (MIT) removes backgrounds.

## Where Claude helps (free tiers or your subscription)

Claude does not generate raster images or video. It does well at:

- Writing scripts, hooks, titles, and 10 variations of an idea in seconds.
- Writing all the code: three.js scenes, Blender Python, Luau for Roblox Studio (through the Studio MCP), mineflayer bot choreography.
- Drawing vector art directly as SVG: faces, clothing textures, 2D character parts, UI pop-ups, thumbnails elements.
- Procedural textures and pixel art drawn with canvas code, which avoids licensing issues completely.
- Reviewing a script against the retention playbook and tightening it.

## Editors for the final touch (optional)

DaVinci Resolve (free), Kdenlive (free, open source), CapCut (free tier; check what is behind the paywall in your region).
