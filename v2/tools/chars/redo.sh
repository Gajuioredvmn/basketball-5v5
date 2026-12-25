#!/bin/bash
# 重新匯出球員模型（含腋下切開）：redo.sh 名稱…   → 匯出、修貼圖接縫、放進遊戲、打包
cd /home/claude/work/chars; mkdir -p /tmp/cl /tmp/dump /tmp/rawbak
for n in "$@"; do
  [ -f /tmp/rawbak/$n.bin ] || cp /home/claude/work/game/raw/$n.bin /home/claude/work/game/raw/${n}_*.webp /tmp/rawbak/ 2>/dev/null
  python3 export.py $n 2>&1 | grep "腋下\|verts\|Error\|Trace" | cut -c1-260
  cp /home/claude/work/game/raw/$n.bin /home/claude/work/game/raw/${n}_*.webp texsrc/ && node dump.mjs texsrc /tmp/dump $n > /dev/null 2>&1 && python3 seamfix.py texsrc /tmp/cl $n 2>&1 | tail -1 | cut -c1-160 && cp /tmp/cl/${n}_*.webp /home/claude/work/game/raw/
done
# 匯出完之後還要跑 retex.sh 名稱…（手臂內側掛錯骨頭的頂點、領口袖口滾邊、袖口的頂點距離、布料旗標都在那裡做）
cd /home/claude/work/game && node pack.mjs 2>&1 | tail -1
