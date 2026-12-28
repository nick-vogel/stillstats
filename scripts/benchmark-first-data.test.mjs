import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runFromRepoRoot } from './lib/repo-root.mjs'

const script = join(runFromRepoRoot(), 'scripts', 'benchmark-first-data.ts')

describe('node scripts/benchmark-first-data.ts', () => {
  it.each(['0', '2.5', '-3', 'many', ''])(
    'refuses UPLOAD_COUNT=%s before it starts',
    (count) => {
      const result = spawnSync(process.execPath, [script], {
        encoding: 'utf8',
        // No Docker answers there, so a benchmark that does start stops at its database.
        env: { ...process.env, DOCKER_HOST: 'tcp://127.0.0.1:1', UPLOAD_COUNT: count },
        timeout: 20_000,
      })

      expect(result.stderr).toContain('UPLOAD_COUNT must be a whole number from 1')
      expect(result.status).toBe(1)
    },
    30_000,
  )
})
