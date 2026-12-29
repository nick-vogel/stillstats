#!/bin/sh
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
app=apps/extension
target=$app/src/surfaces/feed.ts
mkdir -p "$tmp/$app/test"
ln -s "$PWD/node_modules" "$tmp/node_modules"
ln -s "$PWD/$app/node_modules" "$tmp/$app/node_modules"
ln -s "$PWD/$app/test/fixtures" "$tmp/$app/test/fixtures"
cp -R "$app/src" "$app/package.json" "$tmp/$app/"
printf 'export default {test:{globalSetup:[], maxWorkers:2}}\n' > "$tmp/vitest.config.mjs"
run_reuse_cases() {
  pnpm exec vitest run --root "$tmp" --config "$tmp/vitest.config.mjs" \
    "$app/src/surfaces/feed.test.ts" -t 'rows YouTube reuses for a new order'
}
run_reuse_cases
sed 's/const view = pills.get(videoId)/const view = kind === playlistRows \&\& pills.has(videoId) ? pills.values().next().value : pills.get(videoId)/' \
  "$target" > "$tmp/$target"
if cmp -s "$target" "$tmp/$target"; then
  echo 'The lookup moved. Update this probe.'
  exit 2
fi
if run_reuse_cases > "$tmp/result" 2>&1; then
  echo 'The reuse cases accepted the first upload figure on every owned row.'
  exit 1
fi
cat "$tmp/result"
grep -q 'AssertionError' "$tmp/result"
grep -Eq 'Tests +2 failed' "$tmp/result"
