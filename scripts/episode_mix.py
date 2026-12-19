"""Build an episode soundtrack with ffmpeg and mux it with the Remotion render.

Usage:
  python3 scripts/episode_mix.py <episode_dir> <timeline.json> <output.mp4>
          [--music track.mp3] [--music-start 0] [--music-gain 0.5]
          [--sfx episodes/NN-topic/sfx.json] [--whoosh s2,s3]

Inputs : <episode_dir>/build/video_silent.mp4, <episode_dir>/narration/trimmed/sN.wav
Output : H.264 + AAC MP4 at -14 LUFS (YouTube's loudness target).

Music  : --music uses a licensed track (looped/trimmed, faded, ducked under the voice).
         Without it, a synthesised ambient pad is used.
SFX    : --sfx is a JSON list of cues, each placed at a scene start plus an offset:
           [{"type": "riser", "scene": "s3", "offset": -1.2, "gain": 0.5}, ...]
         or with an absolute time: {"type": "impact", "at": 12.4}.
         Synthesised types (original, royalty-free): whoosh, riser, impact, boom,
         shimmer, pop, sweep_down, heartbeat, flatline. A cue may instead give "file": "path.wav".
         --whoosh s2,s3 is shorthand for whoosh cues at those scene starts.
"""
import argparse
import json
import pathlib
import subprocess

ap = argparse.ArgumentParser()
ap.add_argument("episode_dir", type=pathlib.Path)
ap.add_argument("timeline", type=pathlib.Path)
ap.add_argument("output", type=pathlib.Path)
ap.add_argument("--music", type=pathlib.Path)
ap.add_argument("--music-start", type=float, default=0.0, help="seconds into the track to start")
ap.add_argument("--music-gain", type=float, default=0.5)
ap.add_argument("--sfx", type=pathlib.Path)
ap.add_argument("--whoosh", default="", help="comma-separated scene ids that start with a whoosh")
a = ap.parse_args()

BUILD = a.episode_dir / "build"
BUILD.mkdir(parents=True, exist_ok=True)
tl = json.loads(a.timeline.read_text())
FPS = tl["fps"]
TOTAL = tl["totalFrames"] / FPS
sc = {s["id"]: s for s in tl["scenes"]}

def run(args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)

# ---------------------------------------------------------------- narration
inputs, filters, labels = [], [], []
for i, s in enumerate(tl["scenes"]):
    inputs += ["-i", str(a.episode_dir / "narration/trimmed" / f"{s['id']}.wav")]
    ms = round((s["start"] + s["voiceStart"]) / FPS * 1000)
    filters.append(f"[{i}:a]adelay={ms}|{ms},apad[v{i}]")
    labels.append(f"[v{i}]")
filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0,atrim=0:{TOTAL:.3f}[out]")
run([*inputs, "-filter_complex", ";".join(filters), "-map", "[out]", "-ar", "48000", "-ac", "1",
     str(BUILD / "narration.wav")])

# ---------------------------------------------------------------- music
music = BUILD / "music.wav"
fade_out = max(TOTAL - 3, 0)
if a.music:
    run(["-stream_loop", "-1", "-ss", f"{a.music_start}", "-i", str(a.music), "-t", f"{TOTAL:.3f}",
         "-af", f"afade=t=in:d=0.6,afade=t=out:st={fade_out:.3f}:d=3,aformat=sample_rates=48000:channel_layouts=stereo",
         str(music)])
else:
    notes = [110.0, 164.81, 220.0, 261.63, 329.63, 440.0]
    amps = [0.16, 0.10, 0.12, 0.08, 0.07, 0.03]
    terms = "+".join(f"{amp}*(0.6+0.4*sin(2*PI*{0.05 + 0.013 * k:.3f}*t+{k}))*sin(2*PI*{f}*t)"
                     for k, (f, amp) in enumerate(zip(notes, amps)))
    run(["-f", "lavfi", "-i", f"aevalsrc='{terms}':s=48000:d={TOTAL:.3f}",
         "-f", "lavfi", "-i", f"anoisesrc=color=brown:amplitude=0.25:d={TOTAL:.3f}:r=48000",
         "-filter_complex",
         "[0:a]lowpass=f=1800,aecho=0.8:0.7:180|420:0.35|0.22[pad];"
         "[1:a]lowpass=f=500,highpass=f=80,volume=0.35[air];"
         f"[pad][air]amix=inputs=2:normalize=0,afade=t=in:d=1,afade=t=out:st={fade_out:.3f}:d=3,"
         "aformat=channel_layouts=stereo[m]",
         "-map", "[m]", str(music)])

# ---------------------------------------------------------------- sound effects
# Each recipe: (lavfi sources, filter chain producing [x]), duration in seconds.
SR = 48000
RECIPES = {
    "whoosh": (1.4, [f"anoisesrc=color=pink:amplitude=0.6:d=1.4:r={SR}"],
               "[0:a]highpass=f=300,lowpass=f=2500,afade=t=in:d=0.9,afade=t=out:st=0.9:d=0.5,volume=0.5[x]"),
    "riser": (1.8, [f"aevalsrc='0.35*sin(2*PI*(120*t+260*t*t))+0.2*sin(2*PI*(240*t+520*t*t))':s={SR}:d=1.8",
                    f"anoisesrc=color=white:amplitude=0.3:d=1.8:r={SR}"],
              "[1:a]highpass=f=1500,volume=0.5[n];[0:a][n]amix=inputs=2:normalize=0,"
              "volume='pow(t/1.8,2.2)':eval=frame,afade=t=out:st=1.7:d=0.1,aecho=0.8:0.6:90:0.3[x]"),
    "impact": (2.5, [f"aevalsrc='0.9*exp(-3.2*t)*sin(2*PI*(58-18*t)*t)':s={SR}:d=2.5",
                     f"anoisesrc=color=brown:amplitude=0.8:d=0.35:r={SR}"],
               "[1:a]lowpass=f=900,afade=t=out:st=0.05:d=0.3,apad=whole_dur=2.5[n];"
               "[0:a][n]amix=inputs=2:normalize=0,aecho=0.8:0.5:120|260:0.3|0.2[x]"),
    "boom": (3.0, [f"aevalsrc='0.8*exp(-1.6*t)*sin(2*PI*42*t)':s={SR}:d=3"], "[0:a]lowpass=f=160[x]"),
    "shimmer": (2.2, [f"aevalsrc='0.12*(sin(2*PI*1760*t)+sin(2*PI*2217*t)+sin(2*PI*2637*t))*(0.5+0.5*sin(2*PI*7*t))':s={SR}:d=2.2"],
                "[0:a]afade=t=in:d=0.4,afade=t=out:st=1.2:d=1.0,aecho=0.8:0.7:140|310:0.4|0.25[x]"),
    "pop": (0.35, [f"aevalsrc='0.5*exp(-28*t)*sin(2*PI*(880-500*t)*t)':s={SR}:d=0.35"], "[0:a]highpass=f=200[x]"),
    "heartbeat": (1.0, [f"aevalsrc='0.9*exp(-14*t)*sin(2*PI*55*t)+0.7*exp(-14*max(t-0.28,0))*sin(2*PI*48*max(t-0.28,0))*gte(t,0.28)':s={SR}:d=1"],
                  "[0:a]lowpass=f=220,volume=1.4[x]"),
    "flatline": (1.6, [f"aevalsrc='0.18*sin(2*PI*1000*t)':s={SR}:d=1.6"], "[0:a]afade=t=in:d=0.02,afade=t=out:st=1.1:d=0.5[x]"),
    "sweep_down": (1.6, [f"anoisesrc=color=pink:amplitude=0.6:d=1.6:r={SR}"],
                   "[0:a]lowpass=f=3000,afade=t=in:d=0.2,afade=t=out:st=0.3:d=1.3,volume=0.45[x]"),
}

cues = []
if a.sfx:
    cues += json.loads(a.sfx.read_text())
cues += [{"type": "whoosh", "scene": sid, "offset": -0.45, "gain": 0.45} for sid in a.whoosh.split(",") if sid]

sfx_path = BUILD / "sfx.wav"
if cues:
    s_in, s_f, s_l = [], [], []
    for i, c in enumerate(cues):
        t = c["at"] if "at" in c else sc[c["scene"]]["start"] / FPS + c.get("offset", 0.0)
        t = max(t, 0.0)
        cue_wav = BUILD / f"sfx_{i}.wav"
        if "file" in c:
            run(["-i", c["file"], "-ar", str(SR), "-ac", "2", str(cue_wav)])
        else:
            _, srcs, chain = RECIPES[c["type"]]
            args = []
            for src in srcs:
                args += ["-f", "lavfi", "-i", src]
            run([*args, "-filter_complex", chain, "-map", "[x]", "-ac", "2", str(cue_wav)])
        s_in += ["-i", str(cue_wav)]
        ms = round(t * 1000)
        s_f.append(f"[{i}:a]volume={c.get('gain', 0.5)},adelay={ms}|{ms},apad[s{i}]")
        s_l.append(f"[s{i}]")
    s_f.append(f"{''.join(s_l)}amix=inputs={len(s_l)}:normalize=0,atrim=0:{TOTAL:.3f},"
               "aformat=channel_layouts=stereo[s]")
    run([*s_in, "-filter_complex", ";".join(s_f), "-map", "[s]", str(sfx_path)])
    for i in range(len(cues)):
        (BUILD / f"sfx_{i}.wav").unlink(missing_ok=True)
else:
    run(["-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=stereo:d={TOTAL:.3f}", str(sfx_path)])

# ---------------------------------------------------------------- final mix
# Music ducks under the voice; SFX sit on top; loudness normalised to -14 LUFS.
run(["-i", str(BUILD / "video_silent.mp4"), "-i", str(BUILD / "narration.wav"),
     "-i", str(music), "-i", str(sfx_path),
     "-filter_complex",
     "[1:a]aformat=channel_layouts=stereo,asplit=2[voice][key];"
     f"[2:a]volume={a.music_gain if a.music else 0.55}[mus];"
     "[mus][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=600[ducked];"
     "[voice][ducked][3:a]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
     "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
     "-movflags", "+faststart", "-shortest", str(a.output)])
print("done:", a.output)
