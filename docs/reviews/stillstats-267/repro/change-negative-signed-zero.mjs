import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const context = fs.readFileSync(path.join(repo, 'CONTEXT.md'), 'utf8')
const changeEntry = context.match(/\*\*Change\*\*:\n([^\n]+)/)?.[1] ?? ''

// Passes once the "never a signed zero" rule is restored to CONTEXT.md.
if (/never a signed zero/i.test(changeEntry)) {
  console.log('PASS: CONTEXT.md **Change** states the never-a-signed-zero rule.')
  process.exit(0)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-267-neg-zero-'))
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
      name: 'mutate-card-change-neg-sub-unit',
      enforce: 'pre',
      transform(code: string, id: string) {
        if (!id.endsWith('/apps/web/src/card-change.ts')) return null
        const target = 'if (size === textOf(0, locale)) {'
        if (!code.includes(target)) {
          throw new Error('Mutation target not found in apps/web/src/card-change.ts')
        }
        console.log('[MUTATED:card-change-neg-sub-unit]')
        return code.replace(target, 'if (size === textOf(0, locale) && difference >= 0) {')
      },
    },
  ],
  test: {
    ...base.test,
    include: ['apps/web/src/card-change.test.ts'],
    globalSetup: [],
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
  if (!output.includes('[MUTATED:card-change-neg-sub-unit]')) {
    console.error('ERROR: mutation did not execute.\n', output)
    process.exit(2)
  }
  if (run.status === 0) {
    console.error(
      'FAIL: CONTEXT.md deleted the "never a signed zero" rule, yet letting negative sub-unit differences emit a signed zero in apps/web/src/card-change.ts:218 left apps/web/src/card-change.test.ts green.',
    )
    const tail = output
      .split('\n')
      .filter((l) => /Test Files|Tests\s+\d|MUTATED/.test(l))
      .join('\n')
    console.error(tail)
    process.exit(1)
  }
  console.log(
    'PASS: apps/web/src/card-change.test.ts caught the negative sub-unit signed-zero mutation.',
  )
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
