# Critic Loop

The builder (the agent that wrote the scene) is a poor judge of its own work, because it remembers what it meant to show. A fresh critic that only sees the output catches what viewers see. Idea adapted from echris6/motion-video-kit (MIT), with review rules from fahniazz/claude-shorts-skills (MIT).

## When

1. **Stills round (before the full render):** `node kit/render.mjs --url ... --stills auto --out out/epNNN_stills/` produces one still per shot and `sheet.jpg`.
2. **Final round (after mixing):** `python kit/qa_short.py out/epNNN_final.mp4` must PASS first. Its `_sheet.jpg`, `_phone.jpg` and `_qa.json` go to the critic.

## How

1. Dispatch a **new** sub-agent for every round (in Kiro: `invoke_sub_agent` with `general-task-execution`). Give it only:
   - the brief: format, hook, target audience, the beat list with times (no code, no reasoning about why things were built a certain way);
   - the file paths of the sheet images, the phone test, the QA JSON, and the stills folder;
   - the rubric below and the required report format.
2. The critic looks at the images itself (it can open image files) and writes its report.
3. The builder fixes the **top 3** issues only, re-renders only the affected range (`--from`/`--to` or a stills subset), and a **new** critic verifies.
4. Stop when the verdict is SHIP, or after 2 full rounds plus 1 verification round. More rounds gave diminishing returns in measured use; at that point ask the user.
5. Keep a ledger in `episodes/epNNN/REVIEW.md`: one row per round with artifact, findings, changes, result.

## Rubric (score 0 to 10, pass mark 8.5 average, and no single item below 7)

1. **Hook:** frame 1 and the first 2.5 s explain the premise with the sound off.
2. **Clarity:** each shot shows what the line is saying at that moment, without spoiling the next beat.
3. **Staging:** faces readable, nobody cut by the frame edge, nobody blocked, eyelines correct, feet on the ground.
4. **Acting:** poses change on words, expressions match the line, nobody frozen.
5. **Camera and pacing:** varied shot sizes, cuts land on words, no static or idle stretch, last third faster.
6. **Text:** captions and titles readable at phone size, inside safe zones, not covering faces.
7. **Payoff and ending:** the twist reads instantly, ending type fits the format.

## Report format the critic must use

```
VERDICT: SHIP | REVISE | REJECT
SCORES: hook 8, clarity 7, staging 9, acting 6, camera 8, text 9, payoff 8 (avg 7.9)
DEFECTS (worst first, max 8):
1. WHERE: 4.20-5.10 s (shot 3)  PROBLEM: hero's head cut by the top edge
   CHANGE: pull the camera back ~15% or lower the look point 0.4  KEEP: the push-in and timing
2. ...
TOP 3 FIXES: 1, 4, 2
```

Every defect has WHERE (seconds or frames), PROBLEM, CHANGE and KEEP. Reports stay under 500 words. In verification rounds, the critic marks each earlier item FIXED, PARTLY or STILL PRESENT, lists any new regressions, and ends with SHIP or ONE MORE PASS.

## Rules

- Fix the largest gap first. Strong later sections do not make up for a weak opening.
- The critic never edits files and never sees the builder's reasoning.
- Never publish anything. The final approval gate belongs to the user.
