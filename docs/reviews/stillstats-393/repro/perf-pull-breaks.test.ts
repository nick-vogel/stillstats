import assert from 'node:assert/strict'
import http from 'node:http'
import { describe, test } from 'node:test'
import { requestTimingsRangeOf } from '../../../../apps/api/src/admin-request-timings.ts'
import {
  type OpenPanelEvent,
  perfPullSettingsOf,
  pullOpenPanelEvents,
  pullRequestTimings,
  pullTransactionGroups,
  utcDayWindowsOf,
} from '../../../../apps/api/src/perf-pull.ts'

const now = new Date('2026-12-28T14:00:00.000Z')

const env = {
  STILLSTATS_SESSION_COOKIE: 'better-auth.session_token=sample-session-token',
  OPENPANEL_API_URL: 'https://openpanel.example.com/api',
  OPENPANEL_READ_CLIENT_ID: 'sample-client-id',
  OPENPANEL_READ_CLIENT_SECRET: 'sample-client-secret',
  OPENPANEL_PROJECT_ID: 'sample-project',
  GLITCHTIP_API_URL: 'https://glitchtip.example.com/api/0/organizations/example',
  GLITCHTIP_API_TOKEN: 'sample-glitchtip-token',
}

const openPanel = {
  apiUrl: env.OPENPANEL_API_URL,
  clientId: env.OPENPANEL_READ_CLIENT_ID,
  clientSecret: env.OPENPANEL_READ_CLIENT_SECRET,
  projectId: env.OPENPANEL_PROJECT_ID,
}

function makeEvent(id: number, createdAt?: string): OpenPanelEvent {
  return {
    id: `event-${id}`,
    name: 'answer_shown',
    createdAt: createdAt ?? new Date(Date.UTC(2026, 11, 12, 0, 0, id)).toISOString(),
    properties: { screen: '/app/', trigger: 'load' },
  }
}

describe('Finding 1: live OpenPanel events arriving during fallback paging', () => {
  test('a live event arriving during first-page fallback and during one-row-a-page does not fail a whole window', async () => {
    const live = Array.from({ length: 25 }, (_, i) => makeEvent(i)).reverse()
    const initialIds = live.map((e) => e.id)
    let reqCount = 0
    let nextNewId = 1000
    const fetch = (async (input: string | URL | Request) => {
      reqCount++
      if (reqCount === 8 || reqCount === 22) {
        live.unshift(makeEvent(nextNewId++, '2026-12-28T13:59:59.000Z'))
      }
      const url = new URL(String(input))
      const limit = Number(url.searchParams.get('limit'))
      const page = Number(url.searchParams.get('page'))
      const rows = live.slice((page - 1) * limit, page * limit)
      const dropped = limit > 1 && page === 1 ? ['event-20'] : []
      return Response.json({
        meta: { totalCount: live.length, pages: Math.ceil(live.length / limit) },
        data: rows.filter(({ id }) => !dropped.includes(id)),
      })
    }) as typeof globalThis.fetch

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })
    const pulledIds = new Set(pulled.events.map((e) => e.id))

    assert.equal(pulled.missing, 0)
    for (const id of initialIds) assert.ok(pulledIds.has(id), `expected initial event ${id}`)
  })

  test('live events shifting the oldest row past the initial page count still recover that row', async () => {
    const live = Array.from({ length: 20 }, (_, i) => makeEvent(i)).reverse()
    let reqCount = 0
    let nextNewId = 2000
    const fetch = (async (input: string | URL | Request) => {
      reqCount++
      if (reqCount === 2 || reqCount === 20) {
        live.unshift(makeEvent(nextNewId++, '2026-12-28T13:59:59.000Z'))
      }
      const url = new URL(String(input))
      const limit = Number(url.searchParams.get('limit'))
      const page = Number(url.searchParams.get('page'))
      const rows = live.slice((page - 1) * limit, page * limit)
      return Response.json({
        meta: { totalCount: live.length, pages: Math.ceil(live.length / limit) },
        data: rows,
      })
    }) as typeof globalThis.fetch

    const pulled = await pullOpenPanelEvents(openPanel, 'answer_shown', { fetch, pageSize: 10 })
    const pulledIds = new Set(pulled.events.map((e) => e.id))

    assert.equal(pulled.missing, 0)
    assert.ok(pulledIds.has('event-0'), 'oldest historical event-0 must not be dropped')
  })
})

describe('Finding 2: getJson mid-body reset and 200 non-JSON response', () => {
  test('retries a real TCP mid-body reset and recovers on the next attempt', async () => {
    let hits = 0
    const server = http.createServer((req, res) => {
      hits++
      if (hits === 1) {
        res.writeHead(200, { 'content-type': 'application/json', 'transfer-encoding': 'chunked' })
        res.write('{"timings":[{"route":"/api/x"')
        setTimeout(() => req.socket.destroy(), 10)
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify({
          timings: [
            {
              finishedAt: '2026-12-11T00:00:00.000Z',
              method: 'GET',
              route: '/api/ok',
              status: 200,
              totalMs: 1,
              reads: [],
            },
          ],
        }),
      )
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }
    try {
      const timings = await pullRequestTimings(
        { target: `http://127.0.0.1:${port}`, cookie: 'session=ok' },
        { from: new Date('2026-12-11T00:00:00.000Z'), to: new Date('2026-12-12T00:00:00.000Z') },
        { pause: async () => {} },
      )
      assert.equal(hits, 2)
      assert.equal(timings.length, 1)
    } finally {
      server.close()
    }
  })

  test('a 200 HTML response fails with the source refusal and quotes no body text', async () => {
    const fetch = (async () =>
      new Response('<!DOCTYPE html><html><title>Sign in</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })) as typeof globalThis.fetch

    await assert.rejects(
      pullTransactionGroups(
        { apiUrl: env.GLITCHTIP_API_URL, token: env.GLITCHTIP_API_TOKEN },
        { fetch, pause: async () => {} },
      ),
      (error: Error) => {
        assert.match(error.message, /GlitchTip answered 200.*GLITCHTIP_API_URL/)
        assert.doesNotMatch(error.message, /<!DOCTYPE/)
        return true
      },
    )
  })
})

describe('Finding 3: inPool sibling workers after a page fails', () => {
  test('stops starting new page requests once one page rejects', async () => {
    let requestsSent = 0
    const fetch = (async (input: string | URL | Request) => {
      requestsSent++
      const url = new URL(String(input))
      const page = Number(url.searchParams.get('page'))
      if (page === 1) {
        return Response.json({
          meta: { totalCount: 5000, pages: 50 },
          data: Array.from({ length: 100 }, (_, i) => makeEvent(i)),
        })
      }
      if (page === 2) return new Response(null, { status: 401 })
      await new Promise((resolve) => setTimeout(resolve, 2))
      return Response.json({ meta: { totalCount: 5000, pages: 50 }, data: [] })
    }) as typeof globalThis.fetch

    await assert.rejects(
      pullOpenPanelEvents(openPanel, 'answer_shown', {
        fetch,
        pageSize: 100,
        pause: async () => {},
      }),
      /OpenPanel answered 401/,
    )
    const atReject = requestsSent
    await new Promise((resolve) => setTimeout(resolve, 80))

    assert.equal(
      requestsSent,
      atReject,
      `expected no further requests after rejection, saw ${requestsSent - atReject} extra`,
    )
  })
})

describe('Finding 4: header-invalid and whitespace-only credentials pass settings validation', () => {
  test('refuses a DevTools-truncated cookie with ellipsis, a DEL control char, and a whitespace-only token before any request', () => {
    for (const [name, value] of [
      ['STILLSTATS_SESSION_COOKIE', 'better-auth.session_token=sample\u2026'],
      ['GLITCHTIP_API_TOKEN', 'sample\x7ftoken'],
      ['GLITCHTIP_API_TOKEN', '   '],
    ] as const) {
      const parsed = perfPullSettingsOf(
        ['--from', '2026-12-11', '--to', '2026-12-28'],
        { ...env, [name]: value },
        now,
      )
      assert.equal(parsed.ok, false, `expected ${name} with ${JSON.stringify(value)} to be refused`)
      if (!parsed.ok) assert.match(parsed.usage, new RegExp(name))
    }
  })
})

describe('Finding 5: year 0000 bound and Date.UTC year 0..99 rollover in utcDayWindowsOf', () => {
  test('refuses year 0000 bounds that the admin route rejects with 400', () => {
    const parsed = perfPullSettingsOf(['--from', '0000-01-01', '--to', '0000-01-02'], env, now)
    assert.equal(
      requestTimingsRangeOf('0000-01-01T00:00:00.000Z', '0000-01-02T00:00:00.000Z'),
      undefined,
    )
    assert.equal(parsed.ok, false, 'year 0000 should be refused up front as the admin route does')
  })

  test('splits a multi-day window in year 0050 into one window per UTC day', () => {
    const windows = utcDayWindowsOf(
      new Date('0050-01-01T00:00:00.000Z'),
      new Date('0050-01-05T00:00:00.000Z'),
    )
    assert.equal(windows.length, 4)
  })
})
