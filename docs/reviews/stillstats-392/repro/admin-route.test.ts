// Adversarial repro for stillstats#392, findings 1 and 2: the admin route for request timings.
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-392/repro/vitest.config.ts --root . admin-route
import { describe, expect } from 'vitest'
import type { Browser } from '../../../../apps/api/test/browser.ts'
import { signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { requestTimings, type WebDatabase } from '../../../../packages/database/src/index.ts'
import { test } from '../../../../packages/database/test/harness.ts'

const nick = { sub: '392901', email: 'break-timings-nick@example.com', name: 'Nick' }
const signInTime = new Date('2026-12-01T00:00:00.000Z')
const invalidQuery = { status: 400, body: { error: 'invalid_query' } }

async function answerOf(response: Response) {
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

function queryTimings(browser: Browser, query: string) {
  return browser.fetch(`/api/admin/request-timings${query}`).then(answerOf)
}

async function startWithAdmin(web: WebDatabase, clock: () => Date) {
  const adminUserIds = new Set<string>()
  const api = await startApi(web, { adminUserIds, clock })
  const admin = await signIn(api, nick)
  adminUserIds.add(await userIdOf(web, nick.email))
  return { api, admin }
}

function seedTiming(web: WebDatabase, finishedAt: Date, route: string) {
  return web.asAnonymous((scope) =>
    scope.sql
      .insert(requestTimings)
      .values({ finishedAt, method: 'GET', route, status: 200, totalMs: 1, reads: [] }),
  )
}

describe('the admin route for request timings, attacked (stillstats#392)', () => {
  // Finding 1.
  test('a well-formed bound whose instant falls outside the years 0001 to 9999 answers 400 invalid_query, and the widest range inside them answers the rows', async ({
    web,
    clock,
  }) => {
    clock.set(signInTime)
    const { api, admin } = await startWithAdmin(web, clock.now)
    await seedTiming(web, new Date('2026-12-10T10:00:00.000Z'), '/api/one-row')
    // Past the one-minute window-close allowance for the widest valid year-9999 upper bound.
    clock.set(new Date(Date.UTC(9999, 11, 31, 23, 59, 59) + 60_000))
    const reportsBefore = api.reporter.reports.length

    const widest = await queryTimings(admin, '?from=0001-01-01T00:00:00Z&to=9999-12-31T23:59:59Z')
    const yearZero = await queryTimings(admin, '?from=0000-01-01T00:00:00Z&to=2026-12-11T00:00:00Z')
    // Year 0001 in the text, year 0000 as an instant.
    const yearZeroByOffset = await queryTimings(
      admin,
      '?from=0001-01-01T00:00:00%2B01:00&to=2026-12-11T00:00:00Z',
    )
    // Year 9999 in the text, year 10000 as an instant.
    const pastYear9999 = await queryTimings(
      admin,
      '?from=2026-12-01T00:00:00Z&to=9999-12-31T23:59:59-01:00',
    )

    expect(widest.status).toBe(200)
    expect(widest.body.timings.map(({ route }: { route: string }) => route)).toContain(
      '/api/one-row',
    )
    expect({ yearZero, yearZeroByOffset, pastYear9999 }).toEqual({
      yearZero: invalidQuery,
      yearZeroByOffset: invalidQuery,
      pastYear9999: invalidQuery,
    })
    expect(api.reporter.reports.slice(reportsBefore)).toEqual([])
  })

  // Finding 2.
  test('a bound finer than a millisecond answers 400 invalid_query, since the route would read it as the millisecond before', async ({
    web,
    clock,
  }) => {
    clock.set(signInTime)
    const { admin } = await startWithAdmin(web, clock.now)
    await seedTiming(web, new Date('2026-12-10T10:00:00.000Z'), '/api/at-000')
    await seedTiming(web, new Date('2026-12-10T10:00:00.999Z'), '/api/at-999')
    // Past the one-minute window-close allowance for the millisecond control query below.
    clock.set(new Date('2026-12-10T10:02:00.000Z'))

    // Today this answers both rows, though 10:00:00.000 is before a `from` of 10:00:00.0005.
    const fineFrom = await queryTimings(
      admin,
      '?from=2026-12-10T10:00:00.0005Z&to=2026-12-10T10:00:01Z',
    )
    // Today this answers /api/at-000 alone, though 10:00:00.999 is before a `to` of 10:00:00.9995.
    const fineTo = await queryTimings(
      admin,
      '?from=2026-12-10T10:00:00Z&to=2026-12-10T10:00:00.9995Z',
    )
    const millisecond = await queryTimings(
      admin,
      '?from=2026-12-10T10:00:00.001Z&to=2026-12-10T10:00:01.000Z',
    )

    expect({ fineFrom, fineTo }).toEqual({ fineFrom: invalidQuery, fineTo: invalidQuery })
    expect(millisecond.body.timings.map(({ route }: { route: string }) => route)).toEqual([
      '/api/at-999',
    ])
  })
})
