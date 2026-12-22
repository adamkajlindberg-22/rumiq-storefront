#!/bin/bash
# koda.sh <D|M>: fogar ihop de fem stegen och kodar sajtens filer. Tät nyckelruta (var 15:e) så att filmen följer skrollen mjukt.
cd "$(dirname "$0")"; O=/home/user/rumiq-storefront/assets/video
for k in 1 2 3 4 5; do echo "file 's_$1$k.mp4'"; done > lista_$1.txt
C(){ echo "-c:v libx264 -preset slow -pix_fmt yuv420p -profile:v high -x264-params keyint=${G:-15}:min-keyint=1:scenecut=0:bframes=2:aq-mode=3:deblock=-1,-1 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -an -movflags +faststart"; }
kod(){ ffmpeg -v error -y -r 48 -f concat -i lista_$1.txt -vf "scale=$2:flags=lanczos" -r 48 $(C) -crf $3 -threads ${5:-2} $4; }
if [ "$1" = D ]; then kod D 1920:1080 22 $O/film.mp4 & kod D 2560:1440 23 $O/film-hd.mp4 & kod D 3840:2160 25 $O/film-4k.mp4 & wait
else G=30 kod M 1080:1920 23 $O/film-m.mp4 4; fi
ls -la $O/film*
