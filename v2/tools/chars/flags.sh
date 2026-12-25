#!/bin/bash
# 依目前 game/raw 的遮罩貼圖重算袖口的頂點距離（vsd.py → /tmp/cl6）和每個頂點的布料旗標，寫進模型檔，再打包、重建   flags.sh 名稱…
set -e; RAW=/home/claude/work/game/raw; mkdir -p /tmp/msk /tmp/cl6; cd /home/claude/work/chars
python3 vsd.py /tmp/cl6 "$@" 2>&1 | sed 's/ask=.*arf=\[[0-9, ]*\]//' | cut -c1-150
python3 - "$@" <<'P'
import cv2, sys
for n in sys.argv[1:]: cv2.imread(f'/home/claude/work/game/raw/{n}_m.webp')[:, :, 2].tofile(f'/tmp/msk/{n}.raw')
P
SD=/tmp/cl6 node clothflag.mjs /tmp/msk $RAW "$@" 2>&1 | cut -c1-160
cd /home/claude/work/game && node pack.mjs 2>&1 | tail -1 && node build.mjs | tail -1
