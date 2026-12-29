# 新球隊的球員怎麼做

每一位都分開做再接起來，沒有整個人一次生出來的模型：

1. **光頭素體**：`meshy_team.py`／`meshy_head.py` 先畫一張光頭正面半身像（臉型、鼻子、耳朵、鬍子各自不同），再做成 3D 頭。
2. **頭**：`front.py` 算正面圖、`land.py` 找臉部位置，`headlow.py`（Blender）減到約 8,200 個三角形、重新攤貼圖、烘細節，眼睛是另外的眼球。
3. **接到身體上**：`headjoin.py` 把頭接到比例相近的身體，`source/tools/athletes/` 的流程接著產生 Blender 身體、球衣、球褲。`one.sh` 一次跑完 2～3，`faceconv.py` 產生表情要用的眼皮、嘴巴、眉毛位置（`src/faces.json`）。
4. **頭髮**：`hairlib.py`＋`hairs.py` 用一束一束的髮片長在頭皮上（`assets/hair_*.json`），`fade.py` 把兩側剃短的部分畫進貼圖。遊戲裡會隨動作晃；比賽遠鏡頭用較少的髮束。`run.sh`（新竹）、`run_tc.sh`（台中）、`run_ny.sh`（台南、花蓮）重做全隊。
5. **刺青**：`tattoo.py` 產生手臂、肩膀、小腿的刺青圖（`assets/tat_*.webp`），畫在皮膚的花樣座標上，不會跟著姿勢拉扯。
6. **個人動作**：`source/tools/mo/newteam.py` 是投籃、罰球、慶祝、亮相站姿。上籃、拋投、灌籃、空中接力在 `source/tools/mo/newlay.py`（招牌照個性挑，其餘從手路裡選全聯盟沒人用過的組合）；還沒做的人借用體型相近球員的（`src/parts/02_state.js` 的 `SIDOF`）。
7. 換過模型後要重跑 `python3 source/test/court_lod.py --make`，不然比賽用的輕量模型會在玩家手機上現場計算，載入變慢。

名單在 `src/roster.js`（`ROSTER`、`CLUBS`、`HAIRDO`、`TATTOO`、`HOBBY`），反應庫在 `src/response-book.js`。
