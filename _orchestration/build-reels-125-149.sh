#!/bin/zsh
# Adds styles 125–149 to _ALL VIDEOS on Panther: flat copies, "Breakout 125-149" (plain + numbered) and
# "Master Video 01-149" (plain + numbered). Same method as build-reels-113-124.sh: plain reels are stream copies; numbered
# reels burn in the same top-left badge (black 56 % box at 22,22, white Arial Bold 54 px) and are joined to the existing
# 01-124 masters without re-encoding them.
# Run 6 differences: sources are the local build copies on the Mac mini (byte-identical to Panther, verified at delivery),
# intermediates are written locally, and ffmpeg-full is used because the plain Homebrew ffmpeg here has no drawtext.
set -e
export PATH="/opt/homebrew/opt/ffmpeg-full/bin:$PATH"
L="/Volumes/New Home/Builder/3d-style-atlas-125-149"
R="/Volumes/Panther/3D Style Atlas"; A="$R/_ALL VIDEOS"; T="$L/_tmp/reels"; FONT="/System/Library/Fonts/Supplemental/Arial Bold.ttf"
[ -f "$A/Master Video 01-124.mp4" ] && [ -f "$A/Master Video 01-124 - Numbered.mp4" ] || { echo "01-124 masters missing in $A"; exit 1; }
rm -rf "$T"; mkdir -p "$T"; cd "$L"
: > "$T/plain.txt"; : > "$T/num.txt"
for d in 12[5-9]-* 13[0-9]-* 14[0-9]-*; do
  n="${d%%-*}"; src="$L/$d/renders/$d.mp4"
  cp "$src" "$A/$d.mp4"
  echo "file '$A/$d.mp4'" >> "$T/plain.txt"
  w=122
  ffmpeg -v error -y -i "$src" -vf "drawbox=x=22:y=22:w=${w}:h=69:color=black@0.56:t=fill,drawtext=fontfile='$FONT':text='$n':fontsize=54:fontcolor=white:x=22+(${w}-text_w)/2:y=37" \
    -c:v libx264 -preset medium -crf 18 -profile:v high -level 4.0 -pix_fmt yuv420p -r 30 -video_track_timescale 15360 \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart "$T/num-$d.mp4"
  echo "file '$T/num-$d.mp4'" >> "$T/num.txt"
  echo "numbered $d"
done
ffmpeg -v error -y -f concat -safe 0 -i "$T/plain.txt" -c copy -movflags +faststart "$A/Breakout 125-149.mp4"
ffmpeg -v error -y -f concat -safe 0 -i "$T/num.txt"   -c copy -movflags +faststart "$A/Breakout 125-149 - Numbered.mp4"
{ echo "file '$A/Master Video 01-124 - Numbered.mp4'"; cat "$T/num.txt"; } > "$T/master-num.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$T/master-num.txt" -c copy -movflags +faststart "$A/Master Video 01-149 - Numbered.mp4"
{ echo "file '$A/Master Video 01-124.mp4'"; cat "$T/plain.txt"; } > "$T/master-plain.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$T/master-plain.txt" -c copy -movflags +faststart "$A/Master Video 01-149.mp4"
rm -rf "$T"
echo "reels done"
