#!/bin/bash
# 領口、袖口滾邊重畫＋頂點布料旗標重算＋打包重建   retex.sh 名稱…   （來源 texsrc、輸出 /tmp/cl5 → game/raw）
cd /home/claude/work/chars && mkdir -p /tmp/cl5 && python3 collar.py texsrc /tmp/cl5 "$@" 2>&1 | tail -${#@} | cut -c1-150
for n in "$@"; do cp /tmp/cl5/${n}_*.webp /home/claude/work/game/raw/; done
bash /home/claude/work/chars/flags.sh "$@" 2>&1 | tail -2
# 註：/tmp/dump/<名稱>.w（頂點屬於手臂的程度）要先用 armw.mjs 產生：
#   (cd /home/claude/work && npx esbuild chars/armw.mjs --bundle --platform=node --format=esm --outfile=/tmp/armw_b.mjs) && node /tmp/armw_b.mjs texsrc /tmp/dump 名稱…
