#!/usr/bin/env python3
"""Generate the voiceover for an episode with Kokoro TTS (Apache-2.0, runs on CPU).

Usage:
    python tts_kokoro.py episodes/ep001/script.json episodes/ep001/vo.wav
    python tts_kokoro.py episodes/ep001/script.json --samples am_adam,am_michael,bm_george,af_heart
        (renders the first two lines in each voice into voice_samples/ so the user can pick by ear)

Reads every beat's "say" field in order (or a top-level "vo_text" string).
Writes vo.wav plus lines.json next to it: [{"beat": 0, "text": "...", "s": 0.0, "e": 1.8}]
so beats can be timed to the voice even before running transcribe_words.py.

Script options (top level of script.json):
    "voice": "am_adam"   Kokoro voice id, e.g. af_heart, af_bella, am_adam, am_michael, bf_emma, bm_george
    "lang": "a"          'a' American English, 'b' British English (see Kokoro docs for others)
    "speed": 1.1         speaking rate
    "gap": 0.08          silence between lines in seconds (0.12-0.2 reads natural; trailing/leading silence is trimmed)
    "pronounce": {"Robux": "Row-bucks", "Obby": "Obbee", "AFK": "A F K"}
                         respellings applied to the TTS text only; captions keep the real spelling
                         (transcribe_words.py --script maps the words back)

Pace targets for game-story shorts: 3.7-4.6 words/s overall, first word within 0.1 s. Do not push "speed" past
about 1.3: shorten the script instead (cut a whole beat, not single words).

Install: pip install kokoro soundfile numpy   (and apt install espeak-ng)
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

SR = 24000


def respell(text: str, table: dict) -> str:
    for word, spoken in (table or {}).items():
        text = re.sub(rf"(?<![\w-]){re.escape(word)}(?![\w-])", spoken, text, flags=re.IGNORECASE)
    return text


def trim_silence(clip, thresh: float = 0.012, keep: float = 0.03):
    idx = np.flatnonzero(np.abs(clip) > thresh)
    if idx.size == 0:
        return clip
    pad = int(keep * SR)
    return clip[max(0, idx[0] - pad): min(len(clip), idx[-1] + pad)]


def synth(pipe, text, voice, speed):
    chunks = []
    for _, _, audio in pipe(text, voice=voice, speed=speed):
        if audio is None:
            continue
        arr = audio.numpy() if hasattr(audio, "numpy") else np.asarray(audio)
        chunks.append(arr.astype(np.float32))
    return trim_silence(np.concatenate(chunks)) if chunks else None


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    script_path = Path(sys.argv[1])
    script = json.loads(script_path.read_text(encoding="utf-8"))
    table = script.get("pronounce", {})

    if script.get("vo_text"):
        lines = [(None, script["vo_text"])]
    else:
        lines = [(i, b["say"]) for i, b in enumerate(script.get("beats", [])) if b.get("say")]
    if not lines:
        sys.exit("No 'say' lines or 'vo_text' found in script.json")

    pipe = KPipeline(lang_code=script.get("lang", "a"))
    speed = float(script.get("speed", 1.1))
    if speed > 1.3:
        print(f"warning: speed {speed} > 1.3 sounds robotic; cut a beat instead")

    if sys.argv[2] == "--samples":
        voices = sys.argv[3].split(",") if len(sys.argv) > 3 else ["am_adam", "am_michael", "bm_george", "af_heart"]
        sample_dir = script_path.parent / "voice_samples"
        sample_dir.mkdir(exist_ok=True)
        text = " ".join(respell(t, table) for _, t in lines[:2])
        for v in voices:
            clip = synth(pipe, text, v, speed)
            if clip is not None:
                sf.write(sample_dir / f"{v}.wav", clip, SR)
                print(f"wrote {sample_dir / (v + '.wav')}")
        print('Pick a voice by ear, then set "voice" in script.json.')
        return

    out_path = Path(sys.argv[2])
    voice = script.get("voice", "am_adam")
    gap = np.zeros(int(SR * float(script.get("gap", 0.14))), dtype=np.float32)

    parts, timings, cursor = [], [], 0.0
    for beat_index, text in lines:
        clip = synth(pipe, respell(text, table), voice, speed)
        if clip is None:
            continue
        start = cursor
        cursor += len(clip) / SR
        timings.append({"beat": beat_index, "text": text, "s": round(start, 3), "e": round(cursor, 3)})
        parts.extend([clip, gap])
        cursor += len(gap) / SR

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out_path, np.concatenate(parts), SR)
    lines_path = out_path.with_name("lines.json")
    lines_path.write_text(json.dumps(timings, indent=1, ensure_ascii=False), encoding="utf-8")
    n_words = sum(len(t.split()) for _, t in lines)
    wps = n_words / max(cursor, 0.01)
    print(f"Wrote {out_path} ({cursor:.2f}s, {wps:.2f} words/s) and {lines_path}")
    if not 3.4 <= wps <= 4.8:
        print("note: pace outside 3.4-4.8 words/s; adjust 'speed' (max ~1.3) or the script length")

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
