import { expect, test } from 'vitest'
import { shardsOf } from './shard-by-duration.mjs'

const paths = Array.from({ length: 53 }, (_, index) => `apps/web/src/file-${index}.test.ts`)
const durations = Object.fromEntries(paths.slice(0, 20).map((path, index) => [path, 2 + index * 3]))

test.for([1, 2, 8, 10, 60])('every file runs in exactly one of %i shards', (count) => {
  const shards = shardsOf(paths, count, durations)

  expect(shards).toHaveLength(count)
  expect(shards.flat().sort()).toEqual([...paths].sort())
})

test('each shard works out the same split, whatever order it finds the files in', () => {
  expect(shardsOf([...paths].reverse(), 8, durations)).toEqual(shardsOf(paths, 8, durations))
})

test('two slow files never share a shard while another holds only short ones', () => {
  const [first, second] = shardsOf(paths, 2, { [paths[0]]: 100, [paths[1]]: 100 })

  expect([first, second].map((shard) => shard.filter((path) => paths.indexOf(path) < 2))).toEqual([
    [paths[0]],
    [paths[1]],
  ])
})

test('a time for a file that is gone adds no file', () => {
  expect(shardsOf(paths, 8, { 'apps/web/src/gone.test.ts': 90 }).flat()).toHaveLength(paths.length)
})
