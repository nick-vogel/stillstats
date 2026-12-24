// Limits: these tests sign in through the fake Google server, whose ID token carries the subject,
// the email and email_verified as Google's OpenID Connect page documents them. They cannot show
// that Google gives a reassigned Workspace address to a new subject with email_verified true, or
// that a real account's changed address reaches the ID token at the next sign-in. The human step is
// Nick signing in on the deployed product with his own Google account, which must land signed in as
// before.
import { accounts, users } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import type { GoogleUser } from '@creator-analytics/fake-google'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { Browser } from '../test/browser.ts'
import { channelsOf, seedChannel, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'

// Emails no other test file signs in with: test files run in parallel against one database.
const firstHolder: GoogleUser = {
  sub: '901001',
  email: 'linking-holder@example.com',
  name: 'First Holder',
}
// The same address, given later to a different Google account.
const newHolder: GoogleUser = { sub: '901002', email: firstHolder.email, name: 'New Holder' }
const otherUser: GoogleUser = {
  sub: '901003',
  email: 'linking-other@example.com',
  name: 'Other User',
}

/** Signs in from the homepage as the Google user, following every redirect as a browser does. */
async function signInAs(api: StartedApi, user: GoogleUser) {
  api.google.signInAs(user)
  const browser = new Browser(api.origin)
  const started = await browser.fetch('/api/auth/sign-in/google', { method: 'POST' })
  const { url } = (await started.json()) as { url: string }
  const { url: landedOn } = await browser.navigate(url)
  return { browser, landedOn }
}

async function me(browser: Browser) {
  const response = await browser.fetch('/api/me')
  return { status: response.status, body: response.ok ? await response.json() : null }
}

async function subjectsOf(api: StartedApi, userId: string): Promise<string[]> {
  const rows = await api.database.asAnonymous((scope) =>
    scope.sql
      .select({ subject: accounts.accountId })
      .from(accounts)
      .where(eq(accounts.userId, userId)),
  )
  return rows.map(({ subject }) => subject).sort()
}

describe('seam 1: a Google account finds its Stillstats user by its subject alone', () => {
  test("a second Google account with a known address is refused with a message, and never reaches the first holder's account", async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser: first } = await signInAs(api, firstHolder)
    const firstUserId = await userIdOf(web, firstHolder.email)
    await seedChannel(api, firstUserId, 'UCfirstholderchannel0001')

    const { browser: second, landedOn } = await signInAs(api, newHolder)

    expect(`${landedOn.pathname}${landedOn.search}`).toBe('/app?error=account_not_linked')
    expect((await me(second)).status).toBe(401)
    expect(await subjectsOf(api, firstUserId)).toEqual([firstHolder.sub])
    // The first holder notices nothing.
    expect((await me(first)).body).toMatchObject({ email: firstHolder.email })
    expect((await channelsOf(first)).channels).toHaveLength(1)
  })

  test('a sign-in refreshes the stored address and name from the Google account', async ({
    web,
  }) => {
    const api = await startApi(web)
    await signInAs(api, firstHolder)

    const moved = { ...firstHolder, email: 'linking-moved@example.com', name: 'Renamed Holder' }
    const { browser, landedOn } = await signInAs(api, moved)

    expect(landedOn.pathname).toBe('/app')
    expect((await me(browser)).body).toMatchObject({ email: moved.email, name: moved.name })
  })

  test('once the first holder has moved to another address, the new holder of the old one signs in to an account of their own', async ({
    web,
  }) => {
    const api = await startApi(web)
    await signInAs(api, firstHolder)
    const firstUserId = await userIdOf(web, firstHolder.email)
    await seedChannel(api, firstUserId, 'UCfirstholderchannel0002')
    await signInAs(api, { ...firstHolder, email: 'linking-moved-on@example.com' })

    const { browser, landedOn } = await signInAs(api, newHolder)

    expect(landedOn.searchParams.get('error')).toBeNull()
    expect((await me(browser)).body).toMatchObject({ email: newHolder.email })
    expect(await userIdOf(web, newHolder.email)).not.toBe(firstUserId)
    expect((await channelsOf(browser)).channels).toEqual([])
  })

  test('a refreshed address another user already holds leaves the stored one, and the sign-in still works', async ({
    web,
  }) => {
    const api = await startApi(web)
    await signInAs(api, firstHolder)
    await signInAs(api, otherUser)

    const { browser, landedOn } = await signInAs(api, {
      ...firstHolder,
      email: otherUser.email,
      name: 'Holder Again',
    })

    expect(landedOn.pathname).toBe('/app')
    expect(landedOn.searchParams.get('error')).toBeNull()
    expect(await me(browser)).toMatchObject({
      status: 200,
      body: { email: firstHolder.email, name: 'Holder Again' },
    })
    const stored = await web.asAnonymous((scope) =>
      scope.sql.select({ email: users.email }).from(users).where(eq(users.name, otherUser.name)),
    )
    expect(stored).toEqual([{ email: otherUser.email }])
  })
})
