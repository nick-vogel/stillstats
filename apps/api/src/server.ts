import { fileURLToPath } from 'node:url'
import { jobQueue, openWebDatabase, startJobRunner } from '@creator-analytics/database'
import { openPanelOptionsFrom } from '@creator-analytics/event-relay'
import { createLogger, errorTrackingReporter, initErrorTracking } from '@creator-analytics/reporter'
import { googleOAuthEndpoints, parseTokenKeys } from '@creator-analytics/token-vault'
import { youtubeRootUrls } from '@creator-analytics/youtube-gateway'
import { serve } from '@hono/node-server'
import pg from 'pg'
import { adminUserIdsOf } from './admin-feedback.ts'
import { createApi } from './app.ts'
import { createAuth, googleDiscoveryUrl } from './auth.ts'
import { createBilling } from './billing.ts'
import { cloudflareAccessKeys } from './cloudflare-access.ts'
import { createModules } from './modules.ts'
import { createRequestTimingWriter } from './request-timing.ts'
import { googleRiscConfigurationUrl } from './risc.ts'
import { clientSettingsOf } from './routes/client-settings.ts'
import { readApiStartupConfig, requiredEnv } from './server-config.ts'

const required = (name: string) => requiredEnv(process.env, name)

// First, so an unknown environment, a broken release note, a malformed trace sample rate, or a
// half-set integration throws before anything starts, and every error after error tracking init
// reports where it ran and on which version.
const {
  deployment,
  appVersions,
  tracesSampleRate,
  support,
  billingSettings,
  email,
  flags,
  accessSettings,
} = readApiStartupConfig(process.env)
initErrorTracking({
  dsn: process.env.GLITCHTIP_DSN,
  environment: deployment.environment,
  release: deployment.version ?? undefined,
  // Unset, 0: no trace leaves, as before (ADR 0023).
  tracesSampleRate,
})
const logger = createLogger()
const reporter = errorTrackingReporter(logger)

const pool = new pg.Pool({ connectionString: required('DATABASE_URL') })
const database = await openWebDatabase(pool, {
  jobs: jobQueue(await startJobRunner(pool, { reporter })),
})
const baseURL = required('BETTER_AUTH_URL')
const clientId = required('GOOGLE_CLIENT_ID')
const clientSecret = required('GOOGLE_CLIENT_SECRET')
const auth = await createAuth(database, {
  baseURL,
  secret: required('BETTER_AUTH_SECRET'),
  google: { discoveryUrl: googleDiscoveryUrl, clientId, clientSecret },
})
const openPanel = openPanelOptionsFrom(process.env)
const modules = createModules({
  baseURL,
  google: {
    clientId,
    clientSecret,
    ...googleOAuthEndpoints,
    riscConfigurationUrl: googleRiscConfigurationUrl,
    youtubeRootUrls,
  },
  keys: parseTokenKeys(required('TOKEN_ENCRYPTION_KEYS')),
  identifierKey: required('GOOGLE_IDENTIFIER_KEY'),
  // All three or none: until the self-hosted project has a server-side secret, the relay sends
  // nothing and the extension's events still answer success.
  ...(openPanel && { openPanel }),
  // None set, as on staging, the API saves feedback messages and emails no one.
  email,
  reporter,
  logger,
})
const webRoot = process.env.WEB_ROOT ?? fileURLToPath(new URL('../../web/dist', import.meta.url))
const siteRoot = process.env.SITE_ROOT ?? fileURLToPath(new URL('../../site/dist', import.meta.url))
const port = Number(process.env.PORT ?? 3000)
const timingWriter = createRequestTimingWriter({ database, reporter })
// The web app and the site send to the relay's project, with its website client, not the relay's.
const clientSettings = clientSettingsOf(deployment, process.env, flags)

serve(
  {
    fetch: createApi({
      database,
      auth,
      ...modules,
      timingWriter,
      support,
      billing: billingSettings && createBilling({ settings: billingSettings, baseURL }),
      cloudflareAccess: accessSettings && {
        ...accessSettings,
        keys: cloudflareAccessKeys(accessSettings),
      },
      clientSettings,
      appVersions,
      adminUserIds: adminUserIdsOf(process.env),
      webRoot,
      siteRoot,
    }).fetch,
    port,
  },
  (info) => {
    logger.info('API listening', { port: String(info.port) })
  },
)
