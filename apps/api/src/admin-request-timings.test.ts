// Limits: these tests sign in through the fake Google server that start-api.ts starts, so they
// cannot show Google's real consent screen or the account it signs in. The human step is Nick
// signing in on the deployed product and reading the request timings as the admin.
import type {
  AdminRequestTiming,
  AdminRequestTimingsAnswer,
  ErrorAnswer,
} from '@creator-analytics/api-types'
import { requestTimings, type WebDatabase } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { answerOf, signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { requestTimingsRangeOf } from './admin-request-timings.ts'

const nick = { sub: '392001', email: 'admin-timings-nick@example.com', name: 'Nick' }
const creator = { sub: '392002', email: 'admin-timings-creator@example.com', name: 'A Creator' }

const notFound = { status: 404, body: { error: 'not_found' } satisfies ErrorAnswer }
const invalidQuery = { status: 400, body: { error: 'invalid_query' } satisfies ErrorAnswer }
const windowOpen = { status: 400, body: { error: 'window_open' } satisfies ErrorAnswer }
// Earlier than any queried range, so sign-in requests never fall inside a test's query window.
const signInTime = new Date('2026-12-01T00:00:00.000Z')
// At least one minute past every test's closed query window.
const afterWindows = new Date('2026-12-11T01:00:00.000Z')

function queryTimings(browser: Browser, query: string) {
  return browser.fetch(`/api/admin/request-timings${query}`).then(answerOf)
}

async function startWithAdmin(web: WebDatabase, clock?: () => Date) {
  const adminUserIds = new Set<string>()
  const api = await startApi(web, { adminUserIds, ...(clock && { clock }) })
  const admin = await signIn(api, nick)
  adminUserIds.add(await userIdOf(web, nick.email))
  const visitor = await signIn(api, creator)
  return { api, admin, visitor, adminUserIds }
}

async function seedTiming(
  web: WebDatabase,
  row: {
    finishedAt: Date
    method: string
    route: string
    status: number
    totalMs: number
    reads: AdminRequestTiming['reads']
  },
) {
  await web.asAnonymous((scope) => scope.sql.insert(requestTimings).values(row))
}

describe('the admin route for request timings (stillstats#392)', () => {
  test('answers rows in the half-open range [from, to) oldest first, placing a boundary row in the next back-to-back window only', async ({
    web,
    clock,
  }) => {
    clock.set(signInTime)
    const { admin } = await startWithAdmin(web, clock.now)
    const before = new Date('2026-12-10T09:59:59.999Z')
    const start = new Date('2026-12-10T10:00:00.000Z')
    const middle = new Date('2026-12-10T11:30:00.000Z')
    const boundary = new Date('2026-12-10T12:00:00.000Z')
    const nextEnd = new Date('2026-12-10T14:00:00.000Z')

    await seedTiming(web, {
      finishedAt: before,
      method: 'GET',
      route: '/api/before',
      status: 200,
      totalMs: 5,
      reads: [],
    })
    await seedTiming(web, {
      finishedAt: middle,
      method: 'GET',
      route: '/api/channels/:channelId/videos',
      status: 200,
      totalMs: 142.3,
      reads: [
        { name: 'uploads', cache: 'hit', googleMs: 0, databaseMs: 3.5 },
        { name: 'videoMetrics', cache: 'miss', googleMs: 120.1, databaseMs: 4.2 },
      ],
    })
    await seedTiming(web, {
      finishedAt: start,
      method: 'GET',
      route: '/api/channels/:channelId/summary',
      status: 400,
      totalMs: 2.4,
      reads: [],
    })
    await seedTiming(web, {
      finishedAt: boundary,
      method: 'POST',
      route: '/api/events',
      status: 204,
      totalMs: 8.7,
      reads: [],
    })
    await seedTiming(web, {
      finishedAt: nextEnd,
      method: 'GET',
      route: '/api/after',
      status: 200,
      totalMs: 6,
      reads: [],
    })
    clock.set(afterWindows)

    const firstWindow = await queryTimings(
      admin,
      `?from=${encodeURIComponent(start.toISOString())}&to=${encodeURIComponent(boundary.toISOString())}`,
    )
    const secondWindow = await queryTimings(
      admin,
      `?from=${encodeURIComponent(boundary.toISOString())}&to=${encodeURIComponent(nextEnd.toISOString())}`,
    )

    expect(firstWindow).toEqual({
      status: 200,
      body: {
        timings: [
          {
            finishedAt: start.toISOString(),
            method: 'GET',
            route: '/api/channels/:channelId/summary',
            status: 400,
            totalMs: 2.4,
            reads: [],
          },
          {
            finishedAt: middle.toISOString(),
            method: 'GET',
            route: '/api/channels/:channelId/videos',
            status: 200,
            totalMs: 142.3,
            reads: [
              { name: 'uploads', cache: 'hit', googleMs: 0, databaseMs: 3.5 },
              { name: 'videoMetrics', cache: 'miss', googleMs: 120.1, databaseMs: 4.2 },
            ],
          },
        ],
      } satisfies AdminRequestTimingsAnswer,
    })
    expect(secondWindow).toEqual({
      status: 200,
      body: {
        timings: [
          {
            finishedAt: boundary.toISOString(),
            method: 'POST',
            route: '/api/events',
            status: 204,
            totalMs: 8.7,
            reads: [],
          },
        ],
      } satisfies AdminRequestTimingsAnswer,
    })
  })

  test('accepts ISO timestamps with numeric timezone offsets', async ({ web, clock }) => {
    clock.set(signInTime)
    const { admin } = await startWithAdmin(web, clock.now)
    await seedTiming(web, {
      finishedAt: new Date('2026-12-10T04:59:59.999-05:00'),
      method: 'GET',
      route: '/api/before-offset',
      status: 200,
      totalMs: 3.1,
      reads: [],
    })
    await seedTiming(web, {
      finishedAt: new Date('2026-12-10T10:30:00.000Z'),
      method: 'GET',
      route: '/api/me',
      status: 200,
      totalMs: 4.5,
      reads: [],
    })
    await seedTiming(web, {
      finishedAt: new Date('2026-12-10T13:00:00.000+02:00'),
      method: 'GET',
      route: '/api/at-offset-end',
      status: 200,
      totalMs: 2.2,
      reads: [],
    })
    clock.set(afterWindows)

    const matched = await queryTimings(
      admin,
      `?from=${encodeURIComponent('2026-12-10T05:00:00-05:00')}&to=${encodeURIComponent('2026-12-10T13:00:00+02:00')}`,
    )

    expect(matched).toEqual({
      status: 200,
      body: {
        timings: [
          {
            finishedAt: '2026-12-10T10:30:00.000Z',
            method: 'GET',
            route: '/api/me',
            status: 200,
            totalMs: 4.5,
            reads: [],
          },
        ],
      },
    })
  })

  test('answers an empty list when no row falls in range', async ({ web, clock }) => {
    clock.set(signInTime)
    const { admin } = await startWithAdmin(web, clock.now)
    await seedTiming(web, {
      finishedAt: new Date('2026-12-10T10:30:00.000Z'),
      method: 'GET',
      route: '/api/me',
      status: 200,
      totalMs: 4.5,
      reads: [],
    })
    clock.set(afterWindows)

    const empty = await queryTimings(admin, '?from=2026-12-09T00:00:00Z&to=2026-12-09T23:59:59Z')

    expect(empty).toEqual({ status: 200, body: { timings: [] } })
  })

  test('answers a window that ended at least one minute ago and refuses one that ended more recently with 400 window_open', async ({
    web,
    clock,
  }) => {
    clock.set(signInTime)
    const { admin } = await startWithAdmin(web, clock.now)
    await seedTiming(web, {
      finishedAt: new Date('2026-12-10T11:59:30.000Z'),
      method: 'GET',
      route: '/api/me',
      status: 200,
      totalMs: 4.5,
      reads: [],
    })
    clock.set(new Date('2026-12-10T12:01:00.000Z'))

    const closed = await queryTimings(
      admin,
      '?from=2026-12-10T11:59:00.000Z&to=2026-12-10T12:00:00.000Z',
    )
    const stillOpen = await queryTimings(
      admin,
      '?from=2026-12-10T11:59:00.000Z&to=2026-12-10T12:00:00.001Z',
    )

    expect(closed).toEqual({
      status: 200,
      body: {
        timings: [
          {
            finishedAt: '2026-12-10T11:59:30.000Z',
            method: 'GET',
            route: '/api/me',
            status: 200,
            totalMs: 4.5,
            reads: [],
          },
        ],
      },
    })
    expect(stillOpen).toEqual(windowOpen)
  })

  test('a query missing a bound, naming one twice or with a bound that is no timestamp answers 400 invalid_query', async ({
    web,
  }) => {
    const { admin } = await startWithAdmin(web)

    for (const query of [
      '',
      '?from=2026-12-10T00:00:00Z',
      '?to=2026-12-10T00:00:00Z',
      '?from=2026-12-10&to=2026-12-11',
      '?from=2026-12-10T00:00:00Z&from=2026-12-10T01:00:00Z&to=2026-12-11T00:00:00Z',
      '?from=2026-12-10T00:00:00Z&to=2026-12-11T00:00:00Z&to=2026-12-12T00:00:00Z',
    ]) {
      expect([query, await queryTimings(admin, query)]).toEqual([query, invalidQuery])
    }
  })

  test('the allowlisted admin reads the route, while a signed-out visitor, a signed-in non-admin, and an admin with an empty allowlist each get 404', async ({
    web,
    clock,
  }) => {
    clock.set(signInTime)
    const { api, admin, visitor, adminUserIds } = await startWithAdmin(web, clock.now)
    await seedTiming(web, {
      finishedAt: new Date('2026-12-10T12:00:00.000Z'),
      method: 'GET',
      route: '/api/me',
      status: 200,
      totalMs: 4.5,
      reads: [],
    })
    clock.set(afterWindows)
    const path = '/api/admin/request-timings?from=2026-12-10T00:00:00Z&to=2026-12-11T00:00:00Z'

    const allowed = await admin.fetch(path).then(answerOf)
    const signedOut = await fetch(`${api.origin}${path}`, {
      headers: { origin: api.origin },
    }).then(answerOf)
    const offAllowlist = await visitor.fetch(path).then(answerOf)
    adminUserIds.clear()
    const emptied = await admin.fetch(path).then(answerOf)

    expect(allowed).toMatchObject({ status: 200, body: { timings: [{ route: '/api/me' }] } })
    expect(signedOut).toEqual(notFound)
    expect(offAllowlist).toEqual(notFound)
    expect(emptied).toEqual(notFound)
  })
})

describe('the range of a request timings query', () => {
  test.for([
    ['not-a-date', '2026-12-10T00:00:00Z'],
    ['2026-12-10', '2026-12-11'],
    ['2026-12-10T00:00:00', '2026-12-11T00:00:00Z'],
    ['2026-02-30T00:00:00Z', '2026-12-11T00:00:00Z'],
    ['2026-12-10T24:00:00Z', '2026-12-11T00:00:00Z'],
    ['2026-12-10T25:00:00Z', '2026-12-11T00:00:00Z'],
    ['2026-12-11T00:00:00Z', '2026-12-10T00:00:00Z'],
    ['0000-01-01T00:00:00Z', '2026-12-11T00:00:00Z'],
    ['0001-01-01T00:00:00+01:00', '2026-12-11T00:00:00Z'],
    ['2026-12-01T00:00:00Z', '9999-12-31T23:59:59-01:00'],
    ['2026-12-10T10:00:00.0005Z', '2026-12-10T10:00:01Z'],
    ['2026-12-10T10:00:00Z', '2026-12-10T10:00:00.9995Z'],
  ] as const)('from %s to %s is no range', ([from, to]) => {
    expect(requestTimingsRangeOf(from, to)).toBeUndefined()
  })
})
