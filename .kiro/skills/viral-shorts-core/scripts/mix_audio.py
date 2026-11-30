#!/usr/bin/env python3
"""Mix voiceover, a ducked music bed and timed SFX onto a silent render, normalized to -14 LUFS.

Usage:
    python mix_audio.py episodes/ep001/script.json out/ep001_silent.mp4 out/ep001_final.mp4 [--dry-run]

script.json fields:
    "vo": "vo.wav"
    "music": {"file": "../../assets/music/track.mp3", "gap_db": 10, "offset": 0,
              "drops": [{"beat": 6, "offset": -0.1, "dur": 0.6}]}      # music cut-outs before a payoff
    "sfx": [{"beat": 3, "offset": 0.0, "file": "../../assets/sfx/whoosh.wav", "level": "normal"}, ...]
        level: "hero" | "normal" | "subtle"  (or "gain_db" to set the peak offset yourself)
        "t" may replace beat/offset. "align": false disables transient alignment for that cue.

Levels (from community measurements, see references/sources.md):
    voice   normalized to -16 LUFS, then the master goes to -14 LUFS / -1.5 dBTP
    music   normalized to (voice - gap_db), default 10 dB under the voice, ducked ~3-6 dB more while speech plays
    sfx     peak-normalized per file: hero -8 dBFS, normal -12 dBFS, subtle -18 dBFS; cues within 0.15 s of the
            previous cue get a further -4.4 dB (x0.6); 5 ms fade-in; 150 Hz high-pass; each cue is shifted so its
            transient (first sample >= 50% of peak) lands exactly on the cue time
Relative paths resolve against the script.json folder first, then the current directory.
Requires ffmpeg and ffprobe on PATH.
"""
import array
import json
import math
import shlex
import subprocess
import sys
from pathlib import Path

FMT = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo"
SFX_PEAK = {"hero": -8.0, "normal": -12.0, "subtle": -18.0}
VO_LUFS = -16.0


def resolve(p: str, base: Path) -> str:
    cand = base / p
    if cand.exists():
        return str(cand)
    if Path(p).exists():
        return p
    raise FileNotFoundError(f"Audio file not found: {p} (looked in {base} and {Path.cwd()})")


def duration_of(path: str) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
                         check=True, capture_output=True, text=True).stdout.strip()
    return float(out)


def analyze(path: str) -> tuple[float, float]:
    """Return (peak dBFS, transient onset seconds) by decoding to 16-bit mono PCM."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "48000", "-f", "s16le", "-"],
                         check=True, capture_output=True).stdout
    pcm = array.array("h")
    pcm.frombytes(raw[: len(raw) - len(raw) % 2])
    if not pcm:
        return -99.0, 0.0
    peak = max(abs(min(pcm)), abs(max(pcm))) or 1
    half = peak * 0.5
    onset = next((i for i, s in enumerate(pcm) if abs(s) >= half), 0)
    return 20 * math.log10(peak / 32768.0), onset / 48000.0


def cue_time(cue: dict, script: dict) -> float:
    if cue.get("t") is not None:
        return float(cue["t"])
    return float(script["beats"][cue["beat"]].get("t", 0)) + float(cue.get("offset", 0))


def build(script: dict, base: Path, video: str, out: str, dur: float, analyze_fn=analyze) -> list[str]:
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", video]
    filters, mix = [], []
    idx = 1
    vo_key = None

    if script.get("vo"):
        cmd += ["-i", resolve(script["vo"], base)]
        filters.append(f"[{idx}:a]{FMT},loudnorm=I={VO_LUFS}:TP=-2:LRA=11,{FMT},asplit=2[vo][vokey]")
        mix.append("[vo]")
        vo_key = "[vokey]"
        idx += 1

    music = script.get("music")
    if music and music.get("file"):
        cmd += ["-stream_loop", "-1", "-i", resolve(music["file"], base)]
        gap = float(music.get("gap_db", 10))
        offset = float(music.get("offset", 0))
        drops = []
        for d in music.get("drops", []):
            t0 = cue_time(d, script)
            drops.append(f"between(t,{t0:.3f},{t0 + float(d.get('dur', 0.5)):.3f})")
        drop_expr = f",volume='if({'+'.join(drops)},0,1)':eval=frame" if drops else ""
        chain = (f"[{idx}:a]{FMT},atrim=start={offset}:duration={dur:.3f},asetpts=PTS-STARTPTS,"
                 f"loudnorm=I={VO_LUFS - gap}:TP=-3:LRA=11,{FMT}{drop_expr},"
                 f"afade=t=out:st={max(0.0, dur - 1.0):.3f}:d=1")
        if vo_key:
            filters.append(chain + "[mus]")
            filters.append(f"[mus]{vo_key}sidechaincompress=threshold=0.05:ratio=4:attack=20:release=400:makeup=1[mduck]")
            mix.append("[mduck]")
        else:
            filters.append(chain + "[mduck]")
            mix.append("[mduck]")
        idx += 1
    elif vo_key:
        filters.append(f"{vo_key}anullsink")

    cues = sorted(script.get("sfx", []), key=lambda c: cue_time(c, script))
    prev_t = -10.0
    for n, cue in enumerate(cues):
        path = resolve(cue["file"], base)
        cmd += ["-i", path]
        t = cue_time(cue, script)
        peak_db, onset = analyze_fn(path)
        target = cue.get("gain_db")
        target = float(target) if target is not None else SFX_PEAK.get(cue.get("level", "normal"), -12.0)
        gain_db = target - peak_db
        if t - prev_t < 0.15:
            gain_db += 20 * math.log10(0.6)
        prev_t = t
        start = max(0.0, t - (onset if cue.get("align", True) else 0.0))
        delay_ms = int(round(start * 1000))
        filters.append(f"[{idx}:a]{FMT},highpass=f=150,afade=t=in:d=0.005,volume={gain_db:.2f}dB,adelay={delay_ms}:all=1[s{n}]")
        mix.append(f"[s{n}]")
        idx += 1

    if not mix:
        raise SystemExit("Nothing to mix: add vo, music, or sfx to script.json")

    filters.append(
        f"{''.join(mix)}amix=inputs={len(mix)}:duration=longest:normalize=0,"
        f"atrim=duration={dur:.3f},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")
    cmd += ["-filter_complex", ";".join(filters), "-map", "0:v", "-map", "[aout]",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            "-t", f"{dur:.3f}", "-movflags", "+faststart", out]
    return cmd


def main() -> None:
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 3:
        sys.exit(__doc__)
    script_path, video, out = Path(args[0]), args[1], args[2]
    script = json.loads(script_path.read_text(encoding="utf-8"))
    dry = "--dry-run" in flags
    dur = float(script.get("duration") or 0) if dry else duration_of(video)
    cmd = build(script, script_path.parent, video, out, dur, analyze_fn=(lambda p: (-6.0, 0.0)) if dry else analyze)
    if dry:
        print(shlex.join(cmd))
        return
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(cmd, check=True)
    print(f"Wrote {out}. Next: python qa_short.py {out}")


if __name__ == "__main__":
    main()
