#!/usr/bin/env python3
"""Word-level timestamps for captions, using faster-whisper (MIT).

Usage:
    python transcribe_words.py episodes/ep001/vo.wav episodes/ep001/words.json [--model small] [--lang en]

Output: [{"w": "He", "s": 0.12, "e": 0.30}, ...]  (consumed by captions.js mountCaptions)

Install: pip install faster-whisper
"""
import argparse
import json
from pathlib import Path

from faster_whisper import WhisperModel


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("out", nargs="?", default="words.json")
    ap.add_argument("--model", default="small", help="tiny, base, small, medium, large-v3")
    ap.add_argument("--lang", default=None, help="language code, e.g. en; auto-detect if omitted")
    args = ap.parse_args()

    model = WhisperModel(args.model, device="auto", compute_type="int8")
    segments, _info = model.transcribe(args.audio, word_timestamps=True, language=args.lang, vad_filter=True)
    words = [
        {"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)}
        for seg in segments
        for w in (seg.words or [])
        if w.word.strip()
    ]
    Path(args.out).write_text(json.dumps(words, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(words)} words to {args.out}")


if __name__ == "__main__":
    main()
