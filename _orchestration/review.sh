#!/bin/zsh
# review.sh NN-id : contact sheet (6 frames) + check verdicts + size
W="/Volumes/New Home/Builder/3d-style-atlas-125-149"; d="$1"; cd "$W/$d" || exit 1
mkdir -p .review
ffmpeg -v error -y -i "renders/$d.mp4" -vf "fps=1/2.5,scale=640:-1,tile=3x2" -frames:v 1 .review/sheet.jpg
echo "$d: verdicts OK=$(grep -cE 'determinism: OK|deep self-check: OK|mp4-vs-code: OK' renders/checks/RUN.txt)/3  $(grep -E '^audio .*mp4' renders/checks/RUN.txt)"
ffprobe -v error -show_entries format=duration,size -of csv=p=0 "renders/$d.mp4"
df -k / | tail -1 | awk '{print "boot free MB:", int($4/1024)}'
