#!/usr/bin/env python3
"""Generate the voiceover for an episode with Kokoro TTS (Apache-2.0, runs on CPU).

Usage:
    python tts_kokoro.py episodes/ep001/script.json episodes/ep001/vo.wav

Reads every beat's "say" field in order (or a top-level "vo_text" string).
Writes vo.wav plus lines.json next to it: [{"beat": 0, "text": "...", "s": 0.0, "e": 1.8}]
so beats can be timed to the voice even before running transcribe_words.py.

Script options (top level of script.json):
    "voice": "am_adam"   Kokoro voice id, e.g. af_heart, af_bella, am_adam, am_michael, bf_emma, bm_george
    "lang": "a"          'a' American English, 'b' British English (see Kokoro docs for others)
    "speed": 1.1         speaking rate
    "gap": 0.08          silence between lines in seconds

Install: pip install kokoro soundfile numpy   (and apt install espeak-ng)
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

SR = 24000


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    script_path, out_path = Path(sys.argv[1]), Path(sys.argv[2])
    script = json.loads(script_path.read_text(encoding="utf-8"))

    if script.get("vo_text"):
        lines = [(None, script["vo_text"])]
    else:
        lines = [(i, b["say"]) for i, b in enumerate(script.get("beats", [])) if b.get("say")]
    if not lines:
        sys.exit("No 'say' lines or 'vo_text' found in script.json")

    pipe = KPipeline(lang_code=script.get("lang", "a"))
    voice = script.get("voice", "am_adam")
    speed = float(script.get("speed", 1.1))
    gap = np.zeros(int(SR * float(script.get("gap", 0.08))), dtype=np.float32)

    parts, timings, cursor = [], [], 0.0
    for beat_index, text in lines:
        chunks = []
        for _, _, audio in pipe(text, voice=voice, speed=speed):
            if audio is None:
                continue
            arr = audio.numpy() if hasattr(audio, "numpy") else np.asarray(audio)
            chunks.append(arr.astype(np.float32))
        if not chunks:
            continue
        clip = np.concatenate(chunks)
        start = cursor
        cursor += len(clip) / SR
        timings.append({"beat": beat_index, "text": text, "s": round(start, 3), "e": round(cursor, 3)})
        parts.extend([clip, gap])
        cursor += len(gap) / SR

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out_path, np.concatenate(parts), SR)
    lines_path = out_path.with_name("lines.json")
    lines_path.write_text(json.dumps(timings, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {out_path} ({cursor:.2f}s) and {lines_path}")

    if script.get("sync", True) and not script.get("vo_text"):
        sync_script(script, timings, cursor)
        script_path.write_text(json.dumps(script, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Synced beat times in {script_path} (set \"sync\": false to disable)")


def sync_script(script: dict, timings: list, vo_end: float) -> None:
    """Move each speaking beat to the start of its line, and retime titles/sfx that reference a beat.

    Titles and sfx may use {"beat": 3, "offset": 0.2} instead of a fixed "t".
    Beats without a "say" line keep their offset from the previous speaking beat.
    """
    beats = script.get("beats", [])
    starts = {tm["beat"]: tm["s"] for tm in timings}
    old = [b.get("t", 0.0) for b in beats]
    prev_old, prev_new = 0.0, 0.0
    for i, b in enumerate(beats):
        if i == 0:
            b["t"] = 0.0
        elif i in starts:
            b["t"] = starts[i]
        else:
            b["t"] = round(prev_new + (old[i] - prev_old), 3)
        prev_old, prev_new = old[i], b["t"]
    for item in script.get("titles", []) + script.get("sfx", []):
        if "beat" in item and 0 <= item["beat"] < len(beats):
            item["t"] = round(beats[item["beat"]]["t"] + float(item.get("offset", 0)), 3)
    if script.get("auto_duration", True):
        script["duration"] = round(max(vo_end + float(script.get("tail", 0.8)), beats[-1]["t"] + 0.5 if beats else 0), 2)


if __name__ == "__main__":
    main()
