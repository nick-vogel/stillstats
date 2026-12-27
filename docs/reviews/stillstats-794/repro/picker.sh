#!/bin/sh
set -eu
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ln -s "$root/node_modules" "$tmp/node_modules"
mkdir -p "$tmp/apps/web"
cp tsconfig*.json "$tmp/"
ln -s "$root/apps/web/node_modules" "$tmp/apps/web/node_modules"
cp -R apps/web/src apps/web/package.json apps/web/tsconfig.json "$tmp/apps/web/"
cat > "$tmp/config.mjs" <<CONFIG
import base from "$root/vitest.config.ts"
export default { ...base, test: { ...base.test, globalSetup: [] } }
CONFIG
script=docs/reviews/creator-analytics-268/repro/repick-current-channel.sh
target=apps/web/src/app-navigation.test.ts
if [ "${1:-HEAD}" = HEAD ]; then
  cp "$script" "$tmp/source"
else
  git show "$1:$script" > "$tmp/source"
  git show "$1:apps/web/src/fake-api.ts" > "$tmp/apps/web/src/fake-api.ts"
fi
sed -n '/^cat .*repick.snippet/,/^TS$/p' "$tmp/source" | sed '1d;$d' > "$tmp/repick.snippet"
awk -v f="$tmp/repick.snippet" "/test\('picking the second channel puts it in the address, and the button shows it'/ { while ((getline l < f) > 0) print l } { print }" "$target" > "$tmp/$target"
pnpm exec vitest run --config "$tmp/config.mjs" --root "$tmp" "$target" -t 'already on view keeps the address'
