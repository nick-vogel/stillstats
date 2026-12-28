#!/bin/sh
set -eu
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
pkg=packages/releases
mkdir -p "$scratch/test" "$scratch/src"
ln -s "$PWD/$pkg/node_modules" "$scratch/node_modules"
cp "$pkg"/src/*.ts "$scratch/src/"
cp "$pkg/test/testing.ts" "$pkg/test/rollback-check.test.ts" "$scratch/test/"
validator="$scratch/src/rollback-check.ts"
git show 6c75b0d8:packages/releases/src/rollback-check.ts > "$validator"
echo 'export default {test:{maxWorkers:1}}' > "$scratch/vitest.config.mjs"

run_checks() {
  pnpm exec vitest run --root "$scratch" test/rollback-check.test.ts
}

run_checks
sed "s/return { version: target }/return { version: releases.find(r => r.product === 'app')?.version ?? target }/" "$validator" > "$scratch/mutant.ts"
grep -q 'return { version: releases.find' "$scratch/mutant.ts"
mv "$scratch/mutant.ts" "$validator"
if run_checks > "$scratch/result" 2>&1; then
  echo 'The tests accepted the newest app version in place of the requested rollback target.' >&2
  exit 1
fi
cat "$scratch/result"
grep -q 'AssertionError:.*version.*2026.11.12.*version.*2026.11.10' "$scratch/result"
