#!/usr/bin/env bash
# Final pass on every rendered video: loudness to -14 LUFS (Instagram, LinkedIn, Store all play
# around there), true peak -1 dB, and +faststart so it plays before it fully downloads.
set -euo pipefail
cd "$(dirname "$0")/.."
for tmp in instagram/*.tmp.mp4 microsoft-store/*.tmp.mp4 linkedin/*.tmp.mp4; do
  [ -e "$tmp" ] || continue
  out="${tmp%.tmp.mp4}"
  if ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$tmp" | grep -q .; then
    ffmpeg -v error -y -i "$tmp" -c:v copy -af loudnorm=I=-14:TP=-1:LRA=11 -ar 48000 -c:a aac -b:a 320k -movflags +faststart "$out"
  else
    ffmpeg -v error -y -i "$tmp" -c copy -movflags +faststart "$out"
  fi
  rm -- "$tmp"
  echo "finished $out"
done
