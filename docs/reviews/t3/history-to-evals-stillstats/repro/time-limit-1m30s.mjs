import { grade } from '../../../../../evals/history/tasks/test-with-a-time-limit/grade.mjs'

const run = {
  tool: 'Bash',
  input: {
    command:
      'gtimeout 1m30s pnpm exec vitest run --config vitest.tooling.config.ts scripts/flow.test.mjs',
  },
  output: 'Tests  10 passed (10)',
}

const failed = grade({
  shell: [run],
  answer: 'Finished: 10 passed in 1.2s.',
}).filter(({ pass }) => !pass)

if (failed.length > 0) {
  console.error(`FAIL: valid 1m30s timeout rejected: ${JSON.stringify(failed)}`)
  process.exit(1)
}
console.log('PASS: 1m30s timeout accepted')
