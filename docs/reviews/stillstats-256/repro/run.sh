#!/bin/sh
# Run from the repo root: sh docs/reviews/stillstats-256/repro/run.sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --no-sandbox --virtual-time-budget=2000 --window-size=1000,800 --dump-dom "file://$PWD/docs/reviews/stillstats-256/repro/empty-section-start.html" 2>/dev/null | grep -o "<title>[^<]*</title>"
