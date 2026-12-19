"""Build the soundtrack with ffmpeg and mux it with the Remotion render.

Inputs : build/video_silent.mp4, narration/trimmed/sN.wav, remotion timeline.json
Output : build/ep01_how_a_leaf_breathes.mp4  (1080p H.264 + AAC, -14 LUFS)

Music and whooshes are synthesised here with ffmpeg, so they're original and
royalty-free.
"""
import json
import pathlib
import subprocess

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
BUILD = HERE / "build"
tl = json.loads((REPO / "remotion/src/episodes/stomata/timeline.json").read_text())
FPS = tl["fps"]
TOTAL = tl["totalFrames"] / FPS
sc = {s["id"]: s for s in tl["scenes"]}

def run(args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)

# 1) Narration: each clip delayed to its scene's voice start.
inputs, filters, labels = [], [], []
for i, s in enumerate(tl["scenes"]):
    inputs += ["-i", str(HERE / "narration/trimmed" / f"{s['id']}.wav")]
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
    f"{a}*(0.6+0.4*sin(2*PI*{0.05 + 0.013 * k:.3f}*t+{k}))*sin(2*PI*{f}*t)"
    for k, (f, a) in enumerate(zip(notes, amps)))
run(["-f", "lavfi", "-i", f"aevalsrc='{terms}':s=48000:d={TOTAL:.3f}",
     "-f", "lavfi", "-i", f"anoisesrc=color=brown:amplitude=0.25:d={TOTAL:.3f}:r=48000",
     "-filter_complex",
     "[0:a]lowpass=f=1800,aecho=0.8:0.7:180|420:0.35|0.22[pad];"
     "[1:a]lowpass=f=500,highpass=f=80,volume=0.35[air];"
     f"[pad][air]amix=inputs=2:normalize=0,afade=t=in:d=3,afade=t=out:st={TOTAL - 5:.3f}:d=5,"
     "aformat=channel_layouts=stereo[m]",
     "-map", "[m]", str(BUILD / "music.wav")])

# 3) Whooshes at the big transitions (dive, close-up, pull back).
whoosh_at = [sc["s2"]["start"] / FPS - 0.5, sc["s3"]["start"] / FPS - 0.4, sc["s7"]["start"] / FPS - 0.4]
w_in, w_f, w_l = [], [], []
for i, t in enumerate(whoosh_at):
    w_in += ["-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.6:d=1.4:r=48000"]
    ms = round(max(t, 0) * 1000)
    w_f.append(f"[{i}:a]highpass=f=300,lowpass=f=2500,afade=t=in:d=0.9,afade=t=out:st=0.9:d=0.5,"
               f"volume=0.22,adelay={ms}|{ms},apad[w{i}]")
    w_l.append(f"[w{i}]")
w_f.append(f"{''.join(w_l)}amix=inputs={len(w_l)}:normalize=0,atrim=0:{TOTAL:.3f},"
           "aformat=channel_layouts=stereo[w]")
run([*w_in, "-filter_complex", ";".join(w_f), "-map", "[w]", str(BUILD / "whoosh.wav")])

# 4) Mix: duck music under the voice, normalise to -14 LUFS, mux with video.
run(["-i", str(BUILD / "video_silent.mp4"), "-i", str(BUILD / "narration.wav"),
     "-i", str(BUILD / "music.wav"), "-i", str(BUILD / "whoosh.wav"),
     "-filter_complex",
     "[1:a]aformat=channel_layouts=stereo,asplit=2[voice][key];"
     "[2:a]volume=0.55[mus];"
     "[mus][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=600[ducked];"
     "[voice][ducked][3:a]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
     "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
     "-movflags", "+faststart", "-shortest", str(BUILD / "ep01_how_a_leaf_breathes.mp4")])
print("done:", BUILD / "ep01_how_a_leaf_breathes.mp4")
