#!/usr/bin/env bash
# Run in source/. K2 is the editable reference body and grip.
set -eu
root=${1:?output directory}
shift
mkdir -p "$root"
if [ $# = 0 ]; then set -- p{1..8} q{1..8} c1 c2 k1; fi
node tools/athletes/io.mjs extract "$root/k2" k2 >"$root/k2.log"
for id in "$@"; do
  dir="$root/$id"
  echo "Fitting $id"
  {
    node tools/athletes/io.mjs extract "$dir" "$id" &&
    blender -t 2 -b --factory-startup --python-exit-code 1 -P tools/athletes/hu.py -- "$dir" --grade &&
    node tools/athletes/io.mjs pack "$dir" "$id"
  } >"$root/$id.log" 2>&1 || { echo "Failed $id"; tail -12 "$root/$id.log"; touch "$root/$id.failed"; continue; }
  if [ -f "$root/$id.failed" ]; then unlink "$root/$id.failed"; fi
done
test -z "$(find "$root" -name '*.failed' -print -quit)"
