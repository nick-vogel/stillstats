#!/usr/bin/env bash
set -euo pipefail

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/apps/api/flags"
cp apps/api/flags/{staging,production}.json "$work/apps/api/flags/"
sed -n '/^        id: production$/,/^          fi$/p' .github/workflows/ci.yml | sed '1,2d' > "$work/read.sh"
test -s "$work/read.sh"
grep -A2 'name: Run the flag-dependent suites' .github/workflows/ci.yml
for mode in current all-off; do
  node --input-type=module - "$work/apps/api/flags" "$mode" <<'JS'
import { runFlagsCommand } from './apps/api/src/flags-command.ts'
import { flags } from './packages/api-types/src/flags.ts'
import { suiteFlags } from './packages/api-types/test/testing.ts'
import { readFlagValues } from './apps/api/src/flag-values.ts'
import assert from 'node:assert/strict'

const [, , valuesRoot, mode] = process.argv
const ctx = { registry: flags, valuesRoot, out: () => {}, err: console.error }
if (mode === 'all-off') {
  for (const { name } of flags)
    assert.equal(runFlagsCommand(['set', 'production', name, 'false'], ctx), 0)
  assert.deepEqual(readFlagValues('production', flags, valuesRoot).values, suiteFlags(undefined))
}
assert.equal(runFlagsCommand(['check'], ctx), 0)
console.log(mode, 'passed registry validation')
JS
  (
    cd "$work"
    export GITHUB_OUTPUT="$work/output" GITHUB_ENV="$work/env"
    : > "$GITHUB_OUTPUT"
    : > "$GITHUB_ENV"
    bash -e read.sh
    if grep -qx 'differs=true' "$GITHUB_OUTPUT"; then
      echo 'Production suite runs'
    else
      echo 'Production suite skipped'
    fi
  )
done
