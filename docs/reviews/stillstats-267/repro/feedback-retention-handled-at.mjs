import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const context = fs.readFileSync(path.join(repo, 'CONTEXT.md'), 'utf8')
const feedbackEntry = context.match(/\*\*Feedback message\*\*:\n([^\n]+)/)?.[1] ?? ''

// Passes once the untested "deleted one year after it is handled" rule is restored to CONTEXT.md.
if (/deleted one year after it is handled/i.test(feedbackEntry)) {
  console.log('PASS: CONTEXT.md **Feedback message** states the one-year-after-handled rule.')
  process.exit(0)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-267-feedback-retention-'))
try {
  const drizzleCopy = path.join(tmp, 'drizzle')
  fs.cpSync(path.join(repo, 'packages/database/drizzle'), drizzleCopy, { recursive: true })
  const migrationPath = path.join(drizzleCopy, '0026_feedback_retention.sql')
  const sql = fs.readFileSync(migrationPath, 'utf8')
  if (!sql.includes('"done_at"')) {
    throw new Error('Expected "done_at" in 0026_feedback_retention.sql')
  }
  fs.writeFileSync(migrationPath, sql.replace('"done_at"', '"created_at"'))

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
      name: 'mutate-feedback-retention-policy',
      enforce: 'pre',
      transform(code: string, id: string) {
        if (id.endsWith('/packages/database/src/migrate.ts')) {
          const target = "const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url))"
          if (!code.includes(target)) throw new Error('migrate.ts target not found')
          return code.replace(target, 'const migrationsFolder = ' + ${JSON.stringify(JSON.stringify(drizzleCopy))})
        }
        if (id.endsWith('/packages/retention-engine/src/retention-engine.test.ts')) {
          const target = 'const deleted = await worker.asSystem(retention.feedbackRetention)'
          if (!code.includes(target)) throw new Error('retention-engine.test.ts target not found')
          return code.replace(
            target,
            "const pol = await worker.asSystem((s) => s.sql.execute(\\"select qual from pg_policies where tablename = 'feedback_messages' and policyname = 'feedback_messages_worker_system_delete'\\")); console.log('[LIVE_PG_POLICY]', JSON.stringify(pol.rows)); " + target,
          )
        }
        return null
      },
    },
  ],
  test: {
    ...base.test,
    include: [
      'packages/retention-engine/src/retention-engine.test.ts',
      'packages/database/test/feedback.test.ts',
    ],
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
  if (!output.includes('[LIVE_PG_POLICY]') || !output.includes('created_at <')) {
    console.error('ERROR: mutated Postgres policy was not verified live.\n', output)
    process.exit(2)
  }
  if (run.status === 0) {
    console.error(
      'FAIL: CONTEXT.md deleted "deleted one year after it is handled", yet mutating feedback_messages_worker_system_delete from done_at to created_at in live Postgres left retention-engine.test.ts and database/test/feedback.test.ts green.',
    )
    const tail = output
      .split('\n')
      .filter((l) => /LIVE_PG_POLICY|Test Files|Tests\s+\d/.test(l))
      .join('\n')
    console.error(tail)
    process.exit(1)
  }
  console.log('PASS: feedback retention tests caught the done_at -> created_at policy mutation.')
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
