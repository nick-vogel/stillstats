import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const repoRoot = resolve(import.meta.dirname, '../../../..')
const scratch = mkdtempSync(join(tmpdir(), 'stillstats-796-repro-'))

try {
  mkdirSync(join(scratch, 'src'), { recursive: true })
  mkdirSync(join(scratch, 'test'), { recursive: true })

  const src = readFileSync(join(repoRoot, 'packages/thumbnail-preview/src/slot-state.ts'), 'utf8')
  const mutated = src.replace(
    'return { ...state, newBadge: action.newBadge }',
    "return { ...state, newBadge: action.newBadge, modeSource: 'detected' }",
  )
  if (mutated === src) {
    throw new Error(
      'Could not locate new-badge-selected return in packages/thumbnail-preview/src/slot-state.ts',
    )
  }

  writeFileSync(join(scratch, 'src/slot-state.ts'), mutated)
  cpSync(
    join(repoRoot, 'packages/thumbnail-preview/src/thumbnail-sizes.ts'),
    join(scratch, 'src/thumbnail-sizes.ts'),
  )
  cpSync(
    join(repoRoot, 'packages/thumbnail-preview/test/slot-state.test.ts'),
    join(scratch, 'test/slot-state.test.ts'),
  )

  let caught = false
  try {
    execFileSync('pnpm', ['exec', 'vitest', 'run', '--root', scratch, 'test/slot-state.test.ts'], {
      cwd: repoRoot,
      stdio: 'pipe',
      encoding: 'utf8',
    })
  } catch {
    caught = true
  }

  if (!caught) {
    console.error(
      "FAIL: mutant survived (new-badge-selected overwrote modeSource to 'detected', and test/slot-state.test.ts still passed)",
    )
    process.exit(1)
  }

  console.log('PASS: test/slot-state.test.ts caught new-badge-selected overwriting modeSource')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
