import { createVitest } from 'vitest/node'

const vitest = await createVitest('test', { watch: false, config: './vitest.config.ts' })
try {
  await vitest.standalone()
  const first = await vitest.runTestFiles(['packages/api-types/src/days.test.ts'])
  const firstFailed = first.testModules.some((m) => m.state() !== 'passed')
  if (firstFailed) {
    console.error('Unexpected failure in first (non-Postgres) run')
    process.exit(2)
  }
  const second = await vitest.runTestFiles(['packages/database/test/worker-databases.test.ts'])
  const dbModule = second.testModules.find((m) =>
    m.moduleId.endsWith('packages/database/test/worker-databases.test.ts'),
  )
  if (!dbModule || dbModule.state() !== 'passed') {
    const errors = dbModule
      ? [...dbModule.children.allTests()].flatMap((t) =>
          (t.result()?.errors ?? []).map((e) => e.message),
        )
      : ['module missing']
    console.error(
      'BROKEN: second programmatic run of a Postgres-listed file failed:',
      errors.join('; '),
    )
    process.exit(1)
  }
  console.log('FIXED: second programmatic run started Postgres and passed')
} finally {
  await vitest.close()
}
