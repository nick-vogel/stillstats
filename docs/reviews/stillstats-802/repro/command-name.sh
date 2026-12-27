#!/bin/sh
set -eu
root=$PWD
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
for file in scripts/lib scripts/with-env.mjs scripts/check-local-env.mjs package.json .env.example \
  vitest.tooling.config.ts packages/database/src/migrate-cli.ts \
  apps/extension/src/staging-access.ts apps/api/src/perf-pull.ts
do
  mkdir -p "$dir/$(dirname "$file")"
  cp -R "$file" "$dir/$file"
done
ln -s "$root/node_modules" "$dir/node_modules"
if [ "${1:-}" = base ]; then
  git show "$(git merge-base origin/main HEAD)":scripts/lib/local-env.test.mjs > "$dir/scripts/lib/local-env.test.mjs"
fi
cd "$dir"
wrapper_tests() {
  pnpm exec vitest run --config vitest.tooling.config.ts scripts/lib/local-env.test.mjs \
    scripts/lib/with-env.test.mjs scripts/lib/with-env-cli.test.mjs
}
wrapper_tests
node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
if (!pkg.scripts['perf:pull']) throw Error('Missing original command')
pkg.scripts['perf-pull'] = pkg.scripts['perf:pull']
delete pkg.scripts['perf:pull']
writeFileSync('package.json', JSON.stringify(pkg))
JS
if wrapper_tests > result.log 2>&1; then
  cat result.log
  echo 'The wrapper tests missed the lost perf:pull command.' >&2
  exit 1
fi
cat result.log
grep -Eq 'FAIL +scripts/lib/(local-env|with-env).*test.mjs' result.log
