#!/bin/bash
# Generate a voiceover with VibeVoice (installed in /opt/vibevoice by the
# 3DVideos environment's setup script).
# Usage: scripts/voiceover.sh <script.txt> [output_dir] [voice]
# Default voice: en-Davis_man (the project's chosen voice).
set -e
TXT="${1:?Usage: scripts/voiceover.sh <script.txt> [output_dir] [voice]}"
OUT="${2:-voiceovers}"
VOICE="${3:-en-Davis_man}"
exec /opt/vibevoice/env/bin/python /opt/vibevoice/run_realtime.py \
  --model_path /opt/vibevoice/models/VibeVoice-Realtime-0.5B \
  --txt_path "$TXT" --speaker_name "$VOICE" --device cpu --output_dir "$OUT"
