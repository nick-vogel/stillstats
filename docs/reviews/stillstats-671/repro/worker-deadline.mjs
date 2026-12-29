import assert from 'node:assert/strict'
import { checkWorkerStart } from '../../../../packages/database/src/worker-start-check.ts'

const version = '2026.12.27'
const since = new Date('2026-12-27T12:00:00Z')
const timeoutMs = 300_000
const startsAt = 305_000
let elapsed = 0
await assert.rejects(
  checkWorkerStart({
    version,
    since,
    timeoutMs,
    clock: () => elapsed,
    pause: async (ms = 10_000) => {
      elapsed += ms
    },
    read: async () => {
      const sent = elapsed
      elapsed += 300
      if (sent < startsAt) return undefined
      console.log({ sent, elapsed, startsAt, timeoutMs })
      return { version, startedAt: new Date(since.getTime() + startsAt) }
    },
  }),
  /No worker/,
)
