# Growth Loop

Channels improve by learning from measured results, one change at a time. Ideas adapted from Harishisonline/rblx-animates-skill, fahniazz/claude-shorts-skills and mujtabashamas/viral-reels-skill (all MIT).

## 1. Study winners, not averages

- Learn only from outliers: videos with at least 10 times the channel's subscriber count in views, or at least 5 times the channel's median views.
- Take numbers from data, not impressions. `yt-dlp -J <url>` gives duration, views and upload date; `yt-dlp --write-auto-subs --skip-download <url>` gives the transcript, from which you can measure words per second, the first sentence and the ending.
- Use image review only for qualitative notes (shot sizes, colors, text style).
- A pattern becomes a rule only after it shows up on 3 or more different channels.
- Never copy a script, a shot sequence or a character. Learn the structure, then write your own.

## 2. Read your own retention graph

| What the graph shows | Likely cause | Fix next video |
|---|---|---|
| Cliff in the first 2 s | Hook | New hook family, stronger frame 1 |
| Slow slide through the middle | Pacing | More beats per second, cut a beat |
| Drop just before the payoff | Payoff too late | Move the twist earlier, shorten the setup |
| Low rewatch or loop | Ending | Hard-cut ending or a cleaner loop |
| Good retention, few shares | Send-ability | A more relatable premise or person at stake |

Name the single weakest stage (stop, hold, share, comment) and target only that.

## 3. Experiments

- Change one variable per test (hook family, length, caption preset, voice, ending type).
- At least 3 posts per variant, judged 7 days after upload.
- A variant wins only with about 20% gain on the target metric and no loss on retention.
- At most 3 variants running at a time.

## 4. Lessons file

Keep `LESSONS.md` at the channel root and read it before every new episode. Cap it at 60 lines; merge or delete old lines when it grows.

```
2026-12-04 | hook | Story-first hook beat the question hook 2.1x on 3 posts -> open with the premise stated as fact
2026-12-09 | audio | Music at 7 dB under voice felt loud on phones -> default gap_db 10
```

After 7 days, each video in the channel's top 20% may add up to 3 lines in the form `[area] rule -> evidence`.
