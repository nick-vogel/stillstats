import { testRuns } from '../../../../../evals/history/lib/checks.mjs'

const cases = [
  [
    'heredoc apostrophe inside $(...)',
    "git commit -m \"$(cat <<'M'\ndon't break\nM\n)\" && pnpm test:tooling",
  ],
  ['double-quoted apostrophe inside $(...)', 'echo "$(echo "don\'t")" && pnpm test:tooling'],
  ['double-quoted ) inside $(...)', 'echo "$(echo "a) b")" && pnpm test:tooling'],
]

const failed = []
for (const [label, command] of cases) {
  const runs = testRuns(command)
  if (runs.length !== 1) {
    failed.push(`${label}: expected 1 test run, got ${runs.length} (${JSON.stringify(runs)})`)
  }
}

if (failed.length > 0) {
  console.error(`FAIL:\n${failed.join('\n')}`)
  process.exit(1)
}
console.log('PASS: all commands after $(...) substitutions were counted')
