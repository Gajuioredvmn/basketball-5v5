#!/bin/bash
# 球員的領口、袖口整套重做：手臂內側掛錯骨頭的頂點 → 每個頂點屬於手臂的程度 → 領口袖口滾邊重畫 → 袖口的頂點距離 → 頂點布料旗標 → 打包重建
#   retex.sh 名稱…   （貼圖來源 texsrc；貼圖輸出 /tmp/cl5 → game/raw；頂點距離輸出 /tmp/cl6）
# 順序不能換：collar.py、vsd.py 都要用「屬於手臂的程度」（/tmp/dump/<名稱>.w），而那個值是照模型檔裡的權重算的，所以 fixw 要最先；
# vsd.py 要讀 game/raw 裡已經重畫好的遮罩；clothflag.mjs 最後把布料旗標和 vsd.py 的結果一起寫進模型檔。
set -e; cd /home/claude/work/chars; RAW=/home/claude/work/game/raw; mkdir -p /tmp/cl5 /tmp/cl6 /tmp/msk /tmp/dump
node fixw.mjs texsrc "$@" | grep -v "^   "; node fixw.mjs $RAW "$@" | grep -v "^   "
(cd /home/claude/work && npx esbuild chars/armw.mjs --bundle --platform=node --format=esm --outfile=/tmp/armw_b.mjs > /dev/null 2>&1) && node /tmp/armw_b.mjs $RAW /tmp/dump "$@" | cut -c1-120
python3 collar.py texsrc /tmp/cl5 "$@" 2>&1 | grep "袖口" | cut -c1-150
for n in "$@"; do cp /tmp/cl5/${n}_b.webp /tmp/cl5/${n}_n.webp /tmp/cl5/${n}_m.webp $RAW/; done
bash /home/claude/work/chars/flags.sh "$@" 2>&1 | tail -3
