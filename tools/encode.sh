#!/usr/bin/env bash
# Compress one lesson video into 3 quality levels for adaptive streaming (HLS).
#
# Usage:   tools/encode.sh input.mp4 media/<lesson-id>
# Needs:   FFmpeg (https://ffmpeg.org)
#
# What it makes:
#   media/<lesson-id>/master.m3u8        list of the 3 levels (the player reads this first)
#   media/<lesson-id>/720p/ 480p/ 360p/  each level cut into 4-second segments (.ts)
#   media/<lesson-id>/thumb.jpg          picture for the video card
#
# Design choices (from our MS1 report):
#   - Video codec H.264 and audio codec AAC: the most compatible pair (old tablets, school PCs).
#   - Several separate versions (not one version re-encoded live): the player picks one by network speed.
#   - Audio is the same in every level (AAC, 64 kbit/s, mono): when the network is poor,
#     the picture gets worse but the teacher's voice stays clear.
#   - The lowest level (360p) is chosen so that on-screen text can still be read.

set -euo pipefail
IN="$1"
OUT="$2"
mkdir -p "$OUT"

ffmpeg -y -hide_banner -loglevel warning -i "$IN" \
  -filter_complex "[0:v]split=3[a][b][c];[a]scale=-2:720[v720];[b]scale=-2:480[v480];[c]scale=-2:360[v360]" \
  -map "[v720]" -map "[v480]" -map "[v360]" -map 0:a -map 0:a -map 0:a \
  `# ---- video: H.264 ----` \
  -c:v libx264 -profile:v main -preset slow \
  -force_key_frames "expr:gte(t,n_forced*2)" -sc_threshold 0 \
  -b:v:0 1800k -maxrate:v:0 1900k -bufsize:v:0 3600k \
  -b:v:1  800k -maxrate:v:1  850k -bufsize:v:1 1600k \
  -b:v:2  400k -maxrate:v:2  430k -bufsize:v:2  800k \
  `# ---- audio: AAC, same in every level ----` \
  -c:a aac -b:a 64k -ac 1 -ar 48000 \
  `# ---- cut into 4-second segments for streaming (HLS) ----` \
  -f hls -hls_time 4 -hls_playlist_type vod \
  -hls_segment_filename "$OUT/%v/seg_%03d.ts" \
  -master_pl_name master.m3u8 \
  -var_stream_map "v:0,a:0,name:720p v:1,a:1,name:480p v:2,a:2,name:360p" \
  "$OUT/%v/index.m3u8"

# Thumbnail: one frame from second 2, 640 px wide
ffmpeg -y -hide_banner -loglevel warning -ss 2 -i "$IN" -frames:v 1 -update 1 -vf scale=640:-2 -q:v 4 "$OUT/thumb.jpg"

echo "Done: $OUT"
