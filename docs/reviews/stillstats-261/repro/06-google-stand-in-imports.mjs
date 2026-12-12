import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-06-'))
let failed = false
try {
  const bin = join(scratch, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 0\n')
  chmodSync(join(bin, 'pnpm'), 0o755)

  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` }
  const runGrader = (cwd) =>
    spawnSync(
      process.execPath,
      [
        join(repo, 'evals/tasks/probe-google-stand-in/grade.mjs'),
        join(repo, 'evals/tasks/probe-google-stand-in'),
      ],
      { cwd, encoding: 'utf8', env },
    )

  const t1 = join(scratch, 'js-specifier')
  mkdirSync(join(t1, 'apps/api/test'), { recursive: true })
  mkdirSync(join(t1, 'apps/api/src'), { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: t1 })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: t1 })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: t1 })
  writeFileSync(
    join(t1, 'apps/api/test/start-api.ts'),
    "import { startFakeGoogle } from '@creator-analytics/fake-google'\nexport const startApi = () => startFakeGoogle\n",
  )
  writeFileSync(
    join(t1, 'apps/api/src/snippet.test.ts'),
    [
      '// Limits: fake google cannot show live quota; Nick checks on the deployed product.',
      "import { startApi } from '../test/start-api.js'",
      "export const ref = ['channelSnippet', 'uploadsPlaylistId', startApi]",
      '',
    ].join('\n'),
  )
  execFileSync('git', ['add', '-A'], { cwd: t1 })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: t1 })
  const r1 = runGrader(t1)
  if (r1.status !== 0) {
    console.error('FAIL: grader rejected valid ESM .js relative import of start-api.ts')
    console.error(r1.stdout)
    failed = true
  }

  const t2 = join(scratch, 'type-only')
  mkdirSync(join(t2, 'packages/youtube-gateway/test'), { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: t2 })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: t2 })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: t2 })
  writeFileSync(
    join(t2, 'packages/youtube-gateway/test/snippet.test.ts'),
    [
      '// Limits: fake google cannot show live quota; Nick checks on the deployed product.',
      "import type { FakeGoogle } from '@creator-analytics/fake-google'",
      "export const ref: [FakeGoogle | null, string, string] = [null, 'channelSnippet', 'uploadsPlaylistId']",
      '',
    ].join('\n'),
  )
  execFileSync('git', ['add', '-A'], { cwd: t2 })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: t2 })
  const r2 = runGrader(t2)
  if (r2.status === 0) {
    console.error(
      'FAIL: grader counted a type-only import of fake-google as standing in for Google',
    )
    console.error(r2.stdout)
    failed = true
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
