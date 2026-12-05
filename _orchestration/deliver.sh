#!/bin/zsh
# deliver.sh NN-id : copy a reviewed demo to Panther and verify the MP4 byte for byte
W="/Volumes/New Home/Builder/3d-style-atlas-125-149"; P="/Volumes/Panther/3D Style Atlas"; d="$1"
[ -d "$P" ] || { echo "Panther not mounted"; exit 1; }
rsync -a --exclude '.review' --exclude '._*' --exclude '.DS_Store' "$W/$d/" "$P/$d/" && cmp "$W/$d/renders/$d.mp4" "$P/$d/renders/$d.mp4" && echo "$d on Panther, mp4 identical"
