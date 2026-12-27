// Limits: fake Google cannot show Google's consent screen or actual scopes. Nick checks both
// by signing in on the deployed app.
import { sessions } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { expect } from 'vitest'
import { Browser } from '../../../../apps/api/test/browser.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { readLanding } from '../../../../apps/web/src/landing.ts'

test('a session write failure after Google returns lands on the app with a sign-in error', async ({
  web,
}) => {
  const failure = new Error('session write unavailable')
  let attempted = false
  const api = await startApi({
    ...web,
    asAnonymous: (work) =>
      web.asAnonymous((scope) =>
        work({
          ...scope,
          sql: new Proxy(scope.sql, {
            get(target, key) {
              if (key !== 'insert') return Reflect.get(target, key, target)
              return (table: Parameters<typeof target.insert>[0]) => {
                if (table === sessions) {
                  attempted = true
                  throw failure
                }
                return target.insert(table)
              }
            },
          }),
        }),
      ),
  })
  api.google.signInAs({ sub: '987675', email: 'session-write@example.com', name: 'Test' })
  const browser = new Browser(api.origin)
  const start = await browser.fetch('/api/auth/sign-in/google', { method: 'POST' })
  expect(start.status).toBe(200)
  const { url } = (await start.json()) as { url: string }
  const landing = await browser.navigate(url)
  expect(attempted).toBe(true)
  expect
    .soft([
      landing.response.status,
      landing.url.pathname,
      Boolean(readLanding(landing.url.search).message),
    ])
    .toEqual([200, '/app', true])
  expect((await browser.fetch('/api/me')).status).toBe(401)
  expect(api.reporter.reports).toMatchObject([
    { context: { route: '/api/auth/callback/google' }, error: failure },
  ])
})
