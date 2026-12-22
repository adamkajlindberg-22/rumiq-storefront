#!/bin/bash
# namn fil -> hämta, dela i rutor, kontaktkarta
cd "$(dirname "$0")"; curl -s -m 100 -o $1.mp4 "$2"; mkdir -p k_$1; ffmpeg -v error -y -i $1.mp4 k_$1/%03d.png
ffprobe -v error -show_entries stream=width,height,r_frame_rate,nb_frames -of compact $1.mp4 | head -1
W=${3:-640}; ffmpeg -v error -y -i $1.mp4 -vf "select='not(mod(n\,6))',scale=$W:-2,tile=${4:-3x4}" -frames:v 1 -q:v 3 $1_karta.jpg
