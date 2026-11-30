#!/usr/bin/env python3
"""Numeric QA for a finished short, using FFmpeg's built-in detectors. Run it before any human or critic review.

Usage:
    python qa_short.py out/ep001_final.mp4 [--hold 2.5] [--sheet-every 2] [--allow-black 0-0.2]

Checks (FAIL blocks publishing, WARN needs a look):
    first frame       FAIL if frame 1 is near-black (no fade-ins on Shorts)
    black frames      FAIL on black segments outside --allow-black ranges
    frozen picture    WARN on any still hold > 0.6 s, FAIL > 1.0 s or total > 1 s per 30 s (final --hold excluded)
    dead air          WARN on silence > 0.4 s mid-video, WARN if the first sound starts after 0.15 s
    loudness          FAIL if integrated loudness is outside -15..-13 LUFS or true peak > -1.0 dBTP; WARN if LRA < 3 LU
    format            WARN if not 1080x1920, not 30/60 fps, or longer than 60 s
Writes next to the video:
    <name>_sheet.jpg  contact sheet, one frame every --sheet-every seconds (6 columns, read left to right)
    <name>_phone.jpg  phone-size test: one frame every 3 s at 360 px wide (is it readable on a phone?)
    <name>_qa.json    all measurements
Thresholds follow measurements published in MIT-licensed community skills (echris6/motion-video-kit,
mromidev/claude-animated-shorts, fahniazz/claude-shorts-skills); see references/sources.md.
"""
import argparse
import json
import math
import re
import subprocess
import sys
from pathlib import Path


def run(cmd: list[str]) -> str:
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit(f"Command failed: {' '.join(cmd)}\n{p.stderr[-2000:]}")
    return p.stderr + p.stdout


def probe(path: str) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,r_frame_rate",
         "-of", "json", path], capture_output=True, text=True, check=True).stdout
    data = json.loads(out)
    v = next((s for s in data["streams"] if s["codec_type"] == "video"), {})
    num, den = (v.get("r_frame_rate", "0/1").split("/") + ["1"])[:2]
    return {"duration": float(data["format"]["duration"]), "width": v.get("width"), "height": v.get("height"),
            "fps": round(float(num) / float(den or 1), 2), "has_audio": any(s["codec_type"] == "audio" for s in data["streams"])}


def parse_ranges(text: str) -> list[tuple[float, float]]:
    out = []
    for part in filter(None, (text or "").split(",")):
        a, b = part.split("-")
        out.append((float(a), float(b)))
    return out


def overlaps(seg, ranges):
    return any(seg[0] < b and seg[1] > a for a, b in ranges)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--hold", type=float, default=2.5, help="seconds of intended still end-hold excluded from freeze checks")
    ap.add_argument("--sheet-every", type=float, default=2.0)
    ap.add_argument("--allow-black", default="", help="comma list of planned black ranges, e.g. 12.0-12.3")
    a = ap.parse_args()

    info = probe(a.video)
    dur = info["duration"]
    stem = str(Path(a.video).with_suffix(""))
    results = {"video": a.video, **info, "fail": [], "warn": []}
    fail, warn = results["fail"], results["warn"]

    # One pass for picture and sound detectors.
    af = ["-af", "silencedetect=n=-45dB:d=0.12,ebur128=peak=true"] if info["has_audio"] else ["-an"]
    log = run(["ffmpeg", "-hide_banner", "-nostats", "-i", a.video,
               "-vf", "blackdetect=d=0.04:pix_th=0.10,freezedetect=n=-50dB:d=0.5", *af, "-f", "null", "-"])

    blacks = [(float(s), float(e)) for s, e in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", log)]
    allowed = parse_ranges(a.allow_black)
    bad_black = [b for b in blacks if not overlaps(b, allowed)]
    results["black"] = blacks
    if bad_black:
        fail.append(f"black frames at {', '.join(f'{s:.2f}-{e:.2f}s' for s, e in bad_black)}")

    starts = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", log)]
    ends = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", log)]
    if len(ends) < len(starts):
        ends.append(dur)
    hold_start = max(0.0, dur - a.hold)
    freezes = [(s, min(e, hold_start)) for s, e in zip(starts, ends) if s < hold_start]
    freezes = [(s, e) for s, e in freezes if e - s > 0.0]
    results["freezes"] = freezes
    total_frozen = sum(e - s for s, e in freezes)
    for s, e in freezes:
        d = e - s
        if d > 1.0:
            fail.append(f"picture frozen {d:.2f}s at {s:.2f}s (max 1.0 s; aim for 0.6 s)")
        elif d > 0.6:
            warn.append(f"picture nearly still {d:.2f}s at {s:.2f}s (aim for < 0.6 s: add a push-in, blink or idle)")
    if total_frozen > dur / 30.0 + 1e-6:
        fail.append(f"total frozen time {total_frozen:.2f}s exceeds 1 s per 30 s ({dur / 30:.2f}s allowed)")

    if info["has_audio"]:
        sil_s = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
        sil_e = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
        if len(sil_e) < len(sil_s):
            sil_e.append(dur)
        silences = list(zip(sil_s, sil_e))
        results["silences"] = silences
        for s, e in silences:
            if s <= 0.01 and e > 0.15:
                warn.append(f"first sound starts at {e:.2f}s (aim for < 0.15 s)")
            elif s > 0.3 and e < hold_start and e - s > 0.4:
                warn.append(f"dead air {e - s:.2f}s at {s:.2f}s")
        m_i = re.findall(r"I:\s+(-?[\d.]+) LUFS", log)
        m_lra = re.findall(r"LRA:\s+([\d.]+) LU", log)
        m_tp = re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", log)
        if m_i:
            li, lra = float(m_i[-1]), float(m_lra[-1]) if m_lra else None
            tp = float(m_tp[-1]) if m_tp and m_tp[-1] != "-inf" else -99.0
            results.update(loudness_i=li, loudness_range=lra, true_peak=tp)
            if not -15.0 <= li <= -13.0:
                fail.append(f"integrated loudness {li:.1f} LUFS (target -14 ±1)")
            if tp > -1.0:
                fail.append(f"true peak {tp:.1f} dBTP (max -1.0)")
            if lra is not None and lra < 3.0:
                warn.append(f"loudness range {lra:.1f} LU is flat (aim for >= 3 LU so hits stand out)")
    else:
        warn.append("no audio track")

    y = re.findall(r"YAVG=([\d.]+)", run(["ffmpeg", "-hide_banner", "-i", a.video, "-vf",
                                         "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-frames:v", "1", "-f", "null", "-"]))
    if y:
        results["first_frame_luma"] = float(y[0])
        if float(y[0]) < 26:  # limited-range luma: black is 16
            fail.append("frame 1 is near-black: open on a finished, readable picture")

    if (info["width"], info["height"]) != (1080, 1920):
        warn.append(f"resolution {info['width']}x{info['height']} (expected 1080x1920)")
    if info["fps"] not in (30.0, 60.0, 29.97, 59.94):
        warn.append(f"frame rate {info['fps']}")
    if dur > 60.5:
        warn.append(f"duration {dur:.1f}s is over 60 s")

    for name, every, width in (("sheet", a.sheet_every, 270), ("phone", 3.0, 360)):
        n = max(1, math.ceil(dur / every))
        rows = math.ceil(n / 6)
        out = f"{stem}_{name}.jpg"
        run(["ffmpeg", "-hide_banner", "-y", "-i", a.video, "-vf",
             f"fps=1/{every},scale={width}:-2,tile=6x{rows}:nb_frames={n}:padding=6:color=0x111111",
             "-frames:v", "1", "-q:v", "3", out])
        results[f"{name}_image"] = out

    Path(f"{stem}_qa.json").write_text(json.dumps(results, indent=2))
    print(f"QA for {a.video}: {dur:.2f}s, {info['width']}x{info['height']} @ {info['fps']} fps")
    for f in fail:
        print("  FAIL", f)
    for w in warn:
        print("  WARN", w)
    print(f"  sheet: {results['sheet_image']} (every {a.sheet_every:g}s)   phone test: {results['phone_image']}")
    print("RESULT:", "FAIL" if fail else ("PASS with warnings" if warn else "PASS"))
    sys.exit(1 if fail else 0)


if __name__ == "__main__":
    main()
