# 全場 5v5 球員與動作室

臺北和高雄各 10 名，包含替補。場上球員使用 Blender 輸出的網格和 52 根骨頭，各自保留 Meshy 頭部、膚色、球鞋與身材尺寸。身體、球衣、球褲分開製作。手掌和手指共用校準過的握球網格，依球員的骨架位置接合。胡天佑的檔案為 assets/hu50.bin，其餘 19 人為 assets/pro_*.bin。仍須保留原始球員素材供重新建模使用。

## 球員的手掌與手指

載入球員時，`src/hand-rig.js` 在原有的手腕座標系建立左右手。掌面、虎口、指縫與五指連成一體，拇指有獨立的對掌方向。手形使用每指兩根骨頭，指尖的弧度由網格表現。兩級細節共用相同的手部表面。原始 Blender 檔與二進位素材仍保留舊手形，場上效果請在動作室查看。

`src/hand-poses.js` 定義目標角度，`src/expression-motion.js` 負責手勢之間的過渡。手指可以併攏或分開，握拳和鬆手有各自的動作順序。碰球或掛框時，接觸動作會中斷一般手勢。

從 `source/` 執行 `node test/hand_motion.mjs` 可檢查 20 位球員的左右手、網格封閉性、換手勢時序與接球中斷。若重做素材，請同步檢查手部在頂點緩衝區的位置及三角面範圍。`packed-surfaces.mjs` 會使用與遊戲相同的手部幾何重算衣褲交疊。

在同一目錄設定 `export ROOT="$(git rev-parse --show-toplevel)"` 後，還可執行兩項球員模型測試。

- `python test/finger_lengths.py` 量測雙手伸直時各指尖相對手腕的高度。切換手勢時，另在三維空間逐段量測指根到中節、中節到指尖的距離，檢查手指是否被拉長或壓短。比例範圍用於這套遊戲模型。
- `python test/release_hands.py` 檢查 20 位球員的 10 種出手。每次從離手開始追蹤 8 格，檢查手部表面和飛行中的球之間的距離。程式先在肩部旋轉手臂，最後由頂點著色器處理剩餘的球面接觸。

### 手的外形與細節（Blender）

手的點數、三角面、骨頭、關節位置與指長由 `src/hand-rig.js` 決定。外形在 Blender 裡做：`tools/athletes/hand.py` 把低模細分後塑出指節、指腹、虎口，再刻指甲、甲溝、指節皺摺、掌紋與手背血管，產生 `src/hand-shape.js`（765 個點）和 `assets/hand.webp`（全員共用，上半手背、下半手心；R 高低、G 膚色深淺、B 指甲）。在 `source/` 執行 `PY=<裝了 bpy 的 python> bash tools/athletes/hand.sh` 可重做，細模存在 `/tmp/hand/hand.blend`。改完要跑 `hand_motion.mjs`、`hand_surface.py`、`finger_lengths.py`、`release_hands.py`、`rim_contact.py`、`roster_rim.py`。

## 在動作室檢查

線上開啟 [動作室](https://gajuioredvmn.github.io/basketball-5v5/studio.html)，離線開啟 FullCourt-Studio.html。上排可選球員和動作，換招會從頭播放。按空白鍵可暫停或繼續，左右方向鍵逐格移動，滑鼠拖曳可轉動視角，滾輪可調整遠近。灌籃可用「掛框」查看手指和籃圈的接觸。正式 5 對 5 在 FullCourt-5v5.html。

線上版 21 招包含退運護球、原地胯下換手、定點投籃、罰球、急停跳投、後仰跳投、交叉運球、晃倒防守者、背後運球、轉身上籃、背打、中距離高拋、反手上籃、拉桿上籃、飛身戰斧扣籃、雙手爆扣、切入上籃、歐洲步、遲疑步、換手變向、後撤步。示範使用相同的遊戲骨架和操控流程，指定進球條件及防守者重心失衡的情境。比賽會考慮位置、速度、攻框角度、體力、防守和球員能力。

放開方向點球鞋做原地胯下換手，可連點換回。推方向連點球鞋可轉身。站定長按球鞋，在距框 4.6 公尺內背打，前場外圍未運球時則為試探步。

切入時鬆開方向再出手可急停跳投，朝遠離籃框的方向推搖桿再投則為後仰。切入至距框約 3.2 至 6.5 公尺時，保持朝框方向、放開衝刺，方向桿推到約一半再投，可高拋。衝刺直切約 4 至 5 公尺出手可戰斧扣籃，再近一點到約 3.4 公尺出手可雙手扣籃。防守者有機會被變向晃倒。轉身後接投籃可轉身上籃，上籃從收球到出手前再點籃球或球鞋可拉桿。實際判定還會檢查收球時機和腳步。

### 退運護球與步法

運球時往遠離籃框的方向輕推搖桿約一半，球員會在後退時把持球側肩膀往後收。推滿或按衝刺可轉身離開。往後推加投籃仍可做後仰跳投。[動作室退運護球](https://gajuioredvmn.github.io/basketball-5v5/studio.html?player=11&move=retreat) 示範後退再往前啟動。

動作設計參考 [Jr. NBA Starter 練習計畫](https://jr.nba.com/basketball-practice-plans/starter/) 的外側腳蹬地、低姿勢防守滑步與退運。新增三組 Blender 動作，分別是變向蹬地、滑步與退運。每組記錄骨盆、胸廓及兩腳相對於行進動作的偏移量。比賽依據實際支撐腳、速度、加速度與運球手選擇方向。支撐腳沿用原先的鎖地與逆向運動學。可在 `source/` 重新產生曲線及控制骨架。

```sh
blender -b -t 2 --python-exit-code 1 -P tools/athletes/footwork.py -- "$PWD/src/footwork-curves.js" /tmp/Court-Footwork.blend
node test/footwork.mjs
```

## 在 Blender 檢查

每個檔案對應一名球員。第 1 格為綁定姿勢，第 2 格開始每秒 60 格。時間軸有 20 個獨立片段，片段邊界會直接切換動作。依照隨附的 CSV 設定預覽範圍，可只循環其中一招。切到攝影機視角可跟隨球員移動。球、籃圈和球衣形態鍵都有同步關鍵格。晃倒的片段保留持球人的動作，雙方互動可在動作室查看。

球衣與球褲各自保留骨架和形態鍵。遊戲用連結布料節點的距離約束、慣性、重力、球體與肢體碰撞來計算擺動，再依手臂、胸頸和腿部位置修正布邊。球衣腋下的滾邊依上臂和胸口的夾角調整。膝蓋彎曲時，褲腳後側會沿大腿往上收，並檢查另一側的小腿位置。遠景會分批更新衣物。動作室按每秒 60 格模擬，暫停和倒轉時讀取各格結果。

Blender 用幾何節點在蒙皮後套用同一段布料模擬。兩張位移貼圖以 0.5 毫米為單位，已封裝在檔案中。改動骨架、重排時間軸或編輯衣物頂點後，請先停用對應的幾何節點修改器，重新計算後再開啟。觀察鬆量可切到側面，檢查領口、腋下、褲腳及換手時的手指可用近景。

## 重建

在 source 目錄執行，需 Node.js、套件依賴、Blender 4.3、Python、NumPy、Playwright、Chromium、Pillow 和支援 C++17 的編譯器。工具會覆寫輸出目錄及對應的遊戲資產。完成的專案已附資產，只要重新打包時可從 node build.mjs .. --release 開始。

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
node tools/athletes/cloth.mjs "$R"
python tools/athletes/surfaces.py "$R"
g++ -O3 -std=c++17 tools/athletes/contact.cpp -o "$R/contact"
mkdir -p "$R/measure"
for p in "$R"/clips/*/; do
  "$R/contact" "$p" > "$R/measure/$(basename "$p").csv"
done
python tools/athletes/check_cloth.py "$R"
python tools/athletes/gallery.py "$R"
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
python test/filmroom.py
python test/drills.py "$R/drills.json"
python test/roster_moves.py
python test/situations.py
python test/roster_rim.py --both
python test/rim_contact.py
python test/dunk_frame.py
python test/spacing.py 120 17
```

drills.py 驗證選招及觸發事件，roster_moves.py 另以練習場輸入驗證。verify_library.py 量測每格手肘和腕部相對髖部的位置及位移變化，灌籃另量手臂、手掌和手指的蒙皮頂點以及球體至傾斜籃圈的間距。負值為檢出的穿透。library.py 在每段選兩個時間點對照 52 個關節，確認 Blender 與遊戲一致。這些檢查未覆蓋任意對抗、衣褲和人體的所有三角面組合。


contact.cpp 以每格的骨架、布料位移與高細節網格檢查三角面相交。CSV 各欄依序是動作、從零開始的格數、上身與球衣、腿與球褲、手與球衣、手與球褲、上身與球褲的相交面對數。滾邊內折和接縫也會計入。這項檢查無法判斷交叉處在鏡頭中是否可見，也不含其他球員、遮擋或片段之間的任意插值。check_cloth.py 核對每段布料的格數、位移上限和逐格相交紀錄。不同部位若在同一格相交，contacts 只計一次。gallery.py 另用遊戲材質繪製每段一格，方便比對兩隊的姿勢。

## 雙手扣籃和戰斧的屈肘檢查

src/arm-motion.js 使用胸廓座標，將肩到腕的連線和肘部屈曲方向分開。src/actor.js 控制兩側鎖骨、握球方向和手臂的兩段式反解。src/parts/05_dunk_pass.js 讓球隨肩線轉向，先越過靠近球員的籃圈再下壓。每次修改後，應以同一次錄製的骨架同步檢查肘部、手指和籃圈。

在 record_library.py 產生片段後執行下列測試。

```sh
python tools/athletes/check_elbows.py "$R" "$R/elbows.csv"
python tools/athletes/verify_library.py "$R" > "$R/verified"
```

check_elbows.py 以離手前四格至離手後一格為觀察範圍。雙手爆扣量兩側，戰斧量靠球側。把手肘投影到肩腕連線，取投影點指向手肘的單位向量，再換算成胸廓的左右、上下、前後三方向。屈肘不足 3 度時方向很不穩定，不據此判斷彎曲方向。其餘各格檢查肘部是否在肩腕線的外側及前側，並標出相鄰格轉向達 90 度的狀況。這些門檻只用於這兩段灌籃的回歸測試。持球、背後運球、起跳前的蓄力和掛框期有各自的動作需求。

肩帶動作參考了 [Ludewig 等人的三維量測](https://pubmed.ncbi.nlm.nih.gov/19181982/)及[自然過頭伸手研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC2841046/)。程式以鎖骨和肩部輔助骨近似肩帶活動。屈肘方向、時序和球路參數依遊戲的骨架及籃框尺寸調整。

## 全身、轉球與傳球

在 source 目錄執行 `node build.mjs` 後，可用 Chromium 和 Playwright 重播下列情境。

```sh
python test/finger_spin.py
python test/passing.py
python test/lob.py
python test/lob_roster.py
python tools/athletes/check_body.py "$R" "$R/body.csv"
```

`check_body.py` 使用與籃框檢查相同的 rig 及 60 Hz 錄製檔。每一段單獨量測，排除切換片段的瞬間。程式把綁定旋轉乘回蒙皮矩陣，在父骨座標內量測胸、頸、髖、膝及腳踝的相對旋轉。手肘、手腕、膝蓋和腳趾的偏角取自兩根骨頭的長軸。頭部另量相對地板的仰角和相對胸口的逐格轉角。鎖骨的上抬角度以胸口為基準，戰斧與雙手扣籃因握框需要，另設上限。腳部最低餘量以綁定姿勢的腳踝及腳趾高度為基準。表內門檻用來攔截這套遊戲骨架的異常，未做醫學驗證。

球衣和球褲由 `fabric.js` 處理，`skin-contact.js` 隨骨骼更新皮膚取樣點，包含手指和髮際。離線烘焙與比賽使用相同的解算器。畫面較遠時遊戲會交錯更新各球員的布料，逐格烘焙則固定每秒 60 格。相交計數包含內側、縫線和滾邊，無法推斷每一處在特定鏡頭中是否可見。

`finger_spin.py` 在主選單用 30 Hz 和 60 Hz 追蹤 11 號右手的蒙皮頂點。以食指末節最高點對齊球底，另量測其他手指與球面、左腕與臉的高度差，以及單格移動量。

5v5 持球時，方向搭配傳球鍵可選隊友，也可以點場上的人。傳球路線有高舉的手時會優先考慮地板球，低位攔截時可越過防守者高拋。近距離可手遞手，側傳可看向別處，往斜後方的空檔可背後傳，跑動中的隊友可接提前量傳球。實際出手同時參考距離、背打、接球人的速度和防守者位置。球離手後仍有被攔截或出界的可能。

選單的「操作說明」可進入「空中接力練習」，也能直接開啟 `?lob`。練習只預先安排站位及球權。按 O 或點「空接 34 號」，由比賽系統處理離手、起跳、接球及扣籃。點「再練一次」即可重設。比賽時也可按住衝刺再傳球，沒有合適的空接目標時改用一般傳球。選人範圍為持球者距框 2.4 至 12.6 公尺，接球人距框 0.65 至 5.5 公尺，較遠時需要正往籃下跑。另會檢查體力、動作、相對距離與方向。O 單獨使用時不強制改成一般傳球。

## 肩頸、手臂與表情的回歸檢查

肩部的變形順序是姿勢、衣褲模擬、最後調整肩頸輪廓。左右鎖骨分別決定抬肩的程度，位移沿胸廓的局部上方作用。遊戲的 `src/chars.js`、Blender 的 `shoulders.py` 和逐面檢查的 `contact.cpp` 共用這個順序。更改曲線時請同步更新三者，並用 `surfaces.py` 重建含身高比例的 `surface.bin`。舊檔沒有身高欄位，檢查器會沿用舊的輪廓。

在 Blender 中，`Shoulder frame` 記錄胸廓，`Clavicle lift` 的 X、Y 分別對應左右抬肩量。上身和球衣共用 `Shoulder contour` 節點群組。核對時先看手臂自然垂下的肩峰，再看後仰跳投時肩帶有沒有下陷，最後檢查抬手屈肘時腋窩與前臂的輪廓。

在 `source` 執行 `node test/booth_balance.mjs` 可檢查雅琪在不同幀率的嘴角差、開口及閉唇，`node test/spacing.mjs` 可檢查兩側籃框前的直線和斜向切入。後者使用固定跑位，實際比賽的切入與傳球情境另以 `python test/teamplay.py 65 7 18 35` 檢查。

## 開場、手指與慶祝動作

主選單的「慶祝動作」可選先發或替補，輸入 1 到 10,000，切換全身、上身或拖曳視角。球員模型在背景載入時，還沒載好的選項會暫時停用。回主畫面會還原陣容。

每 500 組使用同一段上身動作。每 100 組切換重心、肩膀和前臂的動作幅度及時機，最後兩位分別控制左右手。20 段基礎動作、5 組身體變化、雙手各 10 種手勢，共 10,000 種組合。兩手進入手勢的時間錯開，持球、接球和抓框優先。一般站姿的四指分開彎曲，靠近小指的指節收得較多。

在 source 目錄可執行以下檢查。

```sh
node test/celebrations.mjs
export ROOT="$(git rev-parse --show-toplevel)"
python test/opening.py
python test/finger_spin.py
python test/filmroom.py
```

第一項檢查所有編號的片段、肩肘腕旋轉和左右手勢組合。第二項會讓每位球員各展示一組動作，確認操作按鈕和輪替陣容，並播到跳球。後兩項會檢查轉球及動作室操作。

## 衣料與身體的交界

前領會隨身體前傾、側傾和左右手前伸改變形狀。肩帶與後領由鎖骨、後頸和皮膚接觸限制支撐，內層滾邊跟隨同一片布料。用 `node test/neckline.mjs` 檢查 20 人領口與肩帶間的相對位移、回正後的延遲和左右牽引。用 `node test/gravity_drape.mjs` 檢查腰和褲管。

高舉手臂時，袖口底部會下移，可能看見原本藏在球衣內的肋部切邊。載入 Blender 網格時，`extendFlanks` 依胸椎權重延長並內收兩側肋部，讓兩種細節層級與衣料碰撞使用同一組座標。先跑 `node test/armhole.mjs` 檢查 20 人左右側切邊的高度中位數是否低於預估袖口最低點，再跑下方的逐格相交檢查。用動作室回看臺北 23 號反手上籃收球和出手前的腋下，確認側面看不到鋸齒狀缺口。

手臂平順處理完畢後，先保持上臂、前臂長度並展開過度內收的手肘，避免手掌繞進胸口。騰空時另檢查小腿與另一側褲管。原有的布料模擬繼續處理衣褶和飄動。最後的表面修正在蒙皮、肩部輪廓和球面位移之後套用，與布料彈簧的狀態分開。比賽與動作室使用同一份 WebAssembly 模組。動作室會在插值後計算，場上遠處球員的衣料則交錯更新。

雙手爆扣收球時，手腕靠近腰側會帶動肩關節向外繞。用 `node test/gather.mjs` 檢查左右手在不同朝向與身高下的繞行路徑。若手指仍勾進球衣，碰撞修正會帶動前臂繞手肘轉動。高舉時若肩峰持續頂住肩帶，肩帶會額外鬆開，腰部和褲腳沿用各自的位移限制。另以 `python test/roster_rim.py --both --sweep` 檢查灌籃進框、手臂、手掌與活動籃圈的間距。

修改 seams.cpp 後需先執行 `ZIG=zig bash tools/athletes/build-seams.sh` 並提交產生的 src/seam-kernel.js。一般建置直接使用已提交的模組。以下命令用發布版的壓縮模型與 60 Hz 的動作錄製檔重做檢查。錄製需有 Playwright 和 Chromium，請預留約 3 GB 暫存空間。

```sh
set -eu
export ROOT="$(git rev-parse --show-toplevel)"
R="$(mktemp -d)"
export PYTHONPATH=test
python tools/athletes/record_library.py "$R/clips"
python tools/athletes/record_library.py "$R/clips" --steps-only
g++ -std=c++17 -O3 -ffp-contract=off tools/athletes/verify_seams.cpp -o "$R/check"
for d in "$R"/clips/*; do
  id="$(basename "$d")"
  AUDIT_SEAMS=1 node tools/athletes/cloth.mjs "$R" "$id"
  "$R/check" "$d" > "$R/$id.csv"
done
awk -F, '$3+$4+$5+$6+$7>0 || $8<0 {bad++} END{print NR,bad+0; exit (bad>0 || NR==0)}' "$R"/*.csv
node tools/athletes/check_kernel.mjs "$R"
```

每列依序是動作、格號、上身與球衣、腿與球褲、手與球衣、手與球褲、上身與球褲的相交數，接著是迭代次數、身體和衣料最大位移（毫米）。負次數表示迭代用盡。獨立量測會重新計算每個三角形，包含領口和褲管內側。第二次錄製會加上原地胯下換手、折返變向與防守滑步。變向以搖桿驅動，滑步直接提供防守移動目標。範圍限於這 23 組動作的離散取樣，沒有涵蓋任意兩幀之間的路徑、布料自相交、所有多人接觸或每個慶祝組合。
