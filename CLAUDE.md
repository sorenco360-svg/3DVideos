# 3DVideos

## Voiceovers
- Default voice for all video projects: **en-Davis_man** (VibeVoice Realtime-0.5B). Use another voice only when asked.
- Generate with `scripts/voiceover.sh <script.txt> [output_dir] [voice]`. Output is `<output_dir>/<script name>_generated.wav`.
- VibeVoice is installed in `/opt/vibevoice` by the 3DVideos cloud environment's setup script.
- Voice samples are in `vibevoice_samples/`.

## Video pipeline (Remotion + ffmpeg)
- `remotion/`: Remotion project (React + Three.js via `@remotion/three`). Shared pieces in `remotion/src/common/` (captions, callouts, step lists, legend, title cards, film look, camera helpers); one folder per episode in `remotion/src/episodes/`.
- `episodes/NN-topic/`: script (`script.md`, fact notes), narration (`narration/sN.txt` → `sN.wav`), `build_timeline.py`, `mix.py`, final video in `build/`.
- Steps for an episode:
  1. Write `script.md` and `narration/sN.txt`; generate voice with `scripts/voiceover.sh` (Davis).
  2. `python3 episodes/NN-topic/build_timeline.py` → trims audio, writes `timeline.json` for Remotion.
  3. `cd remotion && npx remotion render src/index.ts <CompositionId> ../episodes/NN-topic/build/video_silent.mp4 --concurrency=4`
  4. `python3 episodes/NN-topic/mix.py` → narration + synthesised music + whooshes, ducking, -14 LUFS, final MP4.
- No GPU in cloud sessions: `remotion.config.ts` uses software WebGL (`swangle`) and the pre-installed Chromium headless shell. Fonts are bundled in `remotion/public/fonts` (the headless browser can't reach Google Fonts).
- Preview while editing: `cd remotion && npx remotion still src/index.ts <CompositionId> out.jpg --frame=N --scale=0.5`.
