#!/bin/bash
# 依目前 game/raw 的遮罩貼圖重算每個頂點的布料旗標，再打包、重建   flags.sh 名稱…
RAW=/home/claude/work/game/raw; mkdir -p /tmp/msk
python3 - "$@" <<'P'
import cv2, sys
for n in sys.argv[1:]: cv2.imread(f'/home/claude/work/game/raw/{n}_m.webp')[:, :, 2].tofile(f'/tmp/msk/{n}.raw')
P
cd /home/claude/work/chars && SD=/tmp/cl5 node clothflag.mjs /tmp/msk $RAW "$@" 2>&1 | cut -c1-160
cd /home/claude/work/game && node pack.mjs 2>&1 | tail -1 && node build.mjs | tail -1
