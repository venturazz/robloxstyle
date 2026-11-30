# Story Formats

Each format lists runtime, word budget, beats with timing, and the ending type. Times assume about 4 words per second. Formats marked with a source are rewritten from MIT-licensed community skills (see `sources.md`); none of their example stories are reused, and you must not copy other channels' scripts or shots either.

Pick the format first, then run the idea gate and scorecard in `retention-playbook.md`.

---

## 1. Rule story ("In this town...")
Source idea: Harishisonline/rblx-animates-skill. Best for Roblox-style. 37 to 57 s, about 160 to 220 words. Ending: callback, no CTA.

| # | Beat | Notes |
|---|---|---|
| 1 | The rule | "In this town, every lie costs you one coin." Stated as fact, picture shows it happening. |
| 2 | How it works | One concrete example. |
| 3 | Small case and huge case | A tiny fib vs a huge lie, and the counter reacts. |
| 4 | The legend | Someone famous for breaking or mastering the rule. |
| 5 | How the town lives with it | A quick funny montage of 2 or 3 shots. |
| 6 | "And me?" | Turn to the narrator or hero. |
| 7 | My person | The friend or family member at stake, with one planted detail. |
| 8 | Stakes | What happens if the counter hits zero. |
| 9 | Three tries | Each attempt bigger and each one fails. |
| 10 | Last card | The desperate final move. |
| 11 | Big moment | The counter spikes or crashes. |
| 12 | Twist | The rule pays off in reverse, using the planted detail. Hard cut on a 3 to 8 word line. |

## 2. "What if" days (DAY 1, DAY 2, DAY 3)
Source idea: celticmatheus/claude-shorts-roblox. Roblox-style. 40 to 45 s. Ending: seamless loop.

| Time | Beat |
|---|---|
| 0 to 2 s | Question title over the strongest image ("What if lag was a superpower?") |
| 2 to 4 s | One proof line that the premise is real in this world |
| 4 to 21 s | DAY 1, DAY 2, DAY 3 cards (`style: "day"`), each day worse; a HUD counter rises; day 3 brings back an earlier character |
| 21 to 24 s | A small turn that improves things slightly |
| 24 to 33 s | The win: 3 fast cuts, bright backgrounds, the counter spikes |
| 33 to 41 s | The other side wins, a "wait... what?" reaction, then rewind to frame 0 in about 0.5 s |

Everything enters with a pop or dust puff, never a fade. Game UI appears in every scene (chat toasts, HUD, shop cards).

## 3. Contrast storyline (rich vs poor, noob vs pro)
Ours. Roblox or Minecraft. 22 to 35 s. Ending: one-word A/B question.

| Time | Beat |
|---|---|
| 0 to 2.5 s | Both sides on screen, the gap stated with a number |
| 2.5 to 8 s | The stronger side mocks the weaker side (one quoted line) |
| 8 to 18 s | The underdog's journey, 3 escalating beats, a counter or HUD showing the gap |
| 18 to 24 s | Reversal: the gap flips with a big visual (door, coins, build) |
| 24 to 28 s | The mocker's reaction |
| last 2 s | "Forgive him? YES or NO" |

## 4. Mocked, then proven right
Source ideas: fahniazz/claude-shorts-skills (formula B) and mromidev/claude-animated-shorts (paradox story). 35 to 60 s. Ending: mid-impact cut or ironic last word.

1. A weird act with a specific number, stated as fact (0 to 3 s): "He filled his whole base with 4,000 buckets of water."
2. Context and a race or contest where only one can win. Plant the danger that will matter later.
3. The doubter mocks it in one quoted line. The hero never explains.
4. Early evidence favors the doubter; the hero loses first and gets a mocking nickname.
5. "Something weird happens": a two-step proof using everyday objects or game mechanics.
6. A quick cut to the rival, still confident.
7. The disaster hits the rival; the weird act saves the hero.
8. One line of the real reason, with an everyday comparison. Do not name the technical term, so viewers name it in the comments.
9. End mid-impact, or on an ironic last word. Only the doubter gets dialogue lines.

## 5. Ladder ("Congratulations, you have built a ___")
Source idea: fahniazz/claude-shorts-skills (ladder formula). Minecraft-style. 30 to 40 s, 95 to 120 words, about 3.2 words/s.

- Second-person hook: "You want to survive the first night."
- Rungs of 5 to 8 s each, linked with "So", "But" or "Except": every failure is shown physically, every fix is "a block plus a place".
- One named enemy mob shows up throughout. Add one false relief.
- Jokes are real game facts.
- A twist rung, then a list of three with a funny last item.
- End on "Congratulations, you have built a ___" as a big pull-back showing every rung, and cut on the last word so it loops to the hook.
- Pictures: each rung is a failure shot plus a timelapse build shot (`animate: true`), with a 1 s hero orbit when a rung gets its name.

## 6. Game "what if" test
Source idea: fahniazz/claude-shorts-skills (what-if formula). Minecraft-style. About 30 s, 120 to 130 words.

| Time | Beat |
|---|---|
| 0 to 4 s | Hook question about a known mechanic with one condition removed |
| 4 to 9 s | The normal rule, shown in 2 shots |
| 9 to 13 s | Two questions that follow from it |
| 13 to 20 s | Test setup |
| 20 to 27 s | Result 1 |
| last 3 s | The twist as the very last words, cut within 0.3 s |

Idea gate: a known mechanic, one hidden condition removed, nobody has clearly answered it, it produces two questions, it is testable, and at least one answer surprises. Disruption ideas: disconnecting mid-action, changing dimension, the world border, tick speed, Peaceful mode, 200 times the normal amount.

## 7. Choice video
Any style. 20 to 30 s. Ending: the reveal plus a "which did you pick?" question.

- Three doors, chests or potions in a row with labels.
- "Which one?" then a 1.5 s pause on a wide shot (viewers comment their pick).
- Reveal each, in order of rising surprise: a trap (debris, lava), a dud, a reward (gold, coins).

## 8. Satisfying build
Source idea: artemnovitckii/claude-animation-skills (minecraft). Minecraft-style. 4 to 15 s, often music-only.

- One build with one payoff, not a whole world.
- Blocks drop in with squash (`animatedBuild`, `order: "ring"`), the last block slams (`slam: true`) with a dust puff and camera kick, the windows light up in steps (`glow: "glass"`), then a pixel title lands (`style: "pixel"`).
- Camera: one slow orbit that cranes down and pushes in, settling after the slam.

## 9. Noob vs pro vs hacker
Roblox or Minecraft. 25 to 40 s. Ending: hacker reveal, hard cut.

- Three builds or runs side by side with rising `rate` and complexity.
- Each gets a title card, the same camera move, and a reaction.
- The hacker's version breaks the rules (a gold sphere, a neon obby), with an evil face and a kick on the reveal.
