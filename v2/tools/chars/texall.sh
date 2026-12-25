#!/bin/bash
# 全部人物：接縫修補＋領口袖口重畫 → raw → 布料頂點標記 → 打包   （來源＝/home/claude/work/chars/texsrc，沒有就用 /tmp/raw.bak）
set -e; cd /home/claude/work/chars; SRC=/home/claude/work/chars/texsrc; [ -d $SRC ] || cp -r /tmp/raw.bak $SRC; RAW=/home/claude/work/game/raw; U="p1 p2 p3 p4 p5 p6 p7 p8 q1 q2 q3 q4 q5 q6 q7 q8 k1 k2 c1 c2"; O="ch1 ch2 co1 co2 ms rf"
mkdir -p /tmp/dump /tmp/cl /tmp/msk; node dump.mjs $SRC /tmp/dump $U $O; python3 collar.py $SRC /tmp/cl $U & python3 seamfix.py $SRC /tmp/cl $O; wait
cp $SRC/*.bin $RAW/; cp /tmp/cl/*.webp $RAW/; python3 -c "
import cv2,glob,os
for f in glob.glob('$RAW/*_m.webp'): cv2.imread(f)[...,2].tofile('/tmp/msk/'+os.path.basename(f)[:-7]+'.raw')"
node clothflag.mjs /tmp/msk $RAW $U | tail -1; cd /home/claude/work/game && node pack.mjs
