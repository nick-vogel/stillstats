import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const repoRoot = resolve(import.meta.dirname, '../../../..')
const scratch = mkdtempSync(join(tmpdir(), 'stillstats-796-repro-'))

try {
  mkdirSync(join(scratch, 'src'), { recursive: true })
  mkdirSync(join(scratch, 'test'), { recursive: true })

  const src = readFileSync(
    join(repoRoot, 'packages/thumbnail-preview/src/drop-highlight.ts'),
    'utf8',
  )
  const mutated = src.replace(
    'leave: (zone) => {',
    'leave: (zone) => {\n      if (over !== zone) return over',
  )
  if (mutated === src) {
    throw new Error(
      'Could not locate leave(zone) in packages/thumbnail-preview/src/drop-highlight.ts',
    )
  }

  writeFileSync(join(scratch, 'src/drop-highlight.ts'), mutated)
  cpSync(
    join(repoRoot, 'packages/thumbnail-preview/test/drop-highlight.test.ts'),
    join(scratch, 'test/drop-highlight.test.ts'),
  )

  let caught = false
  try {
    execFileSync(
      'pnpm',
      ['exec', 'vitest', 'run', '--root', scratch, 'test/drop-highlight.test.ts'],
      { cwd: repoRoot, stdio: 'pipe', encoding: 'utf8' },
    )
  } catch {
    caught = true
  }

  if (!caught) {
    console.error(
      'FAIL: mutant survived (leave(zone) skipped decrementing depth when over !== zone, and test/drop-highlight.test.ts still passed)',
    )
    process.exit(1)
  }

  console.log('PASS: test/drop-highlight.test.ts caught the non-active-zone leave mutant')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
