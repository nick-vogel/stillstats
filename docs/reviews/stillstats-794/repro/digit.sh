#!/bin/sh
set -eu
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ln -s "$root/node_modules" "$tmp/node_modules"
mkdir -p "$tmp/apps/extension"
ln -s "$root/apps/extension/node_modules" "$tmp/apps/extension/node_modules"
cp -R apps/extension/src "$tmp/apps/extension/"
mkdir "$tmp/apps/extension/test"
cp -R apps/extension/test/fixtures "$tmp/apps/extension/test/"
cp apps/extension/package.json "$tmp/apps/extension/"
if [ "${1:-HEAD}" != HEAD ]; then
  git diff --name-only "$1" HEAD -- apps/extension/src apps/extension/test/fixtures | while read -r f; do
    git show "$1:$f" > "$tmp/$f"
  done
fi
cat > "$tmp/config.mjs" <<CONFIG
import base from "$root/vitest.config.ts"
export default { ...base, test: { ...base.test, globalSetup: [] } }
CONFIG
node - "$tmp" <<'JS'
const fs = require('node:fs')
for (const name of ['youtube-url', 'studio-url']) {
  const file = process.argv[2] + '/apps/extension/src/surfaces/' + name + '.ts'
  const code = fs.readFileSync(file,'utf8')
  const broken = code.replaceAll('[\\w-]{11}', '[A-Za-z][\\w-]{10}')
  if (broken === code) throw Error('Mutation did not apply')
  fs.writeFileSync(file,broken)
}
JS
if pnpm exec vitest run --config "$tmp/config.mjs" --root "$tmp" apps/extension/src/surfaces apps/extension/src/youtube-access-removed.test.ts > "$tmp/result" 2>&1; then
  grep -E 'Test Files| Tests ' "$tmp/result"
  echo "The broken implementation passed."
  exit 1
fi
for suite in youtube-url shorts content-list; do
  if ! grep -F " FAIL " "$tmp/result" | grep -Fq "/$suite.test.ts >"; then
    echo "No failed test in $suite.test.ts. Check the runner and the sample inputs."
    exit 1
  fi
done
grep -q '^AssertionError:' "$tmp/result" || { echo "No assertion failure"; exit 1; }
grep -E 'Test Files| Tests ' "$tmp/result"
echo "The tests caught the mutation."
