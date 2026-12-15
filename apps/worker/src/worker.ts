import { jobQueue, openWorkerDatabase, startJobRunner } from '@creator-analytics/database'
import { createEventRelay, openPanelOptionsFrom } from '@creator-analytics/event-relay'
import { createLogger, errorTrackingReporter, initErrorTracking } from '@creator-analytics/reporter'
import { createRetention, createStripeCanceller } from '@creator-analytics/retention-engine'
import {
  createConnectionAuthority,
  createConnectionProbe,
  googleOAuthEndpoints,
  parseTokenKeys,
} from '@creator-analytics/token-vault'
import { createYouTubeGateway, youtubeRootUrls } from '@creator-analytics/youtube-gateway'
import pg from 'pg'
import { jobHandlers, work } from './jobs.ts'
import { readWorkerStartupConfig, requiredEnv } from './worker-config.ts'

const required = (name: string) => requiredEnv(process.env, name)

// First, so an unknown environment, malformed trace sample rate, or malformed Stripe key throws
// before anything starts, and every error after error tracking init reports where it ran and on
// which version.
const { environment, version, tracesSampleRate, stripeSecretKey } = readWorkerStartupConfig(
  process.env,
)
initErrorTracking({
  dsn: process.env.GLITCHTIP_DSN,
  environment,
  release: version ?? undefined,
  tracesSampleRate,
})
const logger = createLogger()
const reporter = errorTrackingReporter(logger)

const pool = new pg.Pool({ connectionString: required('DATABASE_URL') })
// pg-boss's maintenance and its cron pass run here and in no other process.
const boss = await startJobRunner(pool, { supervise: true, schedule: true, reporter })
const worker = await openWorkerDatabase(pool, { jobs: jobQueue(boss) })
const retention = createRetention({
  deletionLogKey: required('DELETION_LOG_KEY'),
  reporter,
  ...(stripeSecretKey && { canceller: createStripeCanceller({ secretKey: stripeSecretKey }) }),
})
// The API's Google client and token keys: a probe refreshes the tokens the API stored, and the
// gateway creates each channel's reporting job with them.
const googleTokens = {
  google: {
    tokenEndpoint: googleOAuthEndpoints.tokenEndpoint,
    clientId: required('GOOGLE_CLIENT_ID'),
    clientSecret: required('GOOGLE_CLIENT_SECRET'),
  },
  keys: parseTokenKeys(required('TOKEN_ENCRYPTION_KEYS')),
}
const prober = createConnectionProbe(googleTokens)
const gateway = createYouTubeGateway({
  vault: createConnectionAuthority(googleTokens),
  rootUrls: youtubeRootUrls,
  logger,
  reporter,
})
// The API's OpenPanel project, all three settings or none. With none, the active user count still
// prunes, and reports on every run that it sent nothing.
const openPanel = openPanelOptionsFrom(process.env)
const relay = openPanel && createEventRelay(openPanel, { reporter })
await work(
  boss,
  worker,
  jobHandlers(retention, prober, { relay, reporter }, { gateway, reporter }),
  reporter,
)
logger.info('Job worker started')

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    await boss.stop({ graceful: true })
    await pool.end()
  })
}
