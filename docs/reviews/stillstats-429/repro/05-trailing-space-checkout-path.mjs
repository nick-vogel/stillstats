// Repro for Finding 5: lint/test-limits.mjs calls process.chdir(top.stdout.trim()), which strips
// a trailing space from the git checkout directory name and crashes with ENOENT on a clean repo.
//
// Run from repo root:
//   node docs/reviews/stillstats-429/repro/05-trailing-space-checkout-path.mjs
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve('lint/test-limits.mjs')
const parent = mkdtempSync(join(tmpdir(), 'repro-429-05-'))
try {
  const checkout = join(parent, 'repo ')
  mkdirSync(join(checkout, 'apps/api/src'), { recursive: true })
  const init = spawnSync('git', ['init', '-q'], { cwd: checkout, encoding: 'utf8' })
  if (init.status !== 0) throw new Error(`git init failed: ${init.stderr}`)
  writeFileSync(join(checkout, 'apps/api/src/clean.test.ts'), 'export const ok = 1\n')

  const run = spawnSync(process.execPath, [script], {
    cwd: join(checkout, 'apps/api'),
    encoding: 'utf8',
  })
  if (run.status !== 0) {
    console.error(
      `FAIL: lint/test-limits.mjs crashed on a clean checkout with a trailing space (exit ${run.status}):\n${run.stderr}`,
    )
    process.exit(1)
  }
  console.log('PASS: lint/test-limits.mjs handled checkout path with trailing space')
  process.exit(0)
} finally {
  rmSync(parent, { recursive: true, force: true })
}
