#!/usr/bin/env bash
# 重做球員的手（在 source/ 執行，需 Blender 5 的 bpy、NumPy、Pillow）：低模 → Blender 細模 → src/hand-shape.js 與 ../assets/hand.webp
set -eu
mkdir -p /tmp/hand; cp tools/athletes/hand-dump.mjs ./.dump.mjs; node .dump.mjs; unlink ./.dump.mjs
PY=${PY:-python3}; $PY -W ignore tools/athletes/hand.py 5; (cd tools/athletes && $PY -W ignore hand_bake.py)
{ echo '// tools/athletes/hand.py 產生：手的每個點（毫米）。不要手改'; printf 'export default '; cat /tmp/hand/shape.json; echo ';'; } > src/hand-shape.js
cp /tmp/hand/hand.webp ../assets/hand.webp
