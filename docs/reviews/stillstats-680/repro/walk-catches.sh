#!/bin/sh
# Breaks one print rule in a throwaway worktree and runs the walk's two stillstats#680 steps there.
# Usage, from the repo root: sh docs/reviews/stillstats-680/repro/walk-catches.sh <break>
# It tests HEAD plus the uncommitted changes to tracked files, and needs `pnpm fonts` and Chrome.
# Exits 0 when the walk goes red on the break (or green on "none"), 1 when the walk misses it.
set -eu
break=$1
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)/tree
trap 'git -C "$root" worktree remove --force "$tmp"' EXIT
git worktree add --quiet --detach "$tmp" HEAD
git diff --binary HEAD > "$tmp.patch"
[ ! -s "$tmp.patch" ] || git -C "$tmp" apply "$tmp.patch"
cp packages/visual-system/fonts/* "$tmp/packages/visual-system/fonts/"
cd "$tmp"
pnpm install --frozen-lockfile --prefer-offline >/dev/null 2>&1
css=apps/web/src/app.css
case $break in
  none) ;;
  bars-plain) sed -i.bak 's/print-color-adjust: exact;//' $css ;;
  bar-gone) echo '@media print { .year-selected .year-bar { background: transparent; border-color: transparent; } }' >> $css ;;
  dark-page) echo '@media print { html, body:has(.year-report) { background: #222; print-color-adjust: exact; } }' >> $css ;;
  dark-cards) echo '@media print { .year-cards > .card { background: #222; print-color-adjust: exact; } }' >> $css ;;
  five-cards) echo '@media print { :root:has(.year-report):not(:has(.year-cards > :nth-child(6))) { font-size: 18px; } }' >> $css ;;
  name-cut) echo '@media print { .year-head .year-print-only { display: block; overflow: hidden; white-space: nowrap; } }' >> $css ;;
  *) echo "unknown break: $break"; exit 2 ;;
esac
walk=apps/site/test/screenshot
sed "s|^    step = name\$|    if (!name.includes('stillstats#680')) return; step = name|" $walk/browser-walk.ts > $walk/walk-680.ts
if node $walk/walk-680.ts > "$tmp.log" 2>&1; then went=green; else went=red; fi
grep -i 'steps\|stillstats#680' "$tmp.log" | cut -c1-300 | tail -4
echo "$break: the walk went $went"
if [ "$break" = none ]; then [ $went = green ]; else [ $went = red ]; fi
