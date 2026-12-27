import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import type { ChannelsAnswer, EntitlementsAnswer, Preferences } from '@creator-analytics/api-types'
import {
  accounts,
  connectionIdentifiers,
  connections,
  memberships,
  sessions,
  users,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import type { TestClock } from '@creator-analytics/database/testing'
import { fillFreeSlot } from '@creator-analytics/entitlements'
import type { FakeUpload, GoogleUser } from '@creator-analytics/fake-google'
import { type ScopeName, scopeUrls } from '@creator-analytics/token-vault'
import { connectionIdentifierRowsOf, encryptToken } from '@creator-analytics/token-vault/testing'
import { eq, sql } from 'drizzle-orm'
import { connectCallbackPath } from '../src/app.ts'
import { googleProviderId } from '../src/auth.ts'
import { Browser } from './browser.ts'
import { type StartedApi, testAuthSecret } from './start-api.ts'

/**
 * A redirect to Google's consent for a connection, or for revenue, both of which return to the
 * connection's callback. Sign-in's consent returns to its own.
 */
export function isConnectionConsent(location: URL): boolean {
  const redirectUri = location.searchParams.get('redirect_uri')
  return redirectUri !== null && new URL(redirectUri).pathname === connectCallbackPath
}

function signedSessionCookie(token: string, secret: string): string {
  const signature = createHmac('sha256', secret).update(token).digest('base64')
  return encodeURIComponent(`${token}.${signature}`)
}

const browserUsers = new WeakMap<Browser, { userId: string; user: GoogleUser }>()

/**
 * Signs the user in directly in Postgres with a real Better Auth session cookie, avoiding a
 * per-test OAuth/JWKS HTTP roundtrip while keeping every API route on real Better Auth session
 * reads and real Postgres RLS scopes. `sign-in.test.ts` covers the full OAuth sign-in flow.
 */
export async function signIn(
  api: StartedApi,
  user: GoogleUser,
  { overHttp = false }: { overHttp?: boolean } = {},
): Promise<Browser> {
  api.google.signInAs(user)
  const sessionToken = randomBytes(24).toString('base64url')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000)

  const userId = await api.database.asAnonymous(async (tx) => {
    const [existing] = await tx.sql
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, user.email))
    const id = existing?.id ?? randomUUID()
    if (!existing) {
      await tx.sql.insert(users).values({
        id,
        name: user.name,
        email: user.email,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      })
      await tx.sql.insert(accounts).values({
        id: randomUUID(),
        accountId: user.sub,
        providerId: googleProviderId,
        userId: id,
        scope: 'openid email profile',
        createdAt: now,
        updatedAt: now,
      })
    }
    await tx.sql.insert(sessions).values({
      id: randomUUID(),
      token: sessionToken,
      userId: id,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    })
    return id
  })

  const browser = new Browser(api.origin, overHttp ? undefined : api.app)
  browser.setCookie('better-auth.session_token', signedSessionCookie(sessionToken, testAuthSecret))
  browserUsers.set(browser, { userId, user })
  return browser
}

/**
 * Seeds a connected YouTube channel for `userOrBrowser` directly through Postgres's
 * `claim_channel`, real AES-256-GCM encrypted `connections`, `connection_identifiers`, and
 * `fake-google`'s live token store. Skips the HTTP OAuth connect dance while keeping 100% real
 * Postgres RLS, token vault decryption, and Google Bearer auth. `connect.test.ts` covers the
 * OAuth connect flow.
 */
export async function seedChannel(
  api: StartedApi,
  userOrBrowser: Browser | string,
  youtubeChannelId: string,
  { revenue = false }: { revenue?: boolean } = {},
): Promise<string> {
  const entry = typeof userOrBrowser === 'string' ? undefined : browserUsers.get(userOrBrowser)
  const userId = typeof userOrBrowser === 'string' ? userOrBrowser : entry?.userId
  if (!userId) throw new Error('seedChannel: browser was not created by signIn()')
  const scopeNames: ScopeName[] = revenue
    ? ['youtube.readonly', 'yt-analytics.readonly', 'yt-analytics-monetary.readonly']
    : ['youtube.readonly', 'yt-analytics.readonly']
  const issued = api.google.issueGrant({
    ...(entry ? { user: entry.user } : {}),
    scopes: scopeNames.map((name) => scopeUrls[name]),
    channelId: youtubeChannelId,
  })

  return api.database.asUser(userId, async (tx) => {
    const now = tx.now
    const grantedAt = now.toISOString()
    const accessTokenExpiresAt = new Date(now.getTime() + issued.expiresIn * 1000)
    const { rows } = await tx.sql.execute<{ outcome: string; channelId: string | null }>(
      sql`select outcome, channel_id as "channelId" from claim_channel(${youtubeChannelId})`,
    )
    const claimed = rows[0]
    if (!claimed?.channelId) {
      throw new Error(`seedChannel(${youtubeChannelId}) refused: ${claimed?.outcome ?? 'no row'}`)
    }
    const channelId = claimed.channelId
    const sealedRefresh = encryptToken(api.keys, issued.refreshToken, channelId)
    const sealedAccess = encryptToken(api.keys, issued.accessToken, channelId)
    const scopes = scopeNames.map((name) => ({ name, grantedAt }))
    await tx.sql
      .insert(connections)
      .values({
        channelId,
        refreshToken: sealedRefresh.ciphertext,
        accessToken: sealedAccess.ciphertext,
        accessTokenExpiresAt,
        keyVersion: sealedRefresh.keyVersion,
        scopes,
        status: 'active',
        connectedAt: now,
      })
      .onConflictDoUpdate({
        target: connections.channelId,
        set: {
          refreshToken: sealedRefresh.ciphertext,
          accessToken: sealedAccess.ciphertext,
          accessTokenExpiresAt,
          keyVersion: sealedRefresh.keyVersion,
          scopes,
          status: 'active',
          connectedAt: now,
        },
      })

    await tx.sql.delete(connectionIdentifiers).where(eq(connectionIdentifiers.channelId, channelId))
    await tx.sql.insert(connectionIdentifiers).values(
      connectionIdentifierRowsOf({
        channelId,
        identifierKey: api.identifierKey,
        subject: issued.subject,
        refreshToken: issued.refreshToken,
      }),
    )
    await tx.enqueue('ensureReportingJob', { channelId })
    if (claimed.outcome === 'created') await fillFreeSlot(tx, channelId)
    return channelId
  })
}

/**
 * Runs `connectOne` for channels 1 to `count`, in order, each at its own minute with the last at
 * the clock's reading, as production gives each connect its own time. Once they are done, a clock
 * the test set reads where it was, and one it never set follows system time again, so the scopes
 * after the connects stamp their records no earlier than the Stripe events the test sends, which
 * carry the real time.
 */
export async function connectEachItsOwnMinute<T>(
  clock: TestClock,
  count: number,
  connectOne: (n: number) => Promise<T>,
): Promise<T[]> {
  const wasSet = clock.isSet()
  const last = clock.now().getTime()
  const answers: T[] = []
  try {
    for (let n = 1; n <= count; n++) {
      clock.set(new Date(last - (count - n) * 60_000))
      answers.push(await connectOne(n))
    }
  } finally {
    if (wasSet) clock.set(new Date(last))
    else clock.reset()
  }
  return answers
}

/**
 * Starts the connect consent, from `path`, the web app's own route unless given, and follows it
 * through Google back to the web app.
 */
export async function connect(browser: Browser, path = '/api/channels/connect'): Promise<URL> {
  const started = await browser.fetch(path, { method: 'POST' })
  const { url } = (await started.json()) as { url: string }
  return (await browser.navigate(url)).url
}

/** Starts the revenue consent for the channel and follows it through Google back to the web app. */
export async function giveRevenueConsent(browser: Browser, channelId: string): Promise<URL> {
  const started = await browser.fetch(`/api/channels/${channelId}/revenue-consent`, {
    method: 'POST',
  })
  const { url } = (await started.json()) as { url: string }
  return (await browser.navigate(url)).url
}

/**
 * Saves the preferences given, with the PUT a web app sends: this release's, or an earlier one's,
 * which may still send the old `chartCard` (stillstats#298).
 */
export function savePreferences(browser: Browser, preferences: Preferences): Promise<Response> {
  return browser.fetch('/api/me/preferences', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(preferences),
  })
}

export async function channelsOf(browser: Browser): Promise<ChannelsAnswer> {
  return (await browser.fetch('/api/channels')).json() as Promise<ChannelsAnswer>
}

/** Connects a channel through the consent, and answers the id the user's list gains. */
export async function connectedChannel(browser: Browser): Promise<string> {
  const before = new Set((await channelsOf(browser)).channels.map((channel) => channel.id))
  await connect(browser)
  const added = (await channelsOf(browser)).channels.find((channel) => !before.has(channel.id))
  if (!added) throw new Error('The connect flow connected no channel')
  return added.id
}

/** Signs the user in and seeds their channel, which holds these uploads. */
export async function connectedCreator(
  api: StartedApi,
  user: GoogleUser,
  youtubeChannelId: string,
  uploads: FakeUpload[],
): Promise<{ browser: Browser; channelId: string }> {
  const browser = await signIn(api, user)
  api.google.setChannel(youtubeChannelId, { createdAt: '2019-03-01T06:00:00Z', uploads })
  return { browser, channelId: await seedChannel(api, browser, youtubeChannelId) }
}

/** What the browser's user holds: their Pro and each channel's tier. */
export async function entitlementsOf(browser: Browser): Promise<EntitlementsAnswer> {
  const response = await browser.fetch('/api/me/entitlements')
  if (response.status !== 200) throw new Error(`The entitlements answered ${response.status}`)
  return (await response.json()) as EntitlementsAnswer
}

/** A response's status and its JSON body, `null` for an empty one. */
export async function answerOf(response: Response) {
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

/**
 * A membership with a role other than owner. The role column has no database check, and the roles
 * an agency gives (#7) are not named yet, so the test inserts one as the worker would.
 */
export async function addMember(
  web: WebDatabase,
  worker: WorkerDatabase,
  channelId: string,
  email: string,
): Promise<void> {
  const userId = await userIdOf(web, email)
  await worker.forChannel(channelId, (scope) =>
    scope.sql.insert(memberships).values({ channelId, userId, role: 'member' as 'owner' }),
  )
}

/** The id of the user who signed in with this email. */
export async function userIdOf(web: WebDatabase, email: string): Promise<string> {
  const [user] = await web.asAnonymous((tx) =>
    tx.sql.select({ id: users.id }).from(users).where(eq(users.email, email)),
  )
  if (!user) throw new Error(`No user signed in with ${email}`)
  return user.id
}
