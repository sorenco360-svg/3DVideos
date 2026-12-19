"""Build an episode soundtrack with ffmpeg and mux it with the Remotion render.

Usage:
  python3 scripts/episode_mix.py <episode_dir> <timeline.json> <output.mp4> [--whoosh s2,s3,s7]

Inputs : <episode_dir>/build/video_silent.mp4, <episode_dir>/narration/trimmed/sN.wav
Output : H.264 + AAC MP4 at -14 LUFS (YouTube's loudness target).
Music and whooshes are synthesised with ffmpeg, so they're original and royalty-free.
"""
import argparse
import json
import pathlib
import subprocess

ap = argparse.ArgumentParser()
ap.add_argument("episode_dir", type=pathlib.Path)
ap.add_argument("timeline", type=pathlib.Path)
ap.add_argument("output", type=pathlib.Path)
ap.add_argument("--whoosh", default="", help="comma-separated scene ids that start with a whoosh")
a = ap.parse_args()

BUILD = a.episode_dir / "build"
tl = json.loads(a.timeline.read_text())
FPS = tl["fps"]
TOTAL = tl["totalFrames"] / FPS
sc = {s["id"]: s for s in tl["scenes"]}

def run(args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)

# 1) Narration: each clip delayed to its scene's voice start.
inputs, filters, labels = [], [], []
for i, s in enumerate(tl["scenes"]):
    inputs += ["-i", str(a.episode_dir / "narration/trimmed" / f"{s['id']}.wav")]
    ms = round((s["start"] + s["voiceStart"]) / FPS * 1000)
    filters.append(f"[{i}:a]adelay={ms}|{ms},apad[v{i}]")
    labels.append(f"[v{i}]")
filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0,atrim=0:{TOTAL:.3f}[out]")
run([*inputs, "-filter_complex", ";".join(filters), "-map", "[out]", "-ar", "48000", "-ac", "1",
     str(BUILD / "narration.wav")])

# 2) Ambient music bed: slowly breathing A-minor pad + airy noise, with echo for space.
notes = [110.0, 164.81, 220.0, 261.63, 329.63, 440.0]
amps = [0.16, 0.10, 0.12, 0.08, 0.07, 0.03]
terms = "+".join(
    f"{amp}*(0.6+0.4*sin(2*PI*{0.05 + 0.013 * k:.3f}*t+{k}))*sin(2*PI*{f}*t)"
    for k, (f, amp) in enumerate(zip(notes, amps)))
run(["-f", "lavfi", "-i", f"aevalsrc='{terms}':s=48000:d={TOTAL:.3f}",
     "-f", "lavfi", "-i", f"anoisesrc=color=brown:amplitude=0.25:d={TOTAL:.3f}:r=48000",
     "-filter_complex",
     "[0:a]lowpass=f=1800,aecho=0.8:0.7:180|420:0.35|0.22[pad];"
     "[1:a]lowpass=f=500,highpass=f=80,volume=0.35[air];"
     f"[pad][air]amix=inputs=2:normalize=0,afade=t=in:d=1,afade=t=out:st={max(TOTAL - 3, 0):.3f}:d=3,"
     "aformat=channel_layouts=stereo[m]",
     "-map", "[m]", str(BUILD / "music.wav")])

# 3) Whooshes at chosen scene starts.
ids = [x for x in a.whoosh.split(",") if x]
whoosh_path = BUILD / "whoosh.wav"
if ids:
    w_in, w_f, w_l = [], [], []
    for i, sid in enumerate(ids):
        w_in += ["-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.6:d=1.4:r=48000"]
        ms = round(max(sc[sid]["start"] / FPS - 0.45, 0) * 1000)
        w_f.append(f"[{i}:a]highpass=f=300,lowpass=f=2500,afade=t=in:d=0.9,afade=t=out:st=0.9:d=0.5,"
                   f"volume=0.22,adelay={ms}|{ms},apad[w{i}]")
        w_l.append(f"[w{i}]")
    w_f.append(f"{''.join(w_l)}amix=inputs={len(w_l)}:normalize=0,atrim=0:{TOTAL:.3f},"
               "aformat=channel_layouts=stereo[w]")
    run([*w_in, "-filter_complex", ";".join(w_f), "-map", "[w]", str(whoosh_path)])
else:
    run(["-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo:d={TOTAL:.3f}", str(whoosh_path)])

# 4) Mix: duck music under the voice, normalise to -14 LUFS, mux with video.
a.output.parent.mkdir(parents=True, exist_ok=True)
run(["-i", str(BUILD / "video_silent.mp4"), "-i", str(BUILD / "narration.wav"),
     "-i", str(BUILD / "music.wav"), "-i", str(whoosh_path),
     "-filter_complex",
     "[1:a]aformat=channel_layouts=stereo,asplit=2[voice][key];"
     "[2:a]volume=0.55[mus];"
     "[mus][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=600[ducked];"
     "[voice][ducked][3:a]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
     "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
     "-movflags", "+faststart", "-shortest", str(a.output)])
print("done:", a.output)
