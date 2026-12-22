#!/bin/bash
# webm (VP9, straight out of playwright) -> H.264 mp4 for a README / release page.
#
#   ./encode.sh <cut> [outdir]      cut = full | short | teaser
#
# Head and tail come from video/<cut>/marks.json, which record.js wrote: head is
# the moment the opening title card went up (everything before it is off-camera
# image warm-up), tail is the last frame of the closing card, before the chat
# pops back into view.
set -euo pipefail
cd "$(dirname "$0")"

CUT="${1:-full}"
OUT_DIR="${2:-.}"
DIR="video/$CUT"
[ -d "$DIR" ] || { echo "no recording at $DIR — run: node record.js $CUT" >&2; exit 1; }

SRC=$(ls "$DIR"/*.webm | head -1)
HEAD=$(python3 -c "import json;print(json.load(open('$DIR/marks.json'))['head'])")
TAIL=$(python3 -c "import json;print(json.load(open('$DIR/marks.json'))['tail'])")
HEAD=$(python3 -c "print(max(0, $HEAD - 0.15))")     # catch the first fade frame
DUR=$(python3 -c "print(round($TAIL - $HEAD, 2))")
FOUT=$(python3 -c "print(round($DUR - 0.7, 2))")

case "$CUT" in
  full)   NAME=rift-recap-demo ;;
  short)  NAME=rift-recap-demo-60s ;;
  teaser) NAME=rift-recap-demo-30s ;;
  *)      NAME="rift-recap-demo-$CUT" ;;
esac

mkdir -p "$OUT_DIR"
echo "[$CUT] $SRC | keep ${HEAD}s..${TAIL}s = ${DUR}s"
VF="fade=t=in:st=0:d=0.45,fade=t=out:st=${FOUT}:d=0.7"

ffmpeg -y -v error -ss "$HEAD" -to "$TAIL" -i "$SRC" \
  -vf "$VF" \
  -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p \
  -profile:v high -level 4.1 -movflags +faststart -an \
  "$OUT_DIR/$NAME.mp4"

ffmpeg -y -v error -ss "$HEAD" -to "$TAIL" -i "$SRC" \
  -vf "scale=1280:720:flags=lanczos,${VF}" \
  -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p \
  -movflags +faststart -an \
  "$OUT_DIR/$NAME-720p.mp4"

for f in "$OUT_DIR/$NAME.mp4" "$OUT_DIR/$NAME-720p.mp4"; do
  printf '  %-34s %6s  %ss\n' "$(basename "$f")" "$(du -h "$f" | cut -f1)" \
    "$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$f")"
done
