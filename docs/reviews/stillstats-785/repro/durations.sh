#!/usr/bin/env bash
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mkdir -p "$scratch/scripts/lib" "$scratch/bin"
cp scripts/update-test-durations.mjs "$scratch/scripts/"
cp scripts/lib/repo-root.mjs "$scratch/scripts/lib/"
cat > "$scratch/bin/gh" <<'FAKE'
#!/usr/bin/env bash
case "$3" in
  1) ms=2000 ;;
  2) ms=10000 ;;
  3) ms=4000 ;;
  *) exit 1 ;;
esac
printf 'Shard 1 of 10\ttest\t✓ apps/api/src/app.test.ts (9 tests) %sms\n' "$ms"
printf 'Production flag values, shard 1 of 8\ttest\t✓ apps/api/src/app.test.ts (9 tests) 99000ms\n'
printf 'Shard 1 of 10\ttest\t✓ apps/web/src/app-video.test.ts (1 test) 1999ms\n'
FAKE
chmod +x "$scratch/bin/gh"
export PATH="$scratch/bin:$PATH"
node "$scratch/scripts/update-test-durations.mjs" 1 2 3
cp "$scratch/test-durations.json" "$scratch/odd.json"
node "$scratch/scripts/update-test-durations.mjs" 1 2
node --input-type=module - "$scratch" <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = file => JSON.parse(readFileSync(process.argv[2] + '/' + file, 'utf8'))
const odd = read('odd.json')
const even = read('test-durations.json')
console.log({odd,even})
assert.equal(odd['apps/api/src/app.test.ts'], 4)
assert.equal(even['apps/api/src/app.test.ts'], 6)
assert(!Object.hasOwn(even, 'apps/web/src/app-video.test.ts'))
JS
