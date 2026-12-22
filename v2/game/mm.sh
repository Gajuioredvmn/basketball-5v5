cd /home/claude/work/game && npx esbuild test/mm.mjs --bundle --platform=node --format=esm --outfile=test/mm.b.mjs --log-level=warning && node test/mm.b.mjs "$@"
