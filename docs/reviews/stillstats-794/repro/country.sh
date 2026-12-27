#!/bin/sh
set -eu
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ln -s "$root/node_modules" "$tmp/node_modules"
mkdir -p "$tmp/apps/api"
ln -s "$root/apps/api/node_modules" "$tmp/apps/api/node_modules"
cp -R apps/api/src apps/api/test apps/api/package.json "$tmp/apps/api/"
if [ "${1:-HEAD}" != HEAD ]; then
  git show "$1:apps/api/src/audience.test.ts" > "$tmp/apps/api/src/audience.test.ts"
fi
cat > "$tmp/config.mjs" <<CONFIG
import base from "$root/vitest.config.ts"
export default { ...base, test: { ...base.test, maxWorkers: 1, globalSetup: ["$root/packages/database/test/global-setup.ts"] } }
CONFIG
node - "$tmp" <<'JS'
const fs = require('node:fs')
const file = process.argv[2] + '/apps/api/src/audience.ts'
const code = fs.readFileSync(file,'utf8')
const broken = code.replace('.sort(byMostEngagedViews(({ code }) => code))', '.sort((a, b) => b.views - a.views)')
if (broken === code) throw Error('Mutation did not apply')
fs.writeFileSync(file,broken)
JS
if pnpm exec vitest run --config "$tmp/config.mjs" --root "$tmp" apps/api/src/audience.test.ts > "$tmp/result" 2>&1; then
  grep -E 'Test Files| Tests ' "$tmp/result"
  echo "The broken implementation passed."
  exit 1
fi
for suite in audience; do
  if ! grep -F " FAIL " "$tmp/result" | grep -Fq "/$suite.test.ts >"; then
    echo "No failed test in $suite.test.ts. Check the runner and the sample inputs."
    exit 1
  fi
done
grep -q '^AssertionError:' "$tmp/result" || { echo "No assertion failure"; exit 1; }
grep -E 'Test Files| Tests ' "$tmp/result"
echo "The tests caught the mutation."
