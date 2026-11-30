# Route A: Real Roblox Footage with Roblox Studio

Use this route when the user wants authentic Roblox avatars, catalog clothing, hair, accessories, and emotes. It needs a Windows or macOS machine. Roblox Studio is free.

## 1. Connect Claude to Studio

Roblox Studio has a built-in MCP server, and Roblox publishes an official plugin (`Roblox/roblox-studio-agent-plugin` on GitHub) that connects Claude to it. Follow the current setup steps in the Creator Hub docs (create.roblox.com/docs/studio/mcp). Once connected, Claude can read the place, insert models, edit scripts, and run Luau in the open Studio window.

## 2. Build the set

Ask Claude (through the MCP) to build the map from the beat list: spawn, houses, obby, props. Free models from the Creator Store work too, but check each model's scripts before using it, since free models sometimes contain unwanted scripts.

## 3. Cast with HumanoidDescription

Any catalog item can dress a rig through a `HumanoidDescription`. Run in a server Script or the Studio command bar:

```lua
local Players = game:GetService("Players")

local function makeActor(name, cfg, cframe)
	local desc = Instance.new("HumanoidDescription")
	desc.Shirt = cfg.shirt or 0              -- catalog asset IDs
	desc.Pants = cfg.pants or 0
	desc.HairAccessory = cfg.hair or ""      -- comma-separated IDs
	desc.HatAccessory = cfg.hat or ""
	desc.Face = cfg.face or 0
	local skin = cfg.skin or Color3.fromRGB(245, 205, 48)
	desc.HeadColor, desc.TorsoColor = skin, skin
	desc.LeftArmColor, desc.RightArmColor = skin, skin
	desc.LeftLegColor, desc.RightLegColor = skin, skin
	local model = Players:CreateHumanoidModelFromDescription(desc, cfg.rig or Enum.HumanoidRigType.R15)
	model.Name = name
	model.Parent = workspace
	model:PivotTo(cframe)
	return model
end
```

To copy a real player's look (with permission, for example your own avatar), use `Players:GetHumanoidDescriptionFromUserId(userId)`.

## 4. Animate

- **Built-in Animation Editor** (free): keyframe poses on the rig, then publish the animation to get an asset ID.
- **Animation plugins:** Moon Animator 2 is the common choice for story channels (paid on the Creator Store).
- **Emotes and catalog animations** cover idle, walk, dance, and wave.
- Play an animation from a script:

```lua
local humanoid = model:FindFirstChildOfClass("Humanoid")
local animator = humanoid:FindFirstChildOfClass("Animator") or Instance.new("Animator", humanoid)
local anim = Instance.new("Animation")
anim.AnimationId = "rbxassetid://YOUR_ANIMATION_ID"
local track = animator:LoadAnimation(anim)
track:Play()
```

Animations must belong to you, your group, or Roblox to play in a running game.

## 5. Cutscene camera (LocalScript in StarterPlayerScripts)

```lua
local TweenService = game:GetService("TweenService")
local StarterGui = game:GetService("StarterGui")
StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false)  -- hide chat, leaderboard, backpack

local cam = workspace.CurrentCamera
cam.CameraType = Enum.CameraType.Scriptable
cam.FieldOfView = 50

local shots = {
	{ from = Vector3.new(0, 6, 14), to = Vector3.new(0, 5, 8), look = Vector3.new(0, 4, 0), time = 2.5 },
	{ from = Vector3.new(6, 5, 8), to = Vector3.new(5, 5, 6), look = Vector3.new(3, 4, 0), time = 2.5 },
}

task.wait(1)
for _, s in ipairs(shots) do
	cam.CFrame = CFrame.lookAt(s.from, s.look)
	local tween = TweenService:Create(cam, TweenInfo.new(s.time, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut),
		{ CFrame = CFrame.lookAt(s.to, s.look) })
	tween:Play()
	tween.Completed:Wait()
end
```

Generate the `shots` table from the same `script.json` beats used by the three.js route, so one script works for both.

## 6. Record

- OBS Studio (free): canvas 1080x1920, a window capture of the Studio play-test viewport, cropped to 9:16. Record at 60 fps with a high bitrate, since the final export recompresses.
- Disable Studio UI overlays before recording, or record a play-test window with the UI hidden by the script above.
- For cinematic lighting, export rigs to Blender with Roblox's official Blender plugin and render there. Claude can drive Blender through `blender-mcp`.

## 7. Finish with the core pipeline

Render the voice with `tts_kokoro.py`, get `words.json`, and either:
- burn captions in an editor (CapCut, DaVinci Resolve), or
- put the recording behind the three.js caption page: load it as a `<video>` element under the caption layer, and in `__renderFrame(t)` set `video.currentTime = t` and return a Promise that resolves on the `seeked` event (`render.mjs` awaits it). Convert the recording to WebM first (`ffmpeg -i rec.mp4 -c:v libvpx-vp9 -crf 30 -b:v 0 rec.webm`) so headless Chromium can decode it.

Then run `mix_audio.py`.

## Rules

- Follow Roblox's Terms of Use and Community Standards, and check Roblox's current rules on videos and monetization.
- Do not show other players' usernames or avatars without consent. Use private servers or Studio.
