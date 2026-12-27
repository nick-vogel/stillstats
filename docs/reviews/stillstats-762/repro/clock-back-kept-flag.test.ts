import { expect, test } from 'vitest'
import { keptFlag } from '../../../../apps/extension/src/kept-flag.ts'
import { memoryFlagKeep } from '../../../../apps/extension/src/testing.ts'

test('keptFlag does not resurrect a future-dated on answer after a clock setback and a failed read', async () => {
  let at = 10_000_000
  const keep = memoryFlagKeep()
  const answers: (boolean | undefined)[] = [true, undefined, false]
  let reads = 0
  const isOn = keptFlag({
    keep,
    now: () => at,
    readFlag: async () => {
      const answer = answers[reads]
      reads += 1
      return answer
    },
  })

  expect(await isOn()).toBe(true)
  expect(reads).toBe(1)

  // Clock steps back 70 minutes before the recorded timestamp; the re-read fails.
  at = 10_000_000 - 70 * 60_000
  expect(await isOn()).toBe(false)
  expect(reads).toBe(2)

  // Once the clock passes the old timestamp, the stale on answer must not be resurrected.
  at = 10_000_001
  const result = await isOn()

  expect(reads).toBe(3)
  expect(result).toBe(false)
})
