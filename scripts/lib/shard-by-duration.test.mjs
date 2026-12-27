import { expect, test } from 'vitest'
import { DurationSequencer, sequencerFor, shardsOf } from './shard-by-duration.mjs'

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

test.for([
  ['a string', '30s'],
  ['null', null],
  ['a negative number', -50],
  ['an object', {}],
])('%s in place of a time leaves each file in one shard, in any order', ([, bad]) => {
  const files = ['a.test.ts', 'b.test.ts', 'c.test.ts', 'd.test.ts']
  const times = { 'a.test.ts': 10, 'b.test.ts': bad, 'c.test.ts': 20, 'd.test.ts': 1 }
  const asShort = { 'a.test.ts': 10, 'c.test.ts': 20, 'd.test.ts': 1 }

  expect(shardsOf(files, 2, times)).toEqual(shardsOf(files, 2, asShort))
  expect(shardsOf(['c.test.ts', 'a.test.ts', 'b.test.ts', 'd.test.ts'], 2, times)).toEqual(
    shardsOf(files, 2, times),
  )
})

test('a file under two Vitest projects runs once for each, in the same shard', async () => {
  const root = process.cwd()
  const specs = [
    ['unit', 'a'],
    ['browser', 'a'],
    ['unit', 'b'],
    ['unit', 'c'],
  ].map(([project, name]) => ({ project, moduleId: `${root}/apps/web/src/${name}.test.ts` }))
  const picked = await Promise.all(
    [1, 2].map((index) =>
      new DurationSequencer({ config: { root, shard: { index, count: 2 } } }).shard(specs),
    ),
  )

  expect(picked.flat()).toHaveLength(specs.length)
  expect(new Set(picked.flat()).size).toBe(specs.length)
})

test.for([
  [['vitest', 'run'], undefined],
  [['vitest', 'run', '--sequence.shuffle'], undefined],
  [['vitest', 'run', '--shard=1/2'], DurationSequencer],
  [['vitest', 'run', '--shard', '1/2'], DurationSequencer],
])('%j picks the sequencer', ([argv, sequencer]) => {
  expect(sequencerFor(argv)).toBe(sequencer)
})
