#!/bin/bash
cd /home/claude/work/game && npx esbuild $1 --bundle --outfile=${1%.js}.bundle.js --format=iife --log-level=warning
