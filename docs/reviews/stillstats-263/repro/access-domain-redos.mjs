import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(
  new URL('../../../../scripts/check-private-terms.mjs', import.meta.url),
)
const plantPatch = fileURLToPath(
  new URL('../../../../evals/tasks/replay-220-bundle-budget/plant.patch', import.meta.url),
)

const runStdin = (input) => {
  const start = performance.now()
  const result = spawnSync(process.execPath, [script, '--stdin'], {
    encoding: 'utf8',
    input,
    env: { ...process.env, PRIVATE_TERMS_FILE: '/nonexistent-private-terms-file' },
  })
  return { ms: performance.now() - start, status: result.status }
}

const small = runStdin('a'.repeat(10_000))
const medium = runStdin('a'.repeat(20_000))
const large = runStdin('a'.repeat(40_000))
const patchLine = readFileSync(plantPatch, 'utf8').split('\n')[22] ?? ''
const realLine = runStdin(patchLine)

console.log(
  JSON.stringify(
    {
      '10k_ms': Math.round(small.ms),
      '20k_ms': Math.round(medium.ms),
      '40k_ms': Math.round(large.ms),
      plant_patch_line_23_len: patchLine.length,
      plant_patch_line_23_ms: Math.round(realLine.ms),
    },
    null,
    2,
  ),
)

const failures = []
if (large.ms > 500) {
  failures.push(
    `40k alphanumeric line took ${Math.round(large.ms)}ms (expected <= 500ms; quadratic backtracking)`,
  )
}
if (realLine.ms > 500) {
  failures.push(
    `evals/tasks/replay-220-bundle-budget/plant.patch:23 (${patchLine.length} chars) took ${Math.round(realLine.ms)}ms (expected <= 500ms)`,
  )
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`)
  process.exit(1)
}
console.log('PASS: otherAccessTeam scales linearly on long alphanumeric lines')
