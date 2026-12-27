import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { suiteFlags } from '@creator-analytics/api-types/testing'
import type { WebDatabase } from '@creator-analytics/database'
import type { FakeOpenPanel } from '@creator-analytics/event-relay/testing'
import { type FakeGoogle, startFakeGoogle } from '@creator-analytics/fake-google'
import { type FakeStripe, startFakeStripe } from '@creator-analytics/fake-stripe'
import { readReleaseContent } from '@creator-analytics/releases'
import { fixtureContentRoot } from '@creator-analytics/releases/testing'
import {
  createLogger,
  type Logger,
  type RecordingReporter,
  recordingReporter,
} from '@creator-analytics/reporter'
import { parseTokenKeys, type TokenKeys, type TokenVault } from '@creator-analytics/token-vault'
import type { YouTubeGateway } from '@creator-analytics/youtube-gateway'
import { serve } from '@hono/node-server'
import type { Hono } from 'hono'
import { inject, onTestFinished } from 'vitest'
import { createApi } from '../src/app.ts'
import { type Auth, createAuth } from '../src/auth.ts'
import { type BillingSettings, createBilling, type StripeApi } from '../src/billing.ts'
import type { CloudflareAccess } from '../src/cloudflare-access.ts'
import { createModules } from '../src/modules.ts'
import type { EmailPort, EmailSettings } from '../src/notification-email.ts'
import {
  createRequestTimingWriter,
  type RequestTimingWriterOptions,
} from '../src/request-timing.ts'
import type { SupportSettings } from '../src/support.ts'

export const indexHtml = '<!doctype html><title>web app</title>'

// Stands in for apps/web/dist when a test needs a writable temp root (e.g. writing extra assets or
// a custom index.html). Cleaned up when the test finishes.
export async function webRootWithIndex(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'web-'))
  await writeFile(join(root, 'index.html'), indexHtml)
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  return root
}

// Read-only default stand-in for apps/web/dist, created once in globalSetup and removed on teardown.
async function defaultWebRoot(): Promise<string> {
  const provided = inject('staticRoots')
  if (provided?.webRoot) return provided.webRoot
  return webRootWithIndex()
}

// Read-only default stand-in for apps/site/dist, created once in globalSetup and removed on teardown.
async function defaultSiteRoot(): Promise<string> {
  const provided = inject('staticRoots')
  if (provided?.siteRoot) return provided.siteRoot
  const root = await mkdtemp(join(tmpdir(), 'site-'))
  await writeFile(join(root, 'index.html'), '<!doctype html><title>site</title>')
  await writeFile(join(root, '404.html'), '<!doctype html><title>not found</title>')
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  return root
}

export const testAuthSecret = 'a test secret that is at least thirty-two characters long'

/** Better Auth as the API builds it, with sign-in pointed at a fake Google server. */
export function createTestAuth(
  database: WebDatabase,
  google: Pick<FakeGoogle, 'discoveryUrl' | 'clientId' | 'clientSecret'>,
  baseURL = 'http://localhost:3000',
  logger: Logger = createLogger(() => {}),
): Promise<Auth> {
  const { discoveryUrl, clientId, clientSecret } = google
  return createAuth(database, {
    baseURL,
    secret: testAuthSecret,
    google: { discoveryUrl, clientId, clientSecret },
    logger,
  })
}

export interface StartedApi {
  origin: string
  google: FakeGoogle
  reporter: RecordingReporter
  /** Every line the API's logger wrote, in order. */
  logs: string[]
  app: Hono
  /** The test transaction's web database handle, for fast session/channel test seeders. */
  database: WebDatabase
  /** The token encryption keys used by the API's vault, for fast connection test seeders. */
  keys: TokenKeys
  /** The HMAC key used for connection_identifiers, for fast connection test seeders. */
  identifierKey: string
  /** The API's own gateway, for a test that runs a job the API enqueued as the worker would. */
  gateway: YouTubeGateway
  /** The API's own token vault, for a test that builds a second gateway replica against the same DB. */
  vault: TokenVault
  /** The fake Stripe server the API's Stripe client calls, started only with `billing`. */
  fakeStripe: FakeStripe | undefined
  /** Flushes buffered request timings and resolves once every in-flight flush has settled. */
  timingsSettled(): Promise<void>
}

/**
 * Production's answer with no release note, no commit, no OpenPanel client ID, and the suite's
 * flags (`suiteFlags`).
 */
const productionWithNothingSet: ClientSettingsAnswer = {
  environment: 'production',
  version: null,
  commit: null,
  releasePath: null,
  openPanelClientId: null,
  flags: suiteFlags(process.env.STILLSTATS_SUITE_FLAGS),
}

/** The app versions of the release package's fixture build: 2026.11.9 and 2026.11.9.1. */
const fixtureAppVersions: ReadonlySet<string> = new Set(
  readReleaseContent(fixtureContentRoot)
    .releases.filter(({ product }) => product === 'app')
    .map(({ version }) => version),
)

/**
 * Starts the API on a free port, with every Google call pointed at a fresh fake Google server. With
 * no `openPanel`, the API runs with OpenPanel unset, with no `stripe`, with the tip unset, with no
 * `billing`, with Pro unset, with no `cloudflareAccess`, with no Access check, and with no
 * `email`, with the email settings unset.
 */
export async function startApi(
  database: WebDatabase,
  {
    webRoot,
    siteRoot,
    openPanel,
    stripe,
    billing,
    cloudflareAccess,
    email,
    clientSettings = productionWithNothingSet,
    appVersions = fixtureAppVersions,
    adminUserIds = new Set(),
    clock,
    timingWriter: timingWriterOptions,
    googleCallTimeoutMs,
    stripePriceTimeoutMs,
    checkoutWaitMs,
    stripeFront,
    port = 0,
    userAnalyticsDailyLimit,
  }: {
    webRoot?: string
    siteRoot?: string
    openPanel?: FakeOpenPanel
    stripe?: SupportSettings
    /** Pro's settings, with the API's Stripe client pointed at a fresh fake Stripe server. */
    billing?: BillingSettings
    /** Staging's Access check, such as a fake team's. Unset, production's: no check. */
    cloudflareAccess?: CloudflareAccess
    /**
     * The email settings, `undefined` for none set, and the port that stands in for Cloudflare's
     * for any settings. Unset, the email settings are unset.
     */
    email?: { settings: EmailSettings | undefined; port: EmailPort }
    /** What GET /api/client-settings answers. Unset, production's with nothing set. */
    clientSettings?: ClientSettingsAnswer
    /** The app versions of the build's release notes. Unset, the release package's fixtures'. */
    appVersions?: ReadonlySet<string>
    /**
     * The admin allowlist's user IDs: empty unless set. Better Auth makes a user's ID at sign-in,
     * so a test passes a set and adds the ID to it after signing in.
     */
    adminUserIds?: ReadonlySet<string>
    /** The event limit's, price read's and request timing's clock, such as the test harness's. */
    clock?: () => Date
    /** Tuning overrides for the request timing batch writer. Unset, production's defaults. */
    timingWriter?: Pick<RequestTimingWriterOptions, 'flushIntervalMs' | 'batchSize' | 'maxBuffered'>
    /** The bound on one Google call, the gateway's and the vault's. Unset, production's. */
    googleCallTimeoutMs?: number
    /** The bound on one read of a Stripe price. Unset, production's. */
    stripePriceTimeoutMs?: number
    /** How long a Checkout waits for the user's one before it. Unset, production's. */
    checkoutWaitMs?: number
    /** Starts a server in front of the fake Stripe server for the API's Stripe client to call. */
    stripeFront?: (fakeStripe: FakeStripe) => Promise<StripeApi>
    /** Port to bind on loopback; 0 (the default) lets the OS pick a free port. */
    port?: number
    /** Each user's Analytics units a day. Unset, production's. */
    userAnalyticsDailyLimit?: number
  } = {},
): Promise<StartedApi> {
  const google = await startFakeGoogle()
  onTestFinished(() => google.close())

  // Better Auth needs the origin before the app exists, so the server forwards to it late.
  let app: Hono | undefined
  const server = serve({
    fetch: (request, env) => (app ? app.fetch(request, env) : new Response(null, { status: 503 })),
    port,
    hostname: '127.0.0.1',
  })
  await once(server, 'listening')
  onTestFinished(() => {
    server.close()
  })
  const bound = server.address() as AddressInfo
  const origin = `http://${bound.family === 'IPv6' ? `[${bound.address}]` : bound.address}:${bound.port}`

  const logs: string[] = []
  const logger = createLogger((_level, line) => logs.push(line))
  const auth = await createTestAuth(database, google, origin, logger)
  const {
    clientId,
    clientSecret,
    authorizationEndpoint,
    tokenEndpoint,
    revocationEndpoint,
    riscConfigurationUrl,
  } = google
  const youtubeRootUrls = {
    data: google.youtubeRootUrl,
    analytics: google.youtubeRootUrl,
    reporting: google.youtubeRootUrl,
  }
  const fakeStripe = billing ? await startFakeStripe() : undefined
  if (fakeStripe) onTestFinished(() => fakeStripe.close())
  // The two prices Checkout sells, as ADR 0022 sets them, under the settings' price IDs. A test
  // that needs another seeds it again before the API first reads it.
  if (billing && fakeStripe) {
    fakeStripe.addPrice({ id: billing.prices.monthly, unitAmount: 700, interval: 'month' })
    fakeStripe.addPrice({ id: billing.prices.annual, unitAmount: 7000, interval: 'year' })
  }
  const reporter = recordingReporter()
  const timingWriter = createRequestTimingWriter({
    database,
    reporter,
    ...timingWriterOptions,
  })
  onTestFinished(() => timingWriter.close())
  const keys = parseTokenKeys(`1:${randomBytes(32).toString('base64')}`)
  const identifierKey = randomBytes(32).toString('base64')
  const modules = createModules({
    baseURL: origin,
    google: {
      clientId,
      clientSecret,
      authorizationEndpoint,
      tokenEndpoint,
      revocationEndpoint,
      riscConfigurationUrl,
      youtubeRootUrls,
      callTimeoutMs: googleCallTimeoutMs,
    },
    keys,
    identifierKey,
    ...(openPanel && {
      openPanel: {
        apiUrl: openPanel.apiUrl,
        clientId: openPanel.clientId,
        clientSecret: openPanel.clientSecret,
      },
    }),
    ...(email && { email: email.settings, emailPortOf: () => email.port }),
    ...(clock && { clock }),
    userAnalyticsDailyLimit,
    reporter,
    logger,
  })
  app = createApi({
    database,
    auth,
    ...modules,
    timingWriter,
    ...(clock && { clock }),
    support: stripe,
    billing:
      billing &&
      fakeStripe &&
      createBilling({
        settings: billing,
        baseURL: origin,
        stripeApi: stripeFront ? await stripeFront(fakeStripe) : fakeStripe,
        ...(clock && { now: clock }),
        ...(stripePriceTimeoutMs !== undefined && { priceTimeoutMs: stripePriceTimeoutMs }),
        ...(checkoutWaitMs !== undefined && { checkoutWaitMs }),
      }),
    cloudflareAccess,
    clientSettings,
    appVersions,
    adminUserIds,
    webRoot: webRoot ?? (await defaultWebRoot()),
    siteRoot: siteRoot ?? (await defaultSiteRoot()),
  })
  return {
    origin,
    google,
    reporter,
    logs,
    app,
    database,
    keys,
    identifierKey,
    gateway: modules.gateway,
    vault: modules.vault,
    fakeStripe,
    timingsSettled: () => timingWriter.settled(),
  }
}
