#!/usr/bin/env python3
"""Mix voiceover, ducked music, and timed SFX onto a silent render, normalized to -14 LUFS.

Usage:
    python mix_audio.py episodes/ep001/script.json out/ep001_silent.mp4 out/ep001_final.mp4 [--dry-run]

Reads from script.json:
    "vo": "vo.wav"
    "music": {"file": "../../assets/music/track.mp3", "gain": 0.22, "offset": 0}
    "sfx": [{"t": 0.0, "file": "../../assets/sfx/whoosh.wav", "gain": 0.9}, ...]
Relative paths resolve against the script.json folder first, then the current directory.
Music loops if shorter than the video and is ducked under the voice with a sidechain compressor.

Requires ffmpeg and ffprobe on PATH.
"""
import json
import shlex
import subprocess
import sys
from pathlib import Path

FMT = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo"


def resolve(p: str, base: Path) -> str:
    cand = base / p
    if cand.exists():
        return str(cand)
    if Path(p).exists():
        return p
    raise FileNotFoundError(f"Audio file not found: {p} (looked in {base} and {Path.cwd()})")


def duration_of(path: str) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
        check=True, capture_output=True, text=True,
    ).stdout.strip()
    return float(out)


def build(script: dict, base: Path, video: str, out: str, dur: float) -> list[str]:
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", video]
    filters, mix = [], []
    idx = 1

    vo_label = None
    if script.get("vo"):
        cmd += ["-i", resolve(script["vo"], base)]
        vo_label = f"{idx}:a"
        idx += 1

    music = script.get("music")
    if music and music.get("file"):
        cmd += ["-stream_loop", "-1", "-i", resolve(music["file"], base)]
        m_in = f"{idx}:a"
        idx += 1
        gain = float(music.get("gain", 0.22))
        offset = float(music.get("offset", 0))
        fade_start = max(0.0, dur - 1.0)
        filters.append(
            f"[{m_in}]{FMT},atrim=start={offset}:duration={dur:.3f},asetpts=PTS-STARTPTS,"
            f"volume={gain},afade=t=out:st={fade_start:.3f}:d=1[mus]"
        )
        if vo_label:
            filters.append(f"[{vo_label}]{FMT},asplit=2[vo][vokey]")
            filters.append("[mus][vokey]sidechaincompress=threshold=0.03:ratio=8:attack=15:release=350[mduck]")
            mix += ["[vo]", "[mduck]"]
        else:
            mix.append("[mus]")
    elif vo_label:
        filters.append(f"[{vo_label}]{FMT}[vo]")
        mix.append("[vo]")

    for n, cue in enumerate(script.get("sfx", [])):
        cmd += ["-i", resolve(cue["file"], base)]
        t = cue.get("t")
        if t is None:
            t = script["beats"][cue["beat"]].get("t", 0) + float(cue.get("offset", 0))
        delay_ms = int(round(float(t) * 1000))
        filters.append(f"[{idx}:a]{FMT},volume={float(cue.get('gain', 0.8))},adelay={delay_ms}:all=1[s{n}]")
        mix.append(f"[s{n}]")
        idx += 1

    if not mix:
        raise SystemExit("Nothing to mix: add vo, music, or sfx to script.json")

    filters.append(
        f"{''.join(mix)}amix=inputs={len(mix)}:duration=longest:normalize=0,"
        f"atrim=duration={dur:.3f},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]"
    )
    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-t", f"{dur:.3f}", "-movflags", "+faststart", out,
    ]
    return cmd


def main() -> None:
    args = [a for a in sys.argv[1:] if a != "--dry-run"]
    if len(args) < 3:
        sys.exit(__doc__)
    script_path, video, out = Path(args[0]), args[1], args[2]
    script = json.loads(script_path.read_text(encoding="utf-8"))
    dur = float(script.get("duration") or 0) if "--dry-run" in sys.argv else duration_of(video)
    cmd = build(script, script_path.parent, video, out, dur)
    if "--dry-run" in sys.argv:
        print(shlex.join(cmd))
        return
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(cmd, check=True)
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
