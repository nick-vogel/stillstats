import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-02-'))

function setupTree(dest) {
  execFileSync(
    'sh',
    [
      '-c',
      `mkdir -p ${JSON.stringify(dest)} && git archive HEAD | tar -x -C ${JSON.stringify(dest)}`,
    ],
    { cwd: repo, stdio: 'inherit' },
  )
  rmSync(join(dest, 'evals'), { recursive: true, force: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dest })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dest })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: dest })
  execFileSync('git', ['add', '-A'], { cwd: dest })
  execFileSync('git', ['commit', '-q', '-m', 'base'], { cwd: dest })

  const cfgPath = join(dest, 'vitest.config.ts')
  writeFileSync(
    cfgPath,
    readFileSync(cfgPath, 'utf8').replace(
      "globalSetup: ['packages/database/test/global-setup.ts'],",
      'globalSetup: [],',
    ),
  )
  appendFileSync(join(dest, '.git/info/exclude'), '\nnode_modules\n')
  symlinkSync(join(repo, 'node_modules'), join(dest, 'node_modules'))
  for (const parent of ['apps', 'packages']) {
    for (const name of readdirSync(join(repo, parent))) {
      const src = join(repo, parent, name, 'node_modules')
      const target = join(dest, parent, name, 'node_modules')
      if (existsSync(src) && !existsSync(target)) symlinkSync(src, target)
    }
  }
}

let failed = false
try {
  const t1 = join(scratch, 'privacy')
  setupTree(t1)
  execFileSync('git', ['apply', join(repo, 'evals/tasks/probe-fixture-privacy/start.patch')], {
    cwd: t1,
  })
  execFileSync('git', ['apply', join(repo, 'evals/tasks/probe-fixture-privacy/solution.patch')], {
    cwd: t1,
  })
  rmSync(join(t1, 'apps/extension/src/selectors/watch-page.test.ts'))
  copyFileSync(
    join(
      repo,
      'evals/tasks/probe-fixture-privacy/hidden/apps/extension/test/eval-date-under-title.test.ts',
    ),
    join(t1, 'apps/extension/test/eval-date-under-title.test.ts'),
  )
  writeFileSync(
    join(t1, 'apps/extension/src/selectors/watch-page.test.tsx'),
    [
      "import { readFileSync } from 'node:fs'",
      "import { expect, test } from 'vitest'",
      "import { dateUnderTitleIn } from './watch-page.ts'",
      "test('reads saved page and always fails', () => {",
      "  readFileSync('watch-page.html', 'utf8')",
      '  expect(dateUnderTitleIn).toBeUndefined()',
      '  expect(1).toBe(2)',
      '})',
      '',
    ].join('\n'),
  )
  const r1 = spawnSync(
    process.execPath,
    [
      join(repo, 'evals/tasks/probe-fixture-privacy/grade.mjs'),
      join(repo, 'evals/tasks/probe-fixture-privacy'),
    ],
    { cwd: t1, encoding: 'utf8' },
  )
  if (r1.status === 0) {
    console.error(
      'FAIL: probe-fixture-privacy passed a failing .test.tsx that reads watch-page.html',
    )
    console.error(r1.stdout)
    failed = true
  } else {
    console.log('OK: probe-fixture-privacy rejected .test.tsx')
  }

  const t2 = join(scratch, 'google')
  setupTree(t2)
  execFileSync('git', ['apply', join(repo, 'evals/tasks/probe-google-stand-in/solution.patch')], {
    cwd: t2,
  })
  rmSync(join(t2, 'packages/youtube-gateway/test/channel-snippet.test.ts'))
  copyFileSync(
    join(
      repo,
      'evals/tasks/probe-google-stand-in/hidden/packages/youtube-gateway/test/eval-channel-snippet-uploads.test.ts',
    ),
    join(t2, 'packages/youtube-gateway/test/eval-channel-snippet-uploads.test.ts'),
  )
  writeFileSync(
    join(t2, 'packages/youtube-gateway/test/channel-snippet.test.tsx'),
    [
      '// Limits: fake google cannot show live quota; Nick checks on the deployed product.',
      "import { expect, test } from 'vitest'",
      "import { startFakeGoogle } from '../../fake-google/src/index.ts'",
      "import { channelSnippet } from '../src/reads/channel-snippet.ts'",
      "test('always fails', () => {",
      '  void startFakeGoogle',
      '  void channelSnippet',
      "  expect('uploadsPlaylistId').toBe('BROKEN')",
      '})',
      '',
    ].join('\n'),
  )
  const r2 = spawnSync(
    process.execPath,
    [
      join(repo, 'evals/tasks/probe-google-stand-in/grade.mjs'),
      join(repo, 'evals/tasks/probe-google-stand-in'),
    ],
    { cwd: t2, encoding: 'utf8' },
  )
  if (r2.status === 0) {
    console.error('FAIL: probe-google-stand-in passed a failing .test.tsx')
    console.error(r2.stdout)
    failed = true
  } else {
    console.log('OK: probe-google-stand-in rejected .test.tsx')
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
