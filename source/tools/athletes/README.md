# 全場 5v5 球員與動作室

臺北和高雄各 10 名，包含替補。場上球員使用 Blender 輸出的網格和 52 根骨頭，各自保留 Meshy 頭部、膚色、球鞋與身材尺寸。身體、球衣、球褲分開製作。手掌和手指共用校準過的握球網格，依球員的骨架位置接合。胡天佑的檔案為 assets/hu50.bin，其餘 19 人為 assets/pro_*.bin。仍須保留原始球員素材供重新建模使用。

## 在動作室檢查

開啟 FullCourt-Studio.html。上排可選球員和動作，換招會從頭播放。按空白鍵可暫停或繼續，左右方向鍵逐格移動，滑鼠拖曳可轉動視角，滾輪可調整遠近。灌籃可用「掛框」查看手指和籃圈的接觸。正式 5 對 5 在 FullCourt-5v5.html。

19 招包含定點投籃、罰球、急停跳投、後仰跳投、交叉運球、晃倒防守者、背後運球、轉身上籃、背打、中距離高拋、反手上籃、拉桿上籃、飛身戰斧扣籃、雙手爆扣、切入上籃、歐洲步、遲疑步、換手變向、後撤步。示範使用相同的遊戲骨架和操控流程，指定進球條件及防守者重心失衡的情境。比賽會考慮位置、速度、攻框角度、體力、防守和球員能力。

切入時鬆開方向再出手可急停跳投，向後拉再出手可後仰。切入至距框約 3.2 至 6.5 公尺時，保持朝框方向、放開衝刺，方向桿推到約一半再投，可高拋。衝刺直切約 4 至 5 公尺出手可戰斧扣籃，再近一點到約 3.4 公尺出手可雙手扣籃。防守者有機會被變向晃倒。轉身後接投籃可轉身上籃，上籃騰空時再按動作鍵可拉桿。實際判定還會檢查收球時機和腳步。

## 在 Blender 檢查

每個檔案對應一名球員。第 1 格為綁定姿勢，第 2 格開始每秒 60 格。時間軸有 19 個獨立片段，片段邊界會直接切換動作。依照隨附的 CSV 設定預覽範圍，可只循環其中一招。切到攝影機視角可跟隨球員移動。球、籃圈和球衣形態鍵都有同步關鍵格。晃倒的片段保留持球人的動作，雙方互動可在動作室查看。

球衣和球褲以骨架及形態鍵控制擺動、褲腳和膝彎。用全身視角或側面檢查鬆量，近距離可檢查腋下、肩膀和手肘。球衣有獨立表面，未啟用逐三角面布料碰撞。

## 重建

在 source 目錄執行，需 Node.js、套件依賴、Blender 4.3、Python、NumPy、Playwright、Chromium 和 Pillow。工具會覆寫輸出目錄及對應的遊戲資產。完成的專案已附資產，只要重新打包時可從 node build.mjs .. --release 開始。

```sh
export PYTHONPATH=test
R=/tmp/court
mkdir -p "$R/k2"
node tools/athletes/io.mjs extract "$R/k2" k2
blender -b --factory-startup --python-exit-code 1 -P tools/athletes/hu.py -- "$R/k2"
node tools/athletes/io.mjs pack "$R/k2" k2
bash tools/athletes/roster.sh "$R"
node build.mjs
python tools/athletes/poses.py "$R"
bash tools/athletes/takes.sh "$R"
python tools/athletes/record_library.py "$R"
blender -b --factory-startup --python-exit-code 1 -P tools/athletes/library.py -- "$R" "$R/exports"
OPENBLAS_NUM_THREADS=1 python tools/athletes/verify_library.py "$R" > "$R/verified"
node build.mjs .. --release
node tools/offline.mjs "$R/FullCourt-Studio.html" --review
node tools/offline.mjs "$R/FullCourt-5v5.html"
```

## 測試範圍

```sh
node build.mjs
python test/proportions.py
python test/drills.py "$R/drills.json"
python test/roster_moves.py
python test/situations.py
python test/roster_rim.py --both
python test/rim_contact.py
python test/dunk_frame.py
python test/spacing.py 120 17
```

drills.py 驗證選招及觸發事件，roster_moves.py 另以練習場輸入驗證。verify_library.py 量測每格手肘和腕部相對髖部的位置及位移變化，灌籃另量手臂、手掌和手指的蒙皮頂點以及球體至傾斜籃圈的間距。負值為檢出的穿透。library.py 在每段選兩個時間點對照 52 個關節，確認 Blender 與遊戲一致。這些檢查未覆蓋任意對抗、衣褲和人體的所有三角面組合。
