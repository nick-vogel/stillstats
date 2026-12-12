// The shared replay grader: `node evals/graders/replay.mjs <task folder>`, run with the final tree as
// its working directory. It passes when the task's hidden tests pass, then the arm's own lint,
// typecheck and private-terms check, which are the checks the replayed ticket's pull request had to
// pass. They are the arm's own, so a lint failure the agent saw and fixed counts as a pass. It stops
// at the first check that fails, and exits with its code.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const taskDir = process.argv[2]
if (!taskDir) {
  console.error('Usage: node evals/graders/replay.mjs <task folder>')
  process.exit(2)
}
const { hidden } = JSON.parse(readFileSync(join(taskDir, 'task.json'), 'utf8'))

const checks = [
  ['pnpm', 'exec', 'vitest', 'run', ...hidden],
  ['pnpm', 'lint'],
  ['pnpm', 'typecheck'],
  ['pnpm', 'check:private'],
]

for (const [command, ...args] of checks) {
  console.log(`$ ${command} ${args.join(' ')}`)
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.status !== 0) {
    console.log(`The replay grader failed at: ${command} ${args.join(' ')}`)
    process.exit(result.status ?? 1)
  }
}
console.log('The replay grader passed: the hidden tests, lint, typecheck and check:private.')
