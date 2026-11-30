# Retention Playbook for Game-Style Shorts

No structure guarantees views. Feeds rank mostly on whether viewers stop scrolling, keep watching, rewatch, and share or comment. Every rule below exists to move one of those numbers. Numbers come from creators who measured winning channels frame by frame (credited in `sources.md`); treat them as starting points and let your own retention graphs overrule them.

Story formulas live in `formats.md`. The review process lives in `critic-loop.md`. Learning from results lives in `growth-loop.md`.

## 1. Idea gate (before writing anything)

Drop an idea unless all of these hold:
- The premise is about something everyone knows (money, school, a sibling, a famous game mechanic).
- Someone the viewer cares about is at stake (a friend, family member, pet, the hero's home).
- The premise can be shown on screen the whole time (a counter, a clock, a HUD value, a visible rule).
- The twist pays off the premise (the rule turns against the person who used it, or saves the underdog).
- It hasn't been done to death: search YouTube (`yt-dlp "ytsearch8:<idea>" --flat-playlist -J`) and drop it if several big-view versions already exist, unless you have a clearly new angle.

Then score the plan with the scorecard in section 10 before building.

## 2. Hook (0 to 3 seconds)

- Use three layers, at least two of them: **picture** (frame 1 explains itself with the sound off), **words** (on-screen text of 7 words or fewer), **sound** (a hit or a voice line within 0.1 s).
- The first spoken line takes under 1.5 s to say.
- The twist word or the stakes land by 2.5 s, with a sharp SFX within 0.5 s of it.
- Write 1 hook per family, then pick the one that works muted:
  - impossible question ("What if your coins doubled every time you lied?")
  - contradiction ("The richest kid in town was the poorest.")
  - cost or stakes ("He had 10 seconds to save his brother.")
  - specific mystery ("Nobody had ever opened door 47.")
  - identity call-out ("POV: you're the only noob on the server.")
  - myth flip ("Lava is not what kills you in this obby.")
  - visual first (open mid-fall, mid-explosion, mid-build).
- Story-first openings (state the strange situation as a fact) beat question hooks in measured comparisons. Prefer "He sold his house for one block" to "Would you sell your house for one block?".
- Write a 0 to 3 s plan next to the title: frame, words, SFX, cuts.
- The hook overlay text must not repeat the spoken words; it adds or sharpens.

## 3. Pacing

- **Cuts:** a new shot every 0.5 to 2.5 s, mean about 1.4 s. Use `"shots"` inside a beat to cut within a line. Vary lengths (no three equal shots in a row) and make the last third about 15% faster than the first.
- **Action:** a key action (gesture, turn, expression swap, prop change) at least every 0.7 s.
- **Real beats change information:** a new element, a number change, a prop swap, a new character. Glows, pulses and color shifts do not count as beats.
- **No frozen picture:** every hold creeps 5 to 10% (`creep`, default 0.07/s), and nobody is ever perfectly still (the life layer in `blocky-character.js`). `qa_short.py` fails any hold over 1 s.
- **Breath:** one slower shot around 60% of the runtime, right before the escalation peaks, then accelerate into the payoff.
- **Open loops:** plant one in the hook and a second around 40% of the runtime. Close both. Never run more than two at once.
- **Cut test:** delete the first third of the script. If it still works, the first third was padding.
- **Over length:** drop a whole beat. Never speed the voice past about 1.3x.

## 4. Camera grammar

- Glides use smootherstep easing (`ease: 'smoother'`, the default) over 0.6 to 1.3 s. A move that would cross more than half the frame width or zoom more than 40% is a hard cut instead.
- Push in harder (about 0.6%/frame for 1 s) on punch words.
- Impacts use `kicks` (sign-flipping, decays in 7 frames), not a smooth wobble. Use `shake` only for rumbles.
- Change angle at least 30 degrees or size at least 1.5x between two shots of the same subject.
- Keep the same side of the line between two characters.
- Moves start before their word and land 0 to 3 frames before it.
- About 60% of shots are single medium close-ups. Over-the-shoulder shots replace profile two-shots. Give every story object its own straight-on insert. Show the aftermath instead of complex physics.
- 9:16 is narrow: two people side by side need the camera far back, so prefer singles. Use `framingDistance(height, fov, fill)` from `shot-kit.js`.
- Lenses: close-ups at FOV 30 to 40 (looks cinematic); 60 and above looks like gameplay. Alternate yaw about 20 degrees shot to shot. Rolls of 4 to 5 degrees for tension (`roll`).
- Eyes sit 28 to 38% from the top of the frame. Leave room in the direction of the gaze.
- Wides and aerials need a foreground element (tree, roof edge, silhouette).

## 5. Acting

- Pose changes land on words: hold, 4-frame anticipation reversing about 15%, a 3-frame attack that hits 12% past the pose on the word, then settle within 5 frames. The template does this automatically through `act()` whenever a beat changes an actor's clip (the motion starts at the beat and hits 0.23 s in).
- The expression swaps 1 frame before the body hit. Hide about half of all swaps in a cut.
- Blinks of 4 frames every 1.8 to 4 s (built in; dead, cool and cry faces skip them).
- The speaker nods on word onsets (`"speaker": "<actor>"` on the beat). Listeners react at half strength, a few frames later.
- Characters cheat about 35 degrees toward the camera in two-person scenes. Nobody stands back-on unless it is the joke.
- Emotion shows in posture: sad = head down, little arm swing; happy = head up, big swing; angry = forward lean.
- Avoid what reads badly in blocky or 2D rigs: precise hand grips, fast fights with many contacts, animals as the lead.

## 6. Voice

- Pace 3.7 to 4.6 words per second overall, first word within 0.1 s, gaps between sentences about 0.15 to 0.2 s. `tts_kokoro.py` prints words/s.
- Pronunciation pass before TTS: respell game words and names in `"pronounce"` (TTS only, captions keep the real spelling), swap heteronyms (live, lead, read, close, tear, record, minute) for unambiguous words, and spell initialisms with spaces ("A F K").
- Generate voice samples (`--samples`) and let the user pick a voice by ear before the full take.
- Do not narrate what the picture already shows; the voice adds what the picture cannot.
- No stock AI phrases ("little did he know", "in a world where", "and that's when everything changed") and no spelled-out morals.

## 7. Captions and text

- Captions: 1 to 3 words per chunk, never across a comma or pause, never ending on a glue word, never splitting a name. Center around 68% of the frame height, inside the safe zone, and never over a mouth or a game sign.
- Presets in `captions.js`: `story`, `bold`, `bounce`, `clean`, `pixel`.
- Minimum type sizes at 1080 px wide (the phone shows the frame at about a third of that):

  | Role | Minimum | Recommended |
  |---|---|---|
  | Hero number or slam word | 140 px | 160 to 200 px |
  | Headline or hook text | 56 px | 80 to 110 px |
  | Captions | 60 px | 80 to 96 px |
  | Labels, HUD | 44 px | 56 to 64 px |
  | Small print (avoid) | 28 px | 32 to 36 px |

- Safe zones at 1080x1920 (keep text and faces out of these margins):

  | Platform | Top | Bottom | Left | Right |
  |---|---|---|---|---|
  | YouTube Shorts | 150 | 350 | 60 | 150 |
  | TikTok | 150 | 320 | 60 | 120 |
  | Instagram Reels | 210 | 340 | 40 | 100 |
  | All three (default) | 210 | 450 | 60 | 150 |

- Keep the premise on screen: a HUD counter (`"counter"` in script.json) with a pop and a ding at every change, game-style chat toasts, or a visible clock.

## 8. Sound

- Voice is king: music bed about 10 dB under the voice (`gap_db`, try 7 to 12), ducked a few dB more while speech plays.
- SFX are peak-normalized by `level`: hero (about 2 per short), normal, subtle. Plan 8 to 20 per 30 s depending on the format; meme-heavy Roblox stories sit at the top of that range.
- Place SFX in word gaps, not on top of stressed words. Whooshes fire on the cut frame. `mix_audio.py` aligns each sound's transient to its cue time automatically.
- Use the same whoosh at most twice per short. At most two SFX overlapping at once.
- Music drops out for 0.3 to 0.6 s right before the payoff (`music.drops`), changes mood with the story, and resolves on the last frame.
- Never rip copyrighted meme sounds or music; they get videos muted or claimed. Record every source in `CREDITS.txt`.
- Master at -14 LUFS, true peak at or below -1 dBTP, with at least 3 LU of loudness range so hits stand out.

## 9. Endings and loops

The ending depends on the format:
- **Rule, what-if, and twist stories:** no call to action. End on a 3 to 8 word callback, reversal or truth line, then hard-cut. Outros cost the most watch time in measured gap reports.
- **Storylines and choice videos:** one short two-option question ("Forgive him? YES or NO").
- **Loops:** cut the last sentence mid-way so the first line completes it, or rewind to frame 0 in about 0.5 s. Use one loop technique per short.
- **Thumbnail-grade final frame (optional):** if the platform uses the last frame as the cover, hold a finished composition for 1.5 to 2.5 s (punchline text at 120 px or more, a clear visual anchor, the channel mark). Keep the voice bridge running over the hold. Never end on black, a lone "Subscribe", or a copy of the hook frame.
- Only promise "Part 2" when it exists or is scheduled.

## 10. Pre-build scorecard (100 points)

Score each item 0 to 10 with one line of evidence. 85 or more: build it. 70 to 84: fix the two weakest items and rescore. Under 70: rework the idea.

1. Hook: stops the scroll muted, stakes by 2.5 s (+1 for a specific number or a named thing)
2. One idea: the whole short is about one premise
3. Payoff: the twist pays off the premise and lands in the last 20%
4. Visual story: every spoken point has a picture; the premise is visible on screen
5. Send-ability: someone would forward it ("this is literally my brother")
6. Retention design: open loops, a beat at least every 0.7 s, breath shot, accelerating end
7. Ending: right ending type for the format, loop or hard cut
8. Accuracy and originality: game facts correct, no copied scripts or shots
9. Caption and text: readable on a phone, inside safe zones
10. Production fit: buildable with the kit in one session

## 11. Packaging

- Title: story formats use 2 to 4 words plus exactly one emoji, 32 characters or fewer, no hashtags in the title. What-if formats use the question with one CAPS keyword ("What if Minecraft had NO gravity???").
- Description: the first line states the premise as a question; put the 2 or 3 main keywords in the first 200 characters; end with a debate question; add 3 to 5 hashtags and the credits your licenses require.
- Fan content disclaimer when you use a game's look: "Fan animation, not affiliated with Roblox Corporation" (or Mojang, Microsoft).
- Pinned comment: an open question, and reply to comments in the first hour.
- Audience setting is honest: if the video is made for children, mark it so on YouTube even though that disables comments.
- Disclose synthetic or AI-assisted content where the platform requires it.
