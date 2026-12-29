import {
  jobQueue,
  openWorkerDatabase,
  startJobRunner,
  workerSession,
} from '@creator-analytics/database'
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
import { allPools, stopWorker } from './stop.ts'
import { readWorkerBootConfig, readWorkerRuntimeConfig, requiredEnv } from './worker-config.ts'

const required = (name: string) => requiredEnv(process.env, name)

// First, so an unknown environment or a malformed trace sample rate throws before anything starts,
// and every error after it reports where it ran and on which version. The worker opens no span of
// its own, and under the static lifecycle the SDK opens no root span of its own (its pg, http and
// fetch spans need a parent), so the worker sends no trace; one the SDK did open would be scrubbed
// as the API's (ADR 0023).
const { environment, version, tracesSampleRate } = readWorkerBootConfig(process.env)
initErrorTracking({
  dsn: process.env.GLITCHTIP_DSN,
  environment,
  release: version ?? undefined,
  tracesSampleRate,
})
// Read after error tracking init and before the database, so a malformed Stripe key throws here
// and reports to GlitchTip. With none, a paid channel's deletion still deletes its rows, and its
// cancellation fails until the alarm reports it.
const { stripeSecretKey } = readWorkerRuntimeConfig(process.env)
const logger = createLogger()
const reporter = errorTrackingReporter(logger)

const connection = { connectionString: required('DATABASE_URL'), ...workerSession(version) }
// Apart, so jobs that hold every connection of theirs cannot keep pg-boss from putting them back in
// their queues at a stop.
const bossPool = new pg.Pool(connection)
const jobPool = new pg.Pool({ ...connection, min: 0 })
// pg-boss's maintenance and its cron pass run here and in no other process.
const boss = await startJobRunner(bossPool, { supervise: true, schedule: true, reporter })
const worker = await openWorkerDatabase(jobPool, { jobs: jobQueue(boss) })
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

const stopSignals = ['SIGTERM', 'SIGINT'] as const
let stopping: Promise<void> | undefined
const onStopSignal = () => {
  stopping ??= stopWorker(boss, allPools(bossPool, jobPool), logger).finally(() => {
    for (const signal of stopSignals) process.off(signal, onStopSignal)
  })
  return stopping
}
for (const signal of stopSignals) {
  process.on(signal, onStopSignal)
}
