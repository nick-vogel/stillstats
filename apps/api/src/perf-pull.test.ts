// Limits: OpenPanel and GlitchTip are answered here by recorded answers in the shape each served
// on 2026-12-11, with sample ids and figures, never their real hosts. The request timings come from
// the API's own admin route, started with the test database. So no test here sees a change on
// either provider's side: a new answer shape, a new paging fault, a rate limit or a credential the
// provider stopped taking. The human step that does is the run itself, `pnpm perf:pull`, whose
// manifest names each export's count, its paging and what it still lacks.
import { existsSync, writeFileSync } from 'node:fs'
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AdminRequestTiming } from '@creator-analytics/api-types'
import { requestTimings, type WebDatabase } from '@creator-analytics/database'
import { test as databaseTest } from '@creator-analytics/database/testing'
import { describe, expect, test } from 'vitest'
import { signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import {
  type OpenPanelEvent,
  outRefusalOf,
  type PerfPull,
  type PerfPullSettings,
  perfPull,
  perfPullSettingsOf,
  pullOpenPanelEvents,
  pullRequestTimings,
  pullTransactionGroups,
  utcDayWindowsOf,
  writePerfPull,
} from './perf-pull.ts'

const now = new Date('2026-12-28T14:00:00.000Z')

const env = {
  STILLSTATS_SESSION_COOKIE: 'better-auth.session_token=the-session-value',
  OPENPANEL_API_URL: 'https://openpanel.example.com/api',
  OPENPANEL_READ_CLIENT_ID: 'the-client-id',
  OPENPANEL_READ_CLIENT_SECRET: 'the-client-secret',
  OPENPANEL_PROJECT_ID: 'the-project',
  GLITCHTIP_API_URL: 'https://glitchtip.example.com/api/0/organizations/example',
  GLITCHTIP_API_TOKEN: 'the-glitchtip-token',
}

const window = ['--from', '2026-12-11', '--to', '2026-12-28']

function settingsOf(argv: readonly string[], environment: Record<string, string | undefined>) {
  return perfPullSettingsOf(argv, environment, now)
}

function settled(argv: readonly string[] = window): PerfPullSettings {
  const parsed = settingsOf(argv, env)
  if (!parsed.ok) throw new Error(parsed.usage)
  return parsed.settings
}

describe("the pull's settings", () => {
  test('take the window and the folder from the arguments, and every credential from the environment', () => {
    expect(settled()).toEqual({
      from: new Date('2026-12-11T00:00:00.000Z'),
      to: new Date('2026-12-28T00:00:00.000Z'),
      out: join(
        homedir(),
        '.cache/stillstats/perf/2026-12-11T00-00-00.000Z--2026-12-28T00-00-00.000Z',
      ),
      target: 'https://stillstats.com',
      cookie: 'better-auth.session_token=the-session-value',
      openPanel: {
        apiUrl: 'https://openpanel.example.com/api',
        clientId: 'the-client-id',
        clientSecret: 'the-client-secret',
        projectId: 'the-project',
      },
      glitchTip: {
        apiUrl: 'https://glitchtip.example.com/api/0/organizations/example',
        token: 'the-glitchtip-token',
      },
    })
  })

  test('a leading -- from pnpm is passed over, and a relative --out resolves against the folder pnpm ran from', () => {
    const parsed = settingsOf(['--', ...window, '--out', 'pulls/late-december'], {
      ...env,
      INIT_CWD: '/Users/someone/stillstats',
    })

    expect(parsed.ok && parsed.settings.out).toBe('/Users/someone/stillstats/pulls/late-december')
  })

  test('take a bound to the millisecond in UTC, and a local API by http', () => {
    const parsed = settingsOf(
      [
        '--from',
        '2026-12-11T03:12:00Z',
        '--to',
        '2026-12-28T13:58:59.999Z',
        '--target',
        'http://localhost:3000',
      ],
      env,
    )

    expect(parsed.ok && [parsed.settings.from, parsed.settings.to, parsed.settings.target]).toEqual(
      [
        new Date('2026-12-11T03:12:00.000Z'),
        new Date('2026-12-28T13:58:59.999Z'),
        'http://localhost:3000',
      ],
    )
  })

  test.for([
    ['a missing --from', ['--to', '2026-12-28'], /--from/],
    ['a date with no time zone', ['--from', '2026-12-11T03:12:00', '--to', '2026-12-28'], /--from/],
    [
      'a bound finer than a millisecond, which the admin route refuses',
      ['--from', '2026-12-11T00:00:00.0001Z', '--to', '2026-12-28'],
      /--from/,
    ],
    ['a day that does not exist', ['--from', '2026-02-30', '--to', '2026-12-28'], /--from/],
    ['an empty window', ['--from', '2026-12-28', '--to', '2026-12-28'], /--to.*after --from/],
    [
      'a window that ends less than a minute ago, whose rows may still be arriving',
      ['--from', '2026-12-11', '--to', '2026-12-28T13:59:30Z'],
      /--to.*a minute ago/,
    ],
    [
      'a target over http to another machine, where the cookie would cross a network in clear',
      [...window, '--target', 'http://stillstats.com'],
      /--target/,
    ],
    ['an unknown option', [...window, '--channel', 'x'], /Unknown option --channel/],
    ['a --target that is not a URL', [...window, '--target', 'stillstats'], /--target.*a URL/],
    [
      'an empty --out, which would name the folder pnpm ran from',
      [...window, '--out', ''],
      /--out/,
    ],
  ] as const)('refuse %s', ([, argv, reason]) => {
    const parsed = settingsOf(argv, env)

    expect(parsed.ok).toBe(false)
    expect(!parsed.ok && parsed.usage).toMatch(reason)
  })

  test.for([
    'STILLSTATS_SESSION_COOKIE',
    'OPENPANEL_API_URL',
    'OPENPANEL_READ_CLIENT_ID',
    'OPENPANEL_READ_CLIENT_SECRET',
    'OPENPANEL_PROJECT_ID',
    'GLITCHTIP_API_URL',
    'GLITCHTIP_API_TOKEN',
  ])('refuse a missing %s, by its name and never a value', (name) => {
    const parsed = settingsOf(window, { ...env, [name]: '' })

    expect(!parsed.ok && parsed.usage).toMatch(name)
    for (const value of Object.values(env)) {
      if (value.length >= 8) expect(!parsed.ok && parsed.usage).not.toContain(value)
    }
  })

  test.for([
    ['OPENPANEL_API_URL', 'openpanel.example.com/api'],
    ['OPENPANEL_API_URL', 'http://openpanel.example.com/api'],
    ['GLITCHTIP_API_URL', 'http://glitchtip.example.com/api/0/organizations/example'],
  ] as const)(
    'refuse %s as %s, since it carries a credential, before any request',
    ([name, value]) => {
      const parsed = settingsOf(window, { ...env, [name]: value })

      expect(!parsed.ok && parsed.usage).toMatch(`${name} must be an https URL`)
    },
  )

  test('refuse a credential with a line break, which a header cannot carry', () => {
    const parsed = settingsOf(window, { ...env, GLITCHTIP_API_TOKEN: 'one\ntwo' })

    expect(!parsed.ok && parsed.usage).toMatch(/GLITCHTIP_API_TOKEN must be one line/)
  })
})

describe('the day windows the admin route is read in', () => {
  test('split the window at each UTC midnight, back to back, so each row is read once', () => {
    expect(
      utcDayWindowsOf(new Date('2026-12-10T18:00:00.000Z'), new Date('2026-12-12T06:30:00.000Z')),
    ).toEqual([
      { from: new Date('2026-12-10T18:00:00.000Z'), to: new Date('2026-12-11T00:00:00.000Z') },
      { from: new Date('2026-12-11T00:00:00.000Z'), to: new Date('2026-12-12T00:00:00.000Z') },
      { from: new Date('2026-12-12T00:00:00.000Z'), to: new Date('2026-12-12T06:30:00.000Z') },
    ])
  })

  test('a window inside one day is one window', () => {
    const from = new Date('2026-12-10T01:00:00.000Z')
    const to = new Date('2026-12-10T02:00:00.000Z')

    expect(utcDayWindowsOf(from, to)).toEqual([{ from, to }])
  })
})

/** One OpenPanel export event, with a sample id and time. */
function event(id: number): OpenPanelEvent {
  return {
    id: `event-${id}`,
    name: 'answer_shown',
    createdAt: new Date(Date.UTC(2026, 11, 12, 0, 0, id)).toISOString(),
    properties: { screen: '/app/', trigger: 'load' },
  }
}

/**
 * OpenPanel's export as it answered on 2026-12-11: `meta.totalCount` and one page of `data`, the
 * page a 1-based `page` of `limit` rows. `drops` names the rows a page at more than one row leaves
 * out, by the page that should hold them.
 */
function fakeOpenPanel(
  events: OpenPanelEvent[],
  {
    drops = {},
    totalCount,
    onRequest = () => {},
  }: {
    drops?: Record<number, readonly string[]>
    totalCount?: number
    /** Runs before each answer, with how many requests came so far, so a test can add an event. */
    onRequest?: (count: number) => void
  } = {},
) {
  const requests: URL[] = []
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push(url)
    onRequest(requests.length)
    const headers = new Headers(init?.headers)
    if (
      headers.get('openpanel-client-id') !== 'the-client-id' ||
      headers.get('openpanel-client-secret') !== 'the-client-secret'
    )
      return new Response(null, { status: 401 })
    // OpenPanel's host refused a request with no user agent on 2026-12-11.
    if (!headers.get('user-agent')) return new Response(null, { status: 403 })
    const limit = Number(url.searchParams.get('limit'))
    const page = Number(url.searchParams.get('page'))
    const rows = events.slice((page - 1) * limit, page * limit)
    const dropped = limit > 1 ? (drops[page] ?? []) : []
    const count = totalCount ?? events.length
    return Response.json({
      meta: { totalCount: count, pages: Math.ceil(count / limit) },
      data: rows.filter(({ id }) => !dropped.includes(id)),
    })
  }) as typeof globalThis.fetch
  return { fetch, requests }
}

const openPanel = {
  apiUrl: 'https://openpanel.example.com/api',
  clientId: 'the-client-id',
  clientSecret: 'the-client-secret',
  projectId: 'the-project',
}

describe("the OpenPanel export's paging", () => {
  const events = Array.from({ length: 25 }, (_, i) => event(i))

  test('a whole export reads in pages of many rows, with no one-row page', async () => {
    const { fetch, requests } = fakeOpenPanel(events)

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    expect(pulled.events.map(({ id }) => id)).toEqual(events.map(({ id }) => id))
    expect(pulled).toMatchObject({ totalCount: 25, paging: 'wide' })
    expect(requests.map((url) => url.searchParams.get('limit'))).toEqual(['10', '10', '10'])
  })

  test('rows the first page drops are read again one row a page, and only the first page is', async () => {
    const { fetch, requests } = fakeOpenPanel(events, { drops: { 1: ['event-0', 'event-3'] } })

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    expect(pulled.events.map(({ id }) => id).sort()).toEqual(events.map(({ id }) => id).sort())
    expect(pulled.paging).toBe('first page one row a page')
    const oneRowPages = requests
      .filter((url) => url.searchParams.get('limit') === '1')
      .map((url) => Number(url.searchParams.get('page')))
    expect(oneRowPages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  test('rows a later page drops send the whole export one row a page', async () => {
    const { fetch, requests } = fakeOpenPanel(events, { drops: { 2: ['event-14'] } })

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    expect(pulled.events).toHaveLength(25)
    expect(pulled.paging).toBe('one row a page')
    expect(requests.filter((url) => url.searchParams.get('limit') === '1')).toHaveLength(10 + 25)
  })

  test('an export still short after every paging says how many rows it lacks, so a short window is never taken as whole', async () => {
    const { fetch } = fakeOpenPanel(events, { totalCount: 27 })

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    expect(pulled).toMatchObject({ totalCount: 27, paging: 'one row a page', missing: 2 })
  })

  test('sends the event, the project and its properties, with the read client in headers only', async () => {
    const { fetch, requests } = fakeOpenPanel(events.slice(0, 3))

    await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    const [first] = requests
    expect(first?.origin + (first?.pathname ?? '')).toBe(
      'https://openpanel.example.com/api/export/events',
    )
    expect(Object.fromEntries(first?.searchParams ?? [])).toEqual({
      projectId: 'the-project',
      event: 'answer_shown',
      includes: 'properties',
      limit: '10',
      page: '1',
    })
  })

  test('a refusal stops the pull with its status, naming the credential and never its value', async () => {
    const { fetch } = fakeOpenPanel(events)

    const pulled = pullOpenPanelEvents(
      { ...openPanel, clientSecret: 'a-wrong-secret' },
      'answer_shown',
      { fetch, pageSize: 10 },
    )

    await expect(pulled).rejects.toThrow(/OpenPanel answered 401.*OPENPANEL_READ_CLIENT_SECRET/)
    await expect(pulled).rejects.not.toThrow(/a-wrong-secret/)
  })

  test('an event sent during the pull raises the count, so a dropped row it moves past the first page is still read', async () => {
    // Newest first, as the export answers: a new event goes in front and moves every row a place on.
    const live = [...events].reverse()
    const { fetch } = fakeOpenPanel(live, {
      drops: { 1: ['event-15'] },
      onRequest: (count) => {
        if (count === 4) live.unshift({ ...event(99), id: 'event-new' })
      },
    })

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    expect(pulled.events.map(({ id }) => id)).toContain('event-15')
    expect(pulled).toMatchObject({ totalCount: 26, missing: 0 })
  })

  test.for([
    ['the first page read one row a page, and the whole export', 25, { 1: ['event-20'] }, [8, 22]],
    ['the wide pages, and the whole export', 20, {}, [2, 20]],
  ] as const)(
    'events sent during %s leave nothing missing, and every older row is read',
    async ([, held, drops, arrivals]) => {
      const live = events.slice(0, held).reverse()
      const older = live.map(({ id }) => id)
      const { fetch } = fakeOpenPanel(live, {
        drops,
        onRequest: (count) => {
          if ((arrivals as readonly number[]).includes(count))
            live.unshift({ ...event(99), id: `event-new-${count}` })
        },
      })

      const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

      expect(pulled.events.map(({ id }) => id)).toEqual(expect.arrayContaining(older))
      expect(pulled).toMatchObject({ totalCount: live.length, missing: 0 })
    },
  )

  test('events sent on every request end the pull all the same, with what it lacks reported', async () => {
    const live = [...events].reverse()
    const { fetch, requests } = fakeOpenPanel(live, {
      drops: { 1: ['event-20'] },
      onRequest: (count) => live.unshift({ ...event(99), id: `event-new-${count}` }),
    })

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })

    expect(pulled.missing).toBeGreaterThan(0)
    expect(pulled.missing).toBe(pulled.totalCount - pulled.events.length)
    expect(requests.length).toBeLessThan(500)
  })

  test('a 503 is tried again, and the page it held is kept', async () => {
    const { fetch: answer } = fakeOpenPanel(events.slice(0, 5))
    let failures = 1
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      if (failures-- > 0) return new Response(null, { status: 503 })
      return answer(input, init)
    }) as typeof globalThis.fetch

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', {
      fetch,
      pageSize: 10,
      pause: async () => {},
    })

    expect(pulled.events).toHaveLength(5)
  })

  test('a 503 on every try stops the pull after four, with its status', async () => {
    const tries: number[] = []
    const fetch = (async () => {
      tries.push(tries.length)
      return new Response(null, { status: 503 })
    }) as typeof globalThis.fetch

    const pulled = pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pause: async () => {} })

    await expect(pulled).rejects.toThrow(/OpenPanel answered 503/)
    expect(tries).toHaveLength(4)
  })

  test('a network failure is tried again, and on every try stops the pull after four', async () => {
    const { fetch: answer } = fakeOpenPanel(events.slice(0, 2))
    let failures = 1
    const flaky = (async (input: string | URL | Request, init?: RequestInit) => {
      if (failures-- > 0) throw new TypeError('fetch failed')
      return answer(input, init)
    }) as typeof globalThis.fetch
    const tries: number[] = []
    const down = (async () => {
      tries.push(tries.length)
      throw new TypeError('fetch failed')
    }) as typeof globalThis.fetch

    const recovered = await pullOpenPanelEvents(openPanel, 'answer_shown', {
      fetch: flaky,
      pause: async () => {},
    })
    const failed = pullOpenPanelEvents(openPanel, 'answer_shown', {
      fetch: down,
      pause: async () => {},
    })

    expect(recovered.events).toHaveLength(2)
    await expect(failed).rejects.toThrow(/OpenPanel answered 0.*The request failed: TypeError/)
    expect(tries).toHaveLength(4)
  })

  test('a redirect is a refusal, never followed, so the read client goes to no other host', async () => {
    const requests: RequestInit[] = []
    const fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      requests.push(init ?? {})
      return new Response(null, {
        status: 302,
        headers: { location: 'https://sign-in.example.com/' },
      })
    }) as typeof globalThis.fetch

    const pulled = pullOpenPanelEvents(openPanel, 'answer_shown', { fetch })

    await expect(pulled).rejects.toThrow(/OpenPanel answered 302/)
    expect(requests.map(({ redirect }) => redirect)).toEqual(['manual'])
  })
})

describe("GlitchTip's transaction groups", () => {
  test('are read page by page while its Link header names a next page with results', async () => {
    const requests: URL[] = []
    const pages = [
      [{ transaction: 'GET /api/channels/:channelId/videos', p50: 30, p95: 90 }],
      [{ transaction: 'GET /api/channels/:channelId/summary', p50: 20, p95: 70 }],
    ]
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      requests.push(url)
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer the-glitchtip-token')
      const cursor = url.searchParams.get('cursor')
      const index = cursor === null ? 0 : 1
      const next = `<${url.origin}${url.pathname}?cursor=page-2>; rel="next"; results="${index === 0}"; cursor="page-2"`
      return Response.json(pages[index], { headers: { link: next } })
    }) as typeof globalThis.fetch

    const groups = await pullTransactionGroups(
      {
        apiUrl: 'https://glitchtip.example.com/api/0/organizations/example',
        token: 'the-glitchtip-token',
      },
      { fetch },
    )

    expect(groups).toEqual(pages.flat())
    expect(requests.map((url) => url.pathname)).toEqual([
      '/api/0/organizations/example/transaction-groups/',
      '/api/0/organizations/example/transaction-groups/',
    ])
  })

  test('a next page on another origin stops the pull before the token is sent there', async () => {
    const requests: URL[] = []
    const fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input))
      requests.push(url)
      // The page elsewhere ends the paging, so a pull that follows it stops rather than loops.
      if (url.hostname !== 'glitchtip.example.com') return Response.json([])
      return Response.json([], {
        headers: { link: '<https://elsewhere.example.com/next>; rel="next"; results="true"' },
      })
    }) as typeof globalThis.fetch

    const pulled = pullTransactionGroups(
      {
        apiUrl: 'https://glitchtip.example.com/api/0/organizations/example',
        token: 'the-glitchtip-token',
      },
      { fetch },
    )

    await expect(pulled).rejects.toThrow(/another origin than GLITCHTIP_API_URL/)
    expect(requests.map((url) => url.hostname)).toEqual(['glitchtip.example.com'])
  })

  test("a relative next page is read on GlitchTip's own origin", async () => {
    const requests: URL[] = []
    const fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input))
      requests.push(url)
      const first = url.searchParams.get('cursor') === null
      return Response.json([{ transaction: first ? 'one' : 'two' }], {
        headers: { link: `<?cursor=2>; rel="next"; results="${first}"` },
      })
    }) as typeof globalThis.fetch

    const groups = await pullTransactionGroups(
      {
        apiUrl: 'https://glitchtip.example.com/api/0/organizations/example',
        token: 'the-glitchtip-token',
      },
      { fetch },
    )

    expect(groups).toEqual([{ transaction: 'one' }, { transaction: 'two' }])
    expect(requests[1]?.href).toBe(
      'https://glitchtip.example.com/api/0/organizations/example/transaction-groups/?cursor=2',
    )
  })
})

// Emails no other test file signs in with: test files run in parallel against one database.
const nick = { sub: '393001', email: 'perf-pull-nick@example.com', name: 'Nick' }

async function seedTiming(web: WebDatabase, finishedAt: Date, route: string) {
  const row: Omit<AdminRequestTiming, 'finishedAt'> & { finishedAt: Date } = {
    finishedAt,
    method: 'GET',
    route,
    status: 200,
    totalMs: 12.5,
    reads: [{ name: 'uploads', cache: 'hit', googleMs: 0, databaseMs: 2 }],
  }
  await web.asAnonymous((scope) => scope.sql.insert(requestTimings).values(row))
}

describe("the request timings from the API's admin route", () => {
  databaseTest(
    'are read day by day across the window, each row once, and none outside it',
    async ({ web, clock }) => {
      clock.set(new Date('2026-12-01T00:00:00.000Z'))
      const adminUserIds = new Set<string>()
      const api = await startApi(web, { adminUserIds, clock: clock.now })
      const admin = await signIn(api, nick)
      adminUserIds.add(await userIdOf(web, nick.email))
      await seedTiming(web, new Date('2026-12-10T17:59:59.999Z'), '/api/before')
      await seedTiming(web, new Date('2026-12-10T18:00:00.000Z'), '/api/first')
      await seedTiming(web, new Date('2026-12-11T00:00:00.000Z'), '/api/midnight')
      await seedTiming(web, new Date('2026-12-12T06:29:59.999Z'), '/api/last')
      await seedTiming(web, new Date('2026-12-12T06:30:00.000Z'), '/api/after')
      clock.set(new Date('2026-12-13T00:00:00.000Z'))

      const timings = await pullRequestTimings(
        { target: api.origin, cookie: admin.cookieHeader },
        { from: new Date('2026-12-10T18:00:00.000Z'), to: new Date('2026-12-12T06:30:00.000Z') },
      )

      expect(timings.map(({ route, finishedAt }) => [route, finishedAt])).toEqual([
        ['/api/first', '2026-12-10T18:00:00.000Z'],
        ['/api/midnight', '2026-12-11T00:00:00.000Z'],
        ['/api/last', '2026-12-12T06:29:59.999Z'],
      ])
    },
  )

  databaseTest(
    'a cookie the route does not take as an admin stops the pull, naming the cookie and never its value',
    async ({ web }) => {
      const api = await startApi(web, { adminUserIds: new Set() })

      const pulled = pullRequestTimings(
        { target: api.origin, cookie: 'better-auth.session_token=signed-out' },
        { from: new Date('2026-12-10T00:00:00.000Z'), to: new Date('2026-12-11T00:00:00.000Z') },
      )

      await expect(pulled).rejects.toThrow(/404.*STILLSTATS_SESSION_COOKIE.*admin/)
      await expect(pulled).rejects.not.toThrow(/signed-out/)
    },
  )
})

describe('the whole pull', () => {
  /** One fetch for the three sources, by host: GlitchTip, the admin route and OpenPanel. */
  function fakeSources() {
    const inside = { ...event(1), createdAt: '2026-12-11T00:00:00.000Z', id: 'inside' }
    const before = { ...event(2), createdAt: '2026-12-10T23:59:59.999Z', id: 'before' }
    const atEnd = { ...event(3), createdAt: '2026-12-12T00:00:00.000Z', id: 'at-end' }
    const openPanelFetch = fakeOpenPanel([inside, before, atEnd]).fetch
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname === 'glitchtip.example.com') return Response.json([{ transaction: 'one' }])
      if (url.hostname === 'stillstats.com') {
        return Response.json({
          timings: [{ finishedAt: url.searchParams.get('from'), route: '/api/one' }],
        })
      }
      return openPanelFetch(input, init)
    }) as typeof globalThis.fetch
    return fetch
  }

  test('keeps each OpenPanel event inside [from, to) by its createdAt, and the manifest says what each source held', async () => {
    const settings = {
      ...settled(['--from', '2026-12-11', '--to', '2026-12-12']),
    }

    const { pull, missing } = await perfPull(settings, {
      fetch: fakeSources(),
      now: () => now,
    })

    expect(pull.openPanel.answer_shown.map(({ id }) => id)).toEqual(['inside'])
    expect(pull.requestTimings).toHaveLength(1)
    expect(missing).toBe(0)
    expect(pull.manifest).toEqual({
      from: '2026-12-11T00:00:00.000Z',
      to: '2026-12-12T00:00:00.000Z',
      pulledAt: now.toISOString(),
      target: 'https://stillstats.com',
      openPanel: Object.fromEntries(
        ['answer_shown', 'web_vital', 'extension_surface_shown'].map((name) => [
          name,
          { exportCount: 3, pulled: 3, inWindow: 1, paging: 'wide', missing: 0 },
        ]),
      ),
      glitchTip: { groups: 1, covers: 'all the time GlitchTip keeps, not the window' },
      requestTimings: { rows: 1 },
    })
  })

  test('sums what OpenPanel still lacks across its events, so the CLI can fail a short window', async () => {
    const inside = { ...event(1), createdAt: '2026-12-11T00:00:00.000Z' }
    const short = fakeOpenPanel([inside], { totalCount: 2 }).fetch
    const sources = fakeSources()
    const fetch = (async (input: string | URL | Request, init?: RequestInit) =>
      new URL(String(input)).hostname === 'openpanel.example.com'
        ? short(input, init)
        : sources(input, init)) as typeof globalThis.fetch

    const { missing } = await perfPull(settled(['--from', '2026-12-11', '--to', '2026-12-12']), {
      fetch,
    })

    expect(missing).toBe(3)
  })
})

function samplePull(): PerfPull {
  const settings = settled()
  return {
    openPanel: { answer_shown: [], web_vital: [], extension_surface_shown: [] },
    glitchTip: [],
    requestTimings: [],
    manifest: {
      from: settings.from.toISOString(),
      to: settings.to.toISOString(),
      pulledAt: now.toISOString(),
      target: settings.target,
      openPanel: Object.fromEntries(
        ['answer_shown', 'web_vital', 'extension_surface_shown'].map((name) => [
          name,
          { exportCount: 0, pulled: 0, inWindow: 0, paging: 'wide', missing: 0 },
        ]),
      ) as PerfPull['manifest']['openPanel'],
      glitchTip: { groups: 0, covers: 'all the time GlitchTip keeps, not the window' },
      requestTimings: { rows: 0 },
    },
  }
}

describe("the pull's folder", () => {
  test('holds one file per source and a manifest, and is never written over', async () => {
    const out = join(await mkdtemp(join(tmpdir(), 'perf-pull-')), 'window')
    const pull = samplePull()

    await writePerfPull(out, pull)

    expect(JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'))).toEqual(pull.manifest)
    for (const file of ['openpanel.json', 'glitchtip.json', 'request-timings.json'])
      expect(existsSync(join(out, file))).toBe(true)
    await expect(writePerfPull(out, pull)).rejects.toThrow(/already holds a pull/)
  })

  test('a folder holding one source file of an earlier pull is refused before any file is written', async () => {
    const out = await mkdtemp(join(tmpdir(), 'perf-pull-'))
    await writeFile(join(out, 'request-timings.json'), '[]\n')

    expect(outRefusalOf(out)).toMatch(/already holds a pull/)
    await expect(writePerfPull(out, samplePull())).rejects.toThrow(/already holds a pull/)
    expect(await readdir(out)).toEqual(['request-timings.json'])
  })

  test('a file that appears after the check is still not written over, and the manifest is left out', async () => {
    const out = join(await mkdtemp(join(tmpdir(), 'perf-pull-')), 'window')
    const pull = samplePull()
    // Another pull writes request-timings.json while this one is writing glitchtip.json.
    const raced = Object.assign([...pull.glitchTip], {
      toJSON() {
        writeFileSync(join(out, 'request-timings.json'), 'the other pull\n')
        return [...pull.glitchTip]
      },
    })

    await expect(writePerfPull(out, { ...pull, glitchTip: raced })).rejects.toThrow(
      /request-timings\.json exists; name a new --out/,
    )
    expect(await readFile(join(out, 'request-timings.json'), 'utf8')).toBe('the other pull\n')
    expect(existsSync(join(out, 'manifest.json'))).toBe(false)
  })

  test('a file in the place of the folder is refused', async () => {
    const file = join(await mkdtemp(join(tmpdir(), 'perf-pull-')), 'not-a-folder')
    await writeFile(file, '')

    expect(outRefusalOf(file)).toMatch(/is a file/)
  })
})
