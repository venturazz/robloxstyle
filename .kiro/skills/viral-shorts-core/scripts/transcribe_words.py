#!/usr/bin/env python3
"""Word-level timestamps for captions, using faster-whisper (MIT).

Usage:
    python transcribe_words.py episodes/ep001/vo.wav episodes/ep001/words.json --script episodes/ep001/script.json

With --script, Whisper's timings are aligned onto the script's own words (difflib), so captions keep your exact
spelling, names and game terms even when Whisper mishears them or TTS respellings were used.
Keep VAD on and do not pass an initial prompt: prompts have been observed to make Whisper skip the opening.

Output: [{"w": "He", "s": 0.12, "e": 0.30}, ...]  (consumed by captions.js mountCaptions)

Install: pip install faster-whisper
"""
import argparse
import difflib
import json
import re
from pathlib import Path


def norm(w: str) -> str:
    return re.sub(r"[^a-z0-9]", "", w.lower())


def script_words(path: str) -> list[str]:
    s = json.loads(Path(path).read_text(encoding="utf-8"))
    text = s.get("vo_text") or " ".join(b["say"] for b in s.get("beats", []) if b.get("say"))
    return text.split()


def align(script: list[str], heard: list[dict]) -> list[dict]:
    """Map script words onto heard word timings. Unequal blocks share their time span proportionally."""
    a = [norm(w) for w in script]
    b = [norm(h["w"]) for h in heard]
    out = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "insert":
            continue  # Whisper heard extra words that are not in the script
        if i2 - i1 == j2 - j1:
            out += [{"w": script[i1 + k], "s": heard[j1 + k]["s"], "e": heard[j1 + k]["e"]} for k in range(i2 - i1)]
        else:
            # span from the heard block, or squeeze between neighbours when nothing was heard
            if j2 > j1:
                s0, e0 = heard[j1]["s"], heard[j2 - 1]["e"]
            else:
                s0 = heard[j1 - 1]["e"] if j1 > 0 else 0.0
                e0 = heard[j1]["s"] if j1 < len(heard) else s0 + 0.3 * (i2 - i1)
            n = i2 - i1
            step = max(0.05, (e0 - s0) / n)
            out += [{"w": script[i1 + k], "s": round(s0 + k * step, 3), "e": round(s0 + (k + 1) * step, 3)} for k in range(n)]
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("out", nargs="?", default="words.json")
    ap.add_argument("--script", help="script.json to align captions to")
    ap.add_argument("--model", default="small", help="tiny, base, small, medium, large-v3")
    ap.add_argument("--lang", default=None, help="language code, e.g. en; auto-detect if omitted")
    args = ap.parse_args()

    from faster_whisper import WhisperModel

    model = WhisperModel(args.model, device="auto", compute_type="int8")
    segments, _info = model.transcribe(args.audio, word_timestamps=True, language=args.lang, vad_filter=True)
    words = [
        {"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)}
        for seg in segments
        for w in (seg.words or [])
        if w.word.strip()
    ]
    if args.script:
        aligned = align(script_words(args.script), words)
        print(f"Aligned {len(aligned)} script words onto {len(words)} heard words")
        words = aligned
    Path(args.out).write_text(json.dumps(words, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(words)} words to {args.out}")


if __name__ == "__main__":
    main()
