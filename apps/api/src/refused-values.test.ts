// Limits: the fake Google server stands in for Google's discovery document and sign-in, and cannot
// show Google's consent screen or real scopes. Nick signing in on the deployed product covers those.

import { type DrizzleTransaction, sessions, type WebDatabase } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { createLogger } from '@creator-analytics/reporter'
import { APIError } from 'better-auth/api'
import { type SQL, sql } from 'drizzle-orm'
import { afterEach, describe, expect, vi } from 'vitest'
import { Browser } from '../test/browser.ts'
import { startApi } from '../test/start-api.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Every line the console is given from here on, each as Node would print it. */
function consoleLines(): string[] {
  const printed: string[] = []
  for (const level of ['error', 'warn', 'log', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => {
      printed.push(args.map(String).join(' '))
    })
  }
  return printed
}

describe('a value Postgres refuses (stillstats#669)', () => {
  const secret = 'my "private" words: "a",\nand more'

  test.for<[string, SQL]>([
    ['invalid input syntax for type integer: ', sql`select ${secret}::text::integer`],
    ['invalid input syntax for type uuid: ', sql`select ${secret}::text::uuid`],
    ['invalid input syntax for type timestamp', sql`select ${secret}::text::timestamptz`],
    ['malformed array literal: ', sql`select ${secret}::text::text[]`],
    ['time zone ', sql`select now() at time zone ${secret}::text`],
    ['time zone ', sql`select now() at time zone ${'my "private" for "more"'}::text`],
    ['time zone ', sql`select now() at time zone ${'my "private" invalid: "more"'}::text`],
    ['time zone ', sql`select now() at time zone ${'a" not recognized "private'}::text`],
    [
      'invalid value for parameter "TimeZone": ',
      sql`select set_config('TimeZone', ${secret}, true)`,
    ],
  ])(
    'is not in the log line of "%s", which still says what went wrong',
    async ([kind, query], { web }) => {
      const failed = await web
        .asAnonymous((scope) => scope.sql.execute(query))
        .then(
          () => undefined,
          (error: Error) => error.cause as Error,
        )
      expect(failed?.message).toContain('private')
      const lines: string[] = []

      createLogger((_level, line) => lines.push(line)).error('A read failed', {}, failed)

      const { error } = JSON.parse(lines[0] ?? '{}') as { error: string }
      expect(error).toContain(kind)
      expect(error).toContain('[value]')
      expect(error).not.toMatch(/private|words|more/)
    },
  )
})

/** The transaction, which refuses to save a session and does all else. */
function refusingSessions(transaction: DrizzleTransaction, failure: Error): DrizzleTransaction {
  return new Proxy(transaction, {
    get(target, key) {
      if (key !== 'insert') return Reflect.get(target, key, target)
      return (table: Parameters<DrizzleTransaction['insert']>[0]) => {
        if (table === sessions) throw failure
        return target.insert(table)
      }
    },
  })
}

describe('an unexpected error in a Better Auth endpoint (stillstats#669)', () => {
  const email = 'signer-refused@example.com'

  /** The database, whose anonymous scopes, Better Auth's, fail in a query that holds an email. */
  const refusing = (web: WebDatabase): WebDatabase => ({
    ...web,
    asAnonymous: () =>
      web.asAnonymous((scope) => scope.sql.execute(sql`select ${email}::text, 1 / 0`)) as never,
  })

  test("a sign-in that cannot start answers 500, is reported, and writes nothing past the API's log", async ({
    web,
  }) => {
    const api = await startApi(refusing(web))
    const printed = consoleLines()

    const response = await fetch(`${api.origin}/api/auth/sign-in/google`, { method: 'POST' })

    expect(response.status).toBe(500)
    expect(printed).toEqual([])
    expect(api.reporter.reports).toMatchObject([
      { message: 'The API failed a request', context: { route: '/api/auth/sign-in/google' } },
    ])
    expect(api.logs.join('\n')).not.toContain(email)
  })

  test("a 500 of Better Auth's own is reported, since it logs none", async ({ web }) => {
    const api = await startApi({
      ...web,
      asAnonymous: async () => {
        throw new APIError('INTERNAL_SERVER_ERROR', { message: `Refused ${email}` })
      },
    })
    const printed = consoleLines()

    const response = await fetch(`${api.origin}/api/auth/sign-in/google`, { method: 'POST' })

    expect(response.status).toBe(500)
    expect(printed).toEqual([])
    expect(api.reporter.reports).toMatchObject([{ error: { message: 'Better Auth answered 500' } }])
  })

  test('a callback that cannot read its sign-in lands on the web app with the sign-in error', async ({
    web,
  }) => {
    const api = await startApi(refusing(web))
    const printed = consoleLines()

    const response = await fetch(`${api.origin}/api/auth/callback/google?code=c&state=s`, {
      redirect: 'manual',
    })

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toContain('/app?error=')
    expect(printed).toEqual([])
    expect(api.logs.join('\n')).toContain('Better Auth: Failed to parse state')
    expect(api.logs.join('\n')).not.toContain(email)
  })

  test.for<[string, Error, object]>([
    [
      'an unexpected error',
      new Error('The session was not saved'),
      { message: 'The session was not saved' },
    ],
    [
      "a 500 of Better Auth's own",
      new APIError('INTERNAL_SERVER_ERROR', { message: `Refused ${email}` }),
      { message: 'Better Auth answered 500' },
    ],
  ])(
    'a sign-in whose session cannot be saved lands on the web app with the sign-in error: %s',
    async ([, failure, reported], { web }) => {
      const api = await startApi({
        ...web,
        asAnonymous: (work) =>
          web.asAnonymous((scope) => work({ ...scope, sql: refusingSessions(scope.sql, failure) })),
      })
      api.google.signInAs({ sub: '987676', email: 'unsaved-session@example.com', name: 'Test' })
      const browser = new Browser(api.origin)
      const started = await browser.fetch('/api/auth/sign-in/google', { method: 'POST' })
      const { url } = (await started.json()) as { url: string }
      const printed = consoleLines()

      const landed = await browser.navigate(url)

      expect(landed.response.status).toBe(200)
      expect(`${landed.url.pathname}${landed.url.search}`).toBe('/app?error=internal_server_error')
      expect((await browser.fetch('/api/me')).status).toBe(401)
      expect(printed).toEqual([])
      expect(api.reporter.reports).toMatchObject([
        { context: { method: 'GET', route: '/api/auth/callback/google' }, error: reported },
      ])
    },
  )
})
