#!/usr/bin/env bash
set -eu
root=${1:?output directory}
shift
if [ $# = 0 ];then set -- p{1..8} q{1..8} c1 c2 k1 k2;fi
for id in "$@";do
  echo "$id"
  grade=--grade
  if [ "$id" = k2 ];then grade=;fi
  blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/athletes/hu.py -- "$root/$id" --save --take $grade >"$root/$id/build.log" 2>&1 || { tail -15 "$root/$id/build.log";exit 1; }
done
