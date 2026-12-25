#!/usr/bin/env bash
# Check the candidate commit without replacing any working files.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
candidate=$(git rev-parse HEAD)
check_main() {
  git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main
  if ! git merge-base --is-ancestor refs/remotes/origin/main "$candidate"; then
    echo '遠端 main 有尚未整合的提交。請先合併，再重新建置、測試。' >&2
    git log --oneline "$candidate"..refs/remotes/origin/main >&2
    exit 1
  fi
}
check_main
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
git archive "$candidate" source assets game.js index.html studio.html | tar -x -C "$work"
ln -s "$PWD/source/node_modules" "$work/source/node_modules"
(
  cd "$work/source"
  node build.mjs ../release --release
)
for file in game.js index.html studio.html source/src/main.js; do
  generated="$work/release/$file"
  if [[ "$file" == source/src/main.js ]]; then
    generated="$work/$file"
  fi
  if ! git show "$candidate:$file" | cmp -s - "$generated"; then
    echo "$file 與提交的原始碼不符，請在 source/ 執行 node build.mjs .. --release 後一併提交。" >&2
    exit 1
  fi
done
check_main
if [[ "$(git rev-parse HEAD)" != "$candidate" ]]; then
  echo '檢查期間 HEAD 已變更，請對新版本重新驗證。' >&2
  exit 1
fi
echo "已確認 $candidate 包含遠端 main，且四個發布檔案可由該版本重新產生。"
