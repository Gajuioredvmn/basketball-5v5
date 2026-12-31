# 共用主分支的發布流程

使用者和其他開發者也會推送到 `main`。這個分支會直接更新公開遊戲。開始修改前及每次推送前都要同步最新的遠端版本。

1. 從儲存庫根目錄執行 `git status --short --branch` 及 `git fetch origin main`。保留工作區內其他人的修改。用 `git log --oneline HEAD..origin/main` 檢查新增的提交。
2. 若遠端有新提交，先保留本輪的原始碼變更，再執行 `git merge origin/main`。檢查兩邊改過的邏輯，尤其是高更新率運球、協防、換防和無球跑位。衝突出現在 `source/src/parts/` 時逐段整合。禁止以舊目錄、整份舊檔或單邊版本覆蓋新改動。
3. 在 `source/` 執行 `node build.mjs .. --release`，從合併後的原始碼產生 `source/src/main.js` 及根目錄的 `game.js`、`index.html`、`studio.html`。這四個產物有衝突時一律重新產生。檢查差異，連同原始碼一起提交。
4. 在 `source/` 對即將發布的版本執行下列測試。若測試失敗，找出原因並修正後重跑。

   ```sh
   export ROOT="$(git rev-parse --show-toplevel)"
   python test/hz.py
   python test/defteam.py
   node test/spacing.mjs
   python test/perf.py
   ```

   修改傳球、接球或會改變手掌接觸的動作後，在同一份發布建置另跑 `python test/runcatch.py 5`。維持預設種子與正常遊戲設定，四種距離、七種左右位置各跑五次。確認沒有頁面錯誤且指定隊友接到 **140/140** 才能推送。漏接、沒傳出或被其他人接走都要找出原因，修正後重跑整組。

   `perf.py` 量比賽中每一格的運算時間、三角形和繪製次數，並依測試機的快慢換算，慢的機器也適用。使用者用手機玩，超過標準就會變慢動作，不可以發布。比賽鏡頭裡不要打開縫合檢查和完整布料，要更細緻請加在特寫、重播和動作室。詳見 README 的「手機跑得順是底線」。

5. 推送前，在根目錄執行 `bash source/tools/check-main.sh`。若檢查時遠端又有更新，或正常推送遭拒，回到步驟 1，重新合併、建置和驗證。禁止強制推送或改寫共用歷史。發布後核對 GitHub Pages 的版本與實際檔案。
