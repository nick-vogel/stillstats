#!/bin/sh
set -eu
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mkdir -p "$scratch/packages" "$scratch/docs"
ln -s "$PWD/node_modules" "$scratch/node_modules"
mkdir "$scratch/packages/thumbnail-preview"
cp -R packages/thumbnail-preview/src packages/thumbnail-preview/test packages/thumbnail-preview/package.json packages/thumbnail-preview/tsconfig.json "$scratch/packages/thumbnail-preview/"
ln -s "$PWD/packages/thumbnail-preview/node_modules" "$scratch/packages/thumbnail-preview/node_modules"
cp -R docs/research "$scratch/docs/"
cp tsconfig.base.json "$scratch/"
cat > "$scratch/vitest.config.mjs" <<'CONFIG'
export default {
  cacheDir: './cache',
  test: { include: ['packages/thumbnail-preview/test/*.test.ts'], maxWorkers: 2 },
}
CONFIG
run_tests() {
  pnpm exec vitest run --root "$scratch" --config "$scratch/vitest.config.mjs"
}
run_tests
node --input-type=module - "$scratch/docs/research/youtube-title-typography.md" <<'NODE'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const file = process.argv[2]
const before = readFileSync(file, 'utf8')
const after = before.replace(/^(> \| Home feed, signed in @1280\s*\|.*?below\s*\| )12px/m, '$1' + '13px')
assert.notEqual(after, before)
console.log(after.split('\n').find(line => line.startsWith('> | Home feed, signed in @1280')))
writeFileSync(file, after)
NODE
if run_tests; then
  echo 'The Home feed row now says 13px, the tool still says 12px, and all tests passed.' >&2
  exit 1
fi
