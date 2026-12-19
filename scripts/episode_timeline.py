"""Trim an episode's narration clips with ffmpeg and write its scene timeline.

Usage:
  python3 scripts/episode_timeline.py <episode_dir> <timeline.json> [--lead s1=0.1] [--tail s7=1.5]
          [--default-lead 0.3] [--default-tail 0.5] [--fps 30]

Reads <episode_dir>/narration/sN.txt + sN.wav (N = 1, 2, …), writes
<episode_dir>/narration/trimmed/sN.wav and the timeline JSON that Remotion and
episode_mix.py read.
"""
import argparse
import json
import pathlib
import subprocess

ap = argparse.ArgumentParser()
ap.add_argument("episode_dir", type=pathlib.Path)
ap.add_argument("timeline", type=pathlib.Path)
ap.add_argument("--lead", action="append", default=[], help="sN=seconds before narration")
ap.add_argument("--tail", action="append", default=[], help="sN=seconds after narration")
ap.add_argument("--default-lead", type=float, default=0.3)
ap.add_argument("--default-tail", type=float, default=0.5)
ap.add_argument("--fps", type=int, default=30)
a = ap.parse_args()
lead = {k: float(v) for k, v in (x.split("=") for x in a.lead)}
tail = {k: float(v) for k, v in (x.split("=") for x in a.tail)}

def dur(path):
    return float(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]))

nar = a.episode_dir / "narration"
(nar / "trimmed").mkdir(exist_ok=True)
ids = sorted((p.stem for p in nar.glob("s*.txt")), key=lambda s: int(s[1:]))
af = ("silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
      "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
      "afade=t=in:d=0.02,areverse,afade=t=in:d=0.08,areverse")
scenes, start = [], 0
for sid in ids:
    dst = nar / "trimmed" / f"{sid}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(nar / f"{sid}.wav"), "-af", af,
                    "-ar", "48000", "-ac", "1", str(dst)], check=True)
    n_lead = round(lead.get(sid, a.default_lead) * a.fps)
    n_voice = round(dur(dst) * a.fps)
    total = n_lead + n_voice + round(tail.get(sid, a.default_tail) * a.fps)
    scenes.append({"id": sid, "start": start, "duration": total, "voiceStart": n_lead,
                   "voiceFrames": n_voice, "text": (nar / f"{sid}.txt").read_text().strip()})
    start += total

a.timeline.parent.mkdir(parents=True, exist_ok=True)
a.timeline.write_text(json.dumps({"fps": a.fps, "totalFrames": start, "scenes": scenes}, indent=2))
for s in scenes:
    print(s["id"], "start", s["start"], "dur", s["duration"], "voice", s["voiceFrames"])
print("total", start, "frames =", round(start / a.fps, 2), "s")
