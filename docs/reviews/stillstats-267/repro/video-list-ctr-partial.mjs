import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const context = fs.readFileSync(path.join(repo, 'CONTEXT.md'), 'utf8')
const videoListEntry = context.match(/\*\*Video list\*\*:\n([^\n]+)/)?.[1] ?? ''

// Passes once the untested partial-history CTR sort rule is restored to CONTEXT.md.
if (/follows every complete one/i.test(videoListEntry) && /ctr/i.test(videoListEntry)) {
  console.log('PASS: CONTEXT.md **Video list** states the partial-history rule for CTR sorts.')
  process.exit(0)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-267-ctr-partial-'))
try {
  const cfgPath = path.join(tmp, 'vitest.config.mts')
  const baseConfig = path.join(repo, 'vitest.config.ts')
  fs.writeFileSync(
    cfgPath,
    `import base from ${JSON.stringify(baseConfig)}
export default {
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'mutate-video-list-ctr-partial',
      enforce: 'pre',
      transform(code: string, id: string) {
        if (!id.endsWith('/apps/api/src/video-list.ts')) return null
        const target =
          'return !!video.partial || (isOneOf(historySortKeys, key) && !!video.historyPartial)'
        if (!code.includes(target)) {
          throw new Error('Mutation target not found in apps/api/src/video-list.ts')
        }
        console.log('[MUTATED:video-list-ctr-partial]')
        return code.replace(
          target,
          "return !!video.partial || (key === 'impressions' && !!video.historyPartial)",
        )
      },
    },
  ],
  test: {
    ...base.test,
    include: ['apps/api/src/video-history.test.ts'],
  },
}
`,
  )

  const run = spawnSync(
    'pnpm',
    ['exec', 'vitest', 'run', '--config', cfgPath, '--root', '.', '--reporter=dot'],
    { cwd: repo, encoding: 'utf8' },
  )
  const output = `${run.stdout}\n${run.stderr}`
  if (!output.includes('[MUTATED:video-list-ctr-partial]')) {
    console.error('ERROR: mutation did not execute.\n', output)
    process.exit(2)
  }
  if (run.status === 0) {
    console.error(
      'FAIL: CONTEXT.md deleted the partial-history CTR sort rule, yet breaking historyPartial for CTR sorts in apps/api/src/video-list.ts:377 left apps/api/src/video-history.test.ts green.',
    )
    const tail = output
      .split('\n')
      .filter((l) => /Test Files|Tests\s+\d|MUTATED/.test(l))
      .join('\n')
    console.error(tail)
    process.exit(1)
  }
  console.log('PASS: apps/api/src/video-history.test.ts caught the CTR partial-history mutation.')
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
