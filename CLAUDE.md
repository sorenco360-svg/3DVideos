# 3DVideos

## Video format (default for all videos)
- **Vertical 1080x1920 (9:16)**, YouTube Shorts / Reels style, **under 60 seconds**.
- **Hook within the first 3 seconds**: narration starts at ~0.1 s (`--lead s1=0.1`) and the first frame already shows a striking visual plus a short headline.
- **No subtitles/captions.** Short labels, step panels and headlines are fine.
- **Natural first, then 3D**: open on real footage/photos (the creator's own photos first, otherwise CC BY / CC0 / public-domain stock), show the real microscope view, then cross-fade into the 3D model to explain (`remotion/src/common/RealPhoto.tsx`).
- **No source tags**: don't label shots as real or 3D (no `REAL · …` / `3D MODEL` / `REAL · PHOTOS` badges, no `SourceTag`). Content labels such as "Guard cell" or "Melanin" are fine.
- Stock: prefer Wikimedia Commons (no key needed). Download standard thumbnail sizes from `upload.wikimedia.org/.../thumb/...` (originals get HTTP 429). Avoid CC BY-SA. Record credits in `episodes/NN-topic/CREDITS.md` for the video description.
- **Cinematic sound**: every video gets background music and sound effects where they help.
  - Music: a real cinematic track under a free licence (CC0 / public domain / CC BY, e.g. Kevin MacLeod on Wikimedia Commons; no CC BY-SA, no NC). Credit it in `CREDITS.md`. Choose the mood per scene (mysterious intro, wonder at reveals). Pass with `--music`.
  - SFX: write `episodes/NN-topic/sfx.json` with cues at key moments: `impact`/`boom` on the hook's first frame and big cuts, `riser` before reveals, `whoosh` on zooms and transitions, `pop` when labels appear, `shimmer` for light/sparkle, `sweep_down` into the outro. Keep them under the voice (gain ~0.3–0.6).
- Keep text in the Shorts safe area: below ~230 px from the top, above ~1450 px, and away from the right-hand button column (x > ~900).
- Reference implementation: `remotion/src/episodes/stomata-short/` (composition `Ep01-Stomata-Short`). `episodes/01-stomata/` is the older 16:9 pilot.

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
  2. `python3 scripts/episode_timeline.py episodes/NN-topic remotion/src/episodes/<name>/timeline.json --lead s1=0.1` → trims audio, writes the timeline Remotion reads.
  3. `cd remotion && npx remotion render src/index.ts <CompositionId> ../episodes/NN-topic/build/video_silent.mp4 --concurrency=4`
  4. `python3 scripts/episode_mix.py episodes/NN-topic remotion/src/episodes/<name>/timeline.json episodes/NN-topic/build/<final>.mp4 --music <track> --sfx episodes/NN-topic/sfx.json` → narration + music (ducked under the voice) + SFX cues, -14 LUFS. See the script header for cue format and SFX types.
- Scene code is shared: `remotion/src/episodes/stomata/Scenes.tsx` (3D scenes) and `block.ts` (camera/state for the stoma close-up) work at any frame size.
- No GPU in cloud sessions: `remotion.config.ts` uses software WebGL (`swangle`) and the pre-installed Chromium headless shell. Fonts are bundled in `remotion/public/fonts` (the headless browser can't reach Google Fonts).
- Preview while editing: `cd remotion && npx remotion still src/index.ts <CompositionId> out.jpg --frame=N --scale=0.5`.

## Notes learned
- Wikimedia Commons throttles hard (HTTP 429). Use one request at a time with long back-off; fetch thumbnails for photos (`/thumb/.../1920px-...`) and transcodes for video/audio (`/transcoded/.../<file>.1080p.vp9.webm`, `<file>.mp3`); originals are refused.
- three.js materials that fade during a render must be created with `transparent` already on (toggling it mid-render doesn't take effect in a continuous render, though single stills look fine).
- Check full renders, not just stills: sample frames from the final MP4 with ffmpeg.
