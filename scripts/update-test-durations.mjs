// Writes test-durations.json, the times the CI shards are balanced by
// (scripts/lib/shard-by-duration.mjs), from the logs of one or more green CI runs on pull requests:
//   node scripts/update-test-durations.mjs <run id> [<run id> ...]
// A file's time is its median over the runs, in whole seconds. A file under 2 seconds is left out.
// Run it when the shards drift apart. It needs `gh`, signed in.

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { stripVTControlCharacters } from 'node:util'
import { runFromRepoRoot } from './lib/repo-root.mjs'

runFromRepoRoot()

const runs = process.argv.slice(2)
if (runs.length === 0) {
  console.error('Usage: node scripts/update-test-durations.mjs <run id> [<run id> ...]')
  process.exit(1)
}

const times = new Map()
for (const run of runs) {
  const log = execFileSync('gh', ['run', 'view', run, '--log'], {
    encoding: 'utf8',
    maxBuffer: 1024 ** 3,
  })
  for (const line of log.split('\n')) {
    // The production flag shards run some of the same files, on their own values: one suite's times
    // are enough to balance both.
    if (!line.startsWith('Shard ')) continue
    const text = stripVTControlCharacters(line).replaceAll(/\^\[\[[0-9;]*m/g, '')
    const found = text.match(/✓\s+(\S+\.test\.ts)\s+\(\d+ tests?.*?\)\s+(\d+)\s*ms/)
    if (found) times.set(found[1], [...(times.get(found[1]) ?? []), Number(found[2]) / 1000])
  }
}

if (times.size === 0) {
  console.error('No test times in these runs. Name green CI runs of a pull request.')
  process.exit(1)
}

const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
const slow = [...times]
  .map(([path, seconds]) => [path, Math.round(median(seconds))])
  .filter(([, seconds]) => seconds >= 2)
  .sort(([a], [b]) => (a < b ? -1 : 1))
writeFileSync(
  new URL('../test-durations.json', import.meta.url),
  `${JSON.stringify(Object.fromEntries(slow), null, 2)}\n`,
)
console.log(`${times.size} files read, ${slow.length} of 2 seconds or more written`)
