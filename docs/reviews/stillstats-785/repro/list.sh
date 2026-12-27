#!/usr/bin/env bash
set -euo pipefail
pnpm exec vitest list apps/web/src/card-change --json | node --input-type=module -e '
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
const cases = JSON.parse(readFileSync(0,"utf8") || "[]")
for (const first of ["window", "switch"]) {
  for (const saved of ["on", "off"]) {
    const file = "/card-change-runs-" + first + "-saved-" + saved + ".test.ts"
    assert(cases.some(t => t.file.endsWith(file)), file)
  }
}'
