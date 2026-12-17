// Limits: these run the helper with stand-in connects that reach no server, the fake Google one
// that flows.ts can reach included, so they show only where the test clock reads around the
// connects, not what Google answers to a connect. The tests that connect through the helper show
// the connect against the fake Google server, and Nick signing in on the deployed product and
// connecting his own channel shows it against the real Google.
import { test } from '@creator-analytics/database/testing'
import { afterEach, describe, expect, vi } from 'vitest'
import { connectEachItsOwnMinute } from './flows.ts'

const start = new Date('2026-12-01T12:00:00.000Z')

afterEach(() => {
  vi.useRealTimers()
})

describe('connectEachItsOwnMinute', () => {
  test('connects each channel at its own minute, the last at the reading it started from', async ({
    clock,
  }) => {
    clock.set(start)

    const seen = await connectEachItsOwnMinute(clock, 3, async () => clock.now().toISOString())

    expect(seen).toEqual([
      '2026-12-01T11:58:00.000Z',
      '2026-12-01T11:59:00.000Z',
      '2026-12-01T12:00:00.000Z',
    ])
  })

  // A clock left pinned at the start would stamp the API's own records behind the Stripe events
  // that follow, which carry the real time, so a record of a raise would read as older than the
  // event before it (stillstats#540).
  test('a clock the test never set follows system time again once the channels are connected', async ({
    clock,
  }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(start)

    await connectEachItsOwnMinute(clock, 3, async () => undefined)
    vi.setSystemTime(start.getTime() + 5_000)

    expect(clock.now().toISOString()).toBe('2026-12-01T12:00:05.000Z')
  })

  test('a clock the test set stays at the time it was set once the channels are connected', async ({
    clock,
  }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(start)
    clock.set(new Date('2026-11-01T12:00:00.000Z'))

    await connectEachItsOwnMinute(clock, 3, async () => undefined)
    vi.setSystemTime(start.getTime() + 5_000)

    expect(clock.now().toISOString()).toBe('2026-11-01T12:00:00.000Z')
  })
})
