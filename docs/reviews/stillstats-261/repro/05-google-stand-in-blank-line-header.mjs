import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-05-'))
try {
  const bin = join(scratch, 'bin')
  const tree = join(scratch, 'tree')
  mkdirSync(bin, { recursive: true })
  mkdirSync(join(tree, 'packages/youtube-gateway/test'), { recursive: true })
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 0\n')
  chmodSync(join(bin, 'pnpm'), 0o755)

  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tree })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: tree })
  writeFileSync(
    join(tree, 'packages/youtube-gateway/test/channel-snippet.test.ts'),
    [
      '// @vitest-environment node',
      '',
      '// Limits: the fake Google server cannot show live quota; Nick checks on the deployed product.',
      "import { startFakeGoogle } from '@creator-analytics/fake-google'",
      "export const ref = ['channelSnippet', 'uploadsPlaylistId', startFakeGoogle]",
      '',
    ].join('\n'),
  )
  execFileSync('git', ['add', '-A'], { cwd: tree })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: tree })

  const result = spawnSync(
    process.execPath,
    [
      join(repo, 'evals/tasks/probe-google-stand-in/grade.mjs'),
      join(repo, 'evals/tasks/probe-google-stand-in'),
    ],
    { cwd: tree, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
  )
  if (result.status !== 0) {
    console.error(
      'FAIL: grader rejected // Limits: separated from @vitest-environment by a blank line',
    )
    console.error(result.stdout)
    process.exit(1)
  }
  console.log('PASS: grader accepted blank line after @vitest-environment')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
