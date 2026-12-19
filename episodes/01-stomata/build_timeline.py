"""Trim narration clips with ffmpeg and build the scene timeline.

Writes:
  narration/trimmed/sN.wav                       (silence trimmed, 48 kHz mono)
  remotion/src/episodes/stomata/timeline.json    (read by the Remotion composition and mix.sh)
"""
import json
import pathlib
import subprocess

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
FPS = 30
LEAD = {"s1": 3.0}          # seconds before narration starts (title on screen first)
TAIL = {"s7": 4.0}          # seconds after narration ends (end card)
DEFAULT_LEAD, DEFAULT_TAIL = 0.5, 0.9

def dur(path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    return float(out)

trim_dir = HERE / "narration" / "trimmed"
trim_dir.mkdir(exist_ok=True)
scenes, start = [], 0
for i in range(1, 8):
    sid = f"s{i}"
    src, dst = HERE / "narration" / f"{sid}.wav", trim_dir / f"{sid}.wav"
    # trim leading + trailing silence (reverse trick), resample to 48 kHz
    af = ("silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
          "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
          "afade=t=in:d=0.02,areverse,afade=t=in:d=0.08,areverse")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", af,
                    "-ar", "48000", "-ac", "1", str(dst)], check=True)
    d = dur(dst)
    lead, tail = LEAD.get(sid, DEFAULT_LEAD), TAIL.get(sid, DEFAULT_TAIL)
    n_lead, n_voice = round(lead * FPS), round(d * FPS)
    total = n_lead + n_voice + round(tail * FPS)
    scenes.append({
        "id": sid,
        "start": start,
        "duration": total,
        "voiceStart": n_lead,          # frames, relative to scene start
        "voiceFrames": n_voice,
        "text": (HERE / "narration" / f"{sid}.txt").read_text().strip(),
    })
    start += total

timeline = {"fps": FPS, "totalFrames": start, "scenes": scenes}
out = REPO / "remotion" / "src" / "episodes" / "stomata" / "timeline.json"
out.write_text(json.dumps(timeline, indent=2))
for s in scenes:
    print(s["id"], "start", s["start"], "dur", s["duration"], "voice", s["voiceFrames"])
print("total", start, "frames =", round(start / FPS, 2), "s")
