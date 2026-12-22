# 第三方資料

## 真人動作資料

球員的跑動、急停、變向、防守、運球、投籃、上籃、籃板、撿球、傳接球等動作來自以下動作捕捉資料，用 `source/tools/mo/` 的程式轉到本遊戲的骨架（統一骨架、修正手掌與球的位置、清除抖動、標註腳步與球路，重新取樣成 30 fps）。

- **CMU Graphics Lab Motion Capture Database** — http://mocap.cs.cmu.edu/
  The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
- **SkillMimic（BallPlay-M）與 SkillMimic-V2** — https://github.com/wyhuai/SkillMimic 、 https://github.com/Ingrid789/SkillMimic-V2 ，Apache License 2.0。Copyright the SkillMimic authors.
  修改：從 .pt 讀出關節與球的座標，轉成本遊戲骨架的旋轉、改寫部分球路並壓縮。
- **MotionMatching 專案的示範動作資料** — https://github.com/JLPM22/MotionMatching ，MIT License。Copyright (c) Jose Luis Ponton.

## 模型與圖片

- 球員、裁判、教練、啦啦隊、吉祥物的模型與貼圖、場邊與慶祝動作、觀眾圖片：以專案擁有者的 Meshy（https://www.meshy.ai ）帳號產生，再用 `source/tools/chars/` 重新綁骨、減面、壓縮。人物皆為虛構。
- 楓木地板貼圖：Poly Haven「White Maple Veneer」— https://polyhaven.com ，CC0 1.0。

## 程式庫

- three.js — MIT License，https://threejs.org
- fflate — MIT License，https://github.com/101arrowz/fflate
- meshoptimizer（製作時使用）— MIT License，https://github.com/zeux/meshoptimizer
- esbuild（打包時使用）— MIT License，https://esbuild.github.io
