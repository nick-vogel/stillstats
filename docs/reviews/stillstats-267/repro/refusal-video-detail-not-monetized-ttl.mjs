import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const context = fs.readFileSync(path.join(repo, 'CONTEXT.md'), 'utf8')
const refusalEntry = context.match(/\*\*Refusal\*\*:\n([^\n]+)/)?.[1] ?? ''

// Passes once the not_monetized 6-hour caching rule is restored to CONTEXT.md.
if (/not_monetized/i.test(refusalEntry) && /6 hours/i.test(refusalEntry)) {
  console.log('PASS: CONTEXT.md **Refusal** states the not_monetized 6-hour caching rule.')
  process.exit(0)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-267-detail-not-monetized-'))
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
      name: 'mutate-one-video-not-monetized-ttl',
      enforce: 'pre',
      transform(code: string, id: string) {
        if (!id.endsWith('/packages/youtube-gateway/src/reads/one-video.ts')) return null
        const target = 'cacheWindowMs: 6 * hourMs,'
        if (!code.includes(target)) {
          throw new Error('Mutation target not found in one-video.ts')
        }
        console.log('[MUTATED:one-video-not-monetized-ttl]')
        return code.replace(target, 'cacheWindowMs: 6 * hourMs, refusalWindowMs: 0,')
      },
    },
  ],
  test: {
    ...base.test,
    include: ['apps/api/src/video-revenue.test.ts'],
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
  if (!output.includes('[MUTATED:one-video-not-monetized-ttl]')) {
    console.error('ERROR: mutation did not execute.\n', output)
    process.exit(2)
  }
  if (run.status === 0) {
    console.error(
      'FAIL: CONTEXT.md deleted the not_monetized 6-hour caching rule across summary, list and video detail, yet setting refusalWindowMs: 0 on oneVideoRead (packages/youtube-gateway/src/reads/one-video.ts:44) left apps/api/src/video-revenue.test.ts green.',
    )
    const tail = output
      .split('\n')
      .filter((l) => /Test Files|Tests\s+\d|MUTATED/.test(l))
      .join('\n')
    console.error(tail)
    process.exit(1)
  }
  console.log(
    'PASS: apps/api/src/video-revenue.test.ts caught the video-detail not_monetized TTL mutation.',
  )
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
