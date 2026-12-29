import { describe, expect, test } from 'vitest'
import { catalogue } from './catalogue.ts'

const hourMs = 60 * 60 * 1000

/** The privacy page's limit on a cached answer (ADR 0006). */
const retentionMs = 24 * hourMs
/** The longest an expired row waits for the sweep, which runs once an hour (`cacheSweep`). */
const sweepGapMs = hourMs

describe('the cache windows of every read', () => {
  // The read cache's constraint admits an expiry 24 hours after the read, so it cannot see the
  // hour an expired row can still wait for the sweep (ADR 0025).
  test('an answer and a refusal both leave the table within 24 hours, one sweep after they expire', () => {
    const tooLong = Object.entries(catalogue).flatMap(
      ([name, { cacheWindowMs, staleWindowMs = 0, refusalWindowMs }]) => {
        const answerMs = cacheWindowMs + staleWindowMs
        const kept = { answer: answerMs, refusal: refusalWindowMs ?? answerMs }
        return Object.entries(kept)
          .filter(([, keptMs]) => keptMs + sweepGapMs > retentionMs)
          .map(([payload, keptMs]) => `${name} ${payload}: ${keptMs / hourMs} hours`)
      },
    )

    expect(tooLong).toEqual([])
  })
})
