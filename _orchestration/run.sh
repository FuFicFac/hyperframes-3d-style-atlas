#!/bin/zsh
# Serialises every HyperFrames / headless-Chrome job across builders (one at a time on this 16 GB Mac)
# and sets the environment that makes renders work here. Usage: run.sh <command> [args...]
export HYPERFRAMES_CACHE_DIR="$HOME/.cache/hyperframes-runs"
export TMPDIR="/Volumes/New Home/Builder/3d-style-atlas-125-149/_tmp/"
mkdir -p "$TMPDIR"
free_mb=$(df -k / | tail -1 | awk '{print int($4/1024)}')
if [ "$free_mb" -lt 2500 ]; then
  echo "run.sh: boot disk has only ${free_mb} MB free (< 2500). Not starting. Tell the orchestrator." >&2
  exit 75
fi
exec lockf -k "$HOME/.cache/atlas-125-149.lock" "$@"
