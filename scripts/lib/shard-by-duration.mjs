// Shares the test files out over the CI shards by how long each one takes, where Vitest's own split
// gives each shard the same count of files by the hash of their paths.
//
// The times are seconds on a CI runner, from `test-durations.json`, which
// `node scripts/update-test-durations.mjs` writes. They steer only the balance: a file with no time
// there counts as a short one, and a time that has gone stale makes a shard slower, never wrong.
// Every shard works out the same split from the same files, so each file runs in exactly one.

import { readFileSync } from 'node:fs'
import { relative, sep } from 'node:path'
import { BaseSequencer } from 'vitest/node'

const durationsUrl = new URL('../../test-durations.json', import.meta.url)

/** What each file costs beside its tests, in seconds: its imports, and its own environment. */
const fileOverhead = 1
/** The time of a file the table does not name, which holds each file of 2 seconds or more. */
const shortFile = 1

/**
 * The paths split into `count` groups: the slowest file first, each to the group with the least
 * time so far. The order of `paths` changes nothing.
 */
export function shardsOf(paths, count, durations) {
  const secondsOf = (path) => (durations[path] ?? shortFile) + fileOverhead
  const shards = Array.from({ length: count }, () => ({ seconds: 0, paths: [] }))
  const slowestFirst = [...paths].sort(
    (a, b) => secondsOf(b) - secondsOf(a) || (a < b ? -1 : a > b ? 1 : 0),
  )
  for (const path of slowestFirst) {
    const lightest = shards.reduce((least, shard) =>
      shard.seconds < least.seconds ? shard : least,
    )
    lightest.paths.push(path)
    lightest.seconds += secondsOf(path)
  }
  return shards.map((shard) => shard.paths)
}

/** Vitest's sequencer with `--shard` split by duration. The order within a shard stays Vitest's. */
export class DurationSequencer extends BaseSequencer {
  async shard(files) {
    const { root, shard } = this.ctx.config
    const pathOf = (spec) => relative(root, spec.moduleId).split(sep).join('/')
    const durations = JSON.parse(readFileSync(durationsUrl, 'utf8'))
    const mine = new Set(shardsOf(files.map(pathOf), shard.count, durations)[shard.index - 1])
    return files.filter((spec) => mine.has(pathOf(spec)))
  }
}
