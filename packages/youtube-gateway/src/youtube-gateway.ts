import { pacificDayOf } from '@creator-analytics/api-types'
import {
  accounts,
  quotaUsage,
  readCache,
  reportingJobs,
  type Scoped,
} from '@creator-analytics/database'
import type { Logger, ReadCacheResult, Reporter } from '@creator-analytics/reporter'
import {
  type AuthorityRefusal,
  authorityRefusal,
  type ConnectionAuthority,
  type GoogleAuthority,
  googleCallTimeoutMs,
  type IdentifiedGrant,
  type RunScope,
  type ScopeName,
  TokenEndpointUnansweredError,
  type UnclaimedGrant,
} from '@creator-analytics/token-vault'
import { youtube } from '@googleapis/youtube'
import { youtubeAnalytics } from '@googleapis/youtubeanalytics'
import { youtubereporting } from '@googleapis/youtubereporting'
import { and, eq, gt, inArray, sql } from 'drizzle-orm'
import { OAuth2Client } from 'google-auth-library'
import { catalogue, type Reads } from './catalogue.ts'
import { type ReachRow, reachRowsOf } from './reach-report.ts'
import type { GoogleCalls, ReadDefinition } from './read-definition.ts'
import { maxItemsPerCall } from './reads/uploads.ts'
import {
  mediaResourceOf,
  type ReachReport,
  reachJobAtGoogle,
  reachReportsAtGoogle,
} from './reporting-job.ts'
import { createUserQuota, type UserDailyLimits } from './user-quota.ts'

/** The Google roots this product calls YouTube at in production. */
export const youtubeRootUrls = {
  data: 'https://youtube.googleapis.com/',
  analytics: 'https://youtubeanalytics.googleapis.com/',
  reporting: 'https://youtubereporting.googleapis.com/',
}

export type YouTubeApi = keyof typeof youtubeRootUrls

// No Reporting API limit: Google's Reporting API introduction says its quota is not a concern, and
// gives no per-call cost or daily limit (read 2026-11-17), so its calls are recorded, never refused.
const dailyLimits: Record<'data' | 'analytics', number> & { reporting?: undefined } = {
  // The Data API default, from Google's quota page, checked 2026-10-03.
  data: 10_000,
  // "Queries per day" on the Analytics API's Cloud Console quotas page, read 2026-10-04.
  analytics: 100_000,
}

// The last 10% of each API's daily quota is reserved, so the product keeps the margin it needs to
// delete data and serve urgent reads.
const reservedShare = 0.1

/**
 * Where one read's time went, in milliseconds: `googleMs` inside its YouTube API calls, and
 * `databaseMs` the rest of the read, its connection check, cache, quota and token reads. A cache hit
 * spent nothing at Google, and neither did a `stale` one: a value past its cache window that
 * answered at once while a read in the background replaces it (ADR 0025). A read that ended before
 * Google's answer reached the cache, refused or thrown, is a `miss`.
 */
export interface ReadTiming {
  name: keyof Reads
  cache: ReadCacheResult
  googleMs: number
  databaseMs: number
}

export interface YouTubeGatewayOptions {
  /** The API's token vault, or the worker's connection authority. */
  vault: ConnectionAuthority
  /** `youtubeRootUrls` in production, the fake Google server's in tests. */
  rootUrls: Record<YouTubeApi, string>
  logger: Logger
  /** Reports unexpected internal failures such as a failed post-wave quota refund. */
  reporter?: Reporter | undefined
  /** Unset, `googleCallTimeoutMs`. */
  callTimeoutMs?: number | undefined
  /** Told each `read`'s timing when it ends, whatever its outcome. Unset, nothing is told. */
  onRead?: ((timing: ReadTiming) => void) | undefined
  /**
   * Each signed-in user's daily units per API, counted on reads in that user's scope. Unset, as in
   * the worker, whose reads run in a channel's scope, no user has a limit of their own.
   */
  userDailyLimits?: UserDailyLimits | undefined
}

/** What a reservation answered: the units, or whose limit refused them. */
type QuotaReservation = 'granted' | 'user_limit' | 'shared_limit'

/** Where a read's Google calls take their quota units, and give an unanswered call's back. */
interface CallQuota {
  reserve(api: YouTubeApi, cost: number): Promise<QuotaReservation>
  refund(api: YouTubeApi, cost: number): Promise<void> | void
}

/** The time a read has spent inside its YouTube API calls so far. */
interface GoogleTime {
  ms: number
}

/**
 * Google answered the call with an error, and the call still spent its quota units. Or Google never
 * answered a call.
 */
export type GoogleFailure = 'google_failed'

export type IdentifyRefusal = 'no_channel' | AuthorityRefusal | GoogleFailure

/**
 * Google refused a revenue read for a channel outside the YouTube Partner Program, with a 403 (Nick's
 * live check of 2026-10-08). Cached like an answer, so a channel that joins shows revenue once the
 * cache runs out, with no new consent. Google answers such a channel with zeros as often as with a
 * 403 (Nick's walk of 2026-10-10), so an answer of zeros does not show that a channel is inside it.
 */
export type NotMonetized = 'not_monetized'

export type ReadRefusal = AuthorityRefusal | 'quota_reserved' | GoogleFailure | NotMonetized

/**
 * Whether the channel's reporting job is stored, and whether this call created it at Google, or
 * why there is none.
 */
export type ReportingJobResult =
  | { ok: true; created: boolean }
  | { ok: false; refusal: AuthorityRefusal | GoogleFailure }

/**
 * Google answered a report list or download with a 429, "Too many requests have been sent within a
 * given time span" (`rateLimitExceeded` on the YouTube APIs' global errors page,
 * developers.google.com/youtube/v3/docs/core_errors, read 2026-11-23). The Reporting API's own
 * pages document no such limit and no Retry-After (its introduction and its reports guide, read
 * 2026-11-23); staging met the 429 after 30 to 40 downloads in a row on 2026-11-23 (#1043).
 */
export type RateLimited = 'rate_limited'

/** Google's Retry-After on a 429, in seconds, when its answer had one in that form. */
export interface RateLimit {
  retryAfterSeconds: number | undefined
}

/**
 * The channel's reach reports at Google, or why there are none: `no_reporting_job` for a channel
 * whose reporting job is not stored yet, and `rate_limited` for a 429.
 */
export type ReachReportsResult =
  | { ok: true; reports: ReachReport[] }
  | { ok: false; refusal: AuthorityRefusal | GoogleFailure | 'no_reporting_job' }
  | ({ ok: false; refusal: RateLimited } & RateLimit)

/**
 * A reach report's rows, reduced by `reachRowsOf`, or why the download failed:
 * `unreadable_report` for a file Google answered that `reachRowsOf` refuses, and `rate_limited`
 * for a 429, with Google's Retry-After in seconds when its answer had one.
 */
export type ReachDownloadResult =
  | { ok: true; rows: ReachRow[] }
  | { ok: false; refusal: AuthorityRefusal | GoogleFailure | 'unreadable_report' }
  | ({ ok: false; refusal: RateLimited } & RateLimit)

/**
 * Which of the asked videos Google still holds, or why the check has no answer. A refused or failed
 * call ends the whole check, so a caller never acts on a partial answer.
 */
export type ExistingVideosResult =
  | { ok: true; videoIds: Set<string> }
  | { ok: false; refusal: AuthorityRefusal | 'quota_reserved' | GoogleFailure }

/**
 * A read's answer, or its refusal. A not_monetized refusal is Google's answer, cached like a value,
 * so it carries when it was fetched and whether it came from the cache.
 */
export type ReadResult<V> =
  | { ok: true; value: V; fetchedAt: Date; fromCache: boolean }
  | { ok: false; refusal: Exclude<ReadRefusal, NotMonetized> }
  | { ok: false; refusal: NotMonetized; fetchedAt: Date; fromCache: boolean }

/** What a read in `deferMisses` answers when the cache holds nothing: it is running, not waited on. */
export interface PendingRead {
  ok: false
  pending: true
}

/** Options for `readManyScoped`. `Deferred` names the reads in `deferMisses`. */
export interface ReadManyOptions<Deferred extends keyof Reads = never> {
  /**
   * Read names whose cache misses should probe the first missing entry before fetching the rest of
   * that group (used for revenue reads so a non-monetized channel stops after one Google call while
   * warm-cache requests still read every entry in a single SQL query).
   */
  probeMissGroup?: ReadonlySet<keyof Reads>
  /**
   * Read name whose cache miss must succeed before any other cache miss in this batch calls Google
   * (used when a primary read gates the response, so an outage or reserved-quota limit stops after
   * that read while warm-cache requests still read every entry in a single SQL query).
   */
  gateMiss?: keyof Reads
  /**
   * Read names whose cache misses call Google only after every other miss in this batch has, so
   * they spend only the quota the others leave, in the batch's order (stillstats#281: the summary's
   * earlier reads, which never refuse the summary). Still one SQL query when warm, and a probe in
   * `probeMissGroup` carries over: a refused probe answers them, a passed one lets them run.
   */
  optionalMisses?: ReadonlySet<keyof Reads>
  /**
   * Read names whose cache misses this batch starts and does not wait on, once its gate has passed
   * (stillstats#883: the uploads list, which only draws the summary's markers). Each answers
   * `PendingRead`, and a later read of the same item joins the one running or finds it in the
   * cache. It runs in the background, as a refresh does (`refreshesSettled`), and tells `onRead`
   * nothing, since no caller waited on it.
   */
  deferMisses?: ReadonlySet<Deferred>
}
/** One read entry in a `readManyScoped` batch. */
export type ScopedReadItem<K extends keyof Reads = keyof Reads> = {
  name: K
  request: Reads[K]['request']
}

/** A batch's answers in its items' order, `PendingRead` among those of the `Deferred` reads. */
export type ReadManyResults<
  Items extends readonly ScopedReadItem[],
  Deferred extends keyof Reads = never,
> = {
  [I in keyof Items]:
    | ReadResult<Reads[Items[I]['name']]['value']>
    | ([Deferred] extends [never] ? never : Items[I]['name'] extends Deferred ? PendingRead : never)
}

export interface YouTubeGateway {
  /** Reads which channel a grant reads: the one the creator picked on Google's screen. */
  identifyGrant(
    tx: Scoped<'user'>,
    grant: UnclaimedGrant,
  ): Promise<{ ok: true; grant: IdentifiedGrant } | { ok: false; refusal: IdentifyRefusal }>
  read<K extends keyof Reads>(
    tx: Scoped<'user' | 'channel'>,
    channelId: string,
    name: K,
    request: Reads[K]['request'],
  ): Promise<ReadResult<Reads[K]['value']>>
  /**
   * Like `read`, but opens short database scopes instead of holding a caller transaction across
   * Google HTTP calls, coalesces concurrent identical misses per channel+key after verifying the
   * caller's own RLS connection status, and avoids long-held quota row locks.
   */
  readScoped<K extends keyof Reads>(
    runScope: RunScope,
    channelId: string,
    name: K,
    request: Reads[K]['request'],
  ): Promise<ReadResult<Reads[K]['value']>>
  /**
   * Reads a batch of items for one channel: checks connection status once and reads every cached
   * entry in a single SQL query, then fetches any cache misses concurrently (bounded) with
   * singleflight coalescing and short per-call DB scopes.
   */
  readManyScoped<Items extends readonly ScopedReadItem[], Deferred extends keyof Reads = never>(
    runScope: RunScope,
    channelId: string,
    items: Items,
    options?: ReadManyOptions<Deferred>,
  ): Promise<ReadManyResults<Items, Deferred>>
  /**
   * The read's answer from the cache, or from the same read already running in this process, which
   * it waits for. Null with neither: it never calls Google itself and never spends quota, so a list
   * past its cache window answers with no refresh (stillstats#883). Checks the caller's connection
   * as `readScoped` does.
   */
  joinScoped<K extends keyof Reads>(
    runScope: RunScope,
    channelId: string,
    name: K,
    request: Reads[K]['request'],
  ): Promise<ReadResult<Reads[K]['value']> | null>
  /**
   * Cache-only lookup across one or more channels for a single read definition. Checks each
   * channel's connection status first so a revoked or missing connection never serves a cached
   * value. Never calls Google and never spends quota.
   */
  readCached<K extends keyof Reads>(
    tx: Scoped<'user' | 'channel'>,
    channelIds: readonly string[],
    name: K,
    request: Reads[K]['request'],
  ): Promise<Map<string, Reads[K]['value']>>
  /**
   * The refusal the channel's connection gives the read before its cache or Google, the check
   * `read` makes first, or none. Spends no quota.
   */
  connectionRefusal(
    tx: Scoped<'user' | 'channel'>,
    channelId: string,
    name: keyof Reads,
  ): Promise<AuthorityRefusal | undefined>
  /**
   * Gives the channel a Reporting API job for its daily reach report, unless one is stored: it
   * stores a job Google already holds, or creates one. A Google outage or error ends it as
   * google_failed, never a throw, so the caller's transaction commits the units spent.
   */
  ensureReportingJob(tx: Scoped<'user' | 'channel'>, channelId: string): Promise<ReportingJobResult>
  /**
   * The reports of the channel's stored reporting job created after `createdAfter`, or every one
   * Google still holds, oldest creation first. Each page is one Reporting API call. An outage or
   * an error answer ends it as google_failed, and a 429 as rate_limited, never a throw.
   */
  listReachReports(
    tx: Scoped<'channel'>,
    channelId: string,
    createdAfter: Date | null,
  ): Promise<ReachReportsResult>
  /**
   * Downloads one report file and reduces it to the rows the product keeps. Refused as
   * google_failed, with no call, when its URL is not on the Reporting API's root; an outage or an
   * error answer ends it the same way, a 429 as rate_limited, and a file that cannot be read as
   * unreadable_report, never a throw.
   */
  downloadReachReport(
    tx: Scoped<'channel'>,
    channelId: string,
    report: ReachReport,
  ): Promise<ReachDownloadResult>
  /**
   * Which of the channel's videos still exist at Google: one Data API `videos.list` call with the
   * `id` part for each 50 ids, 1 unit each (the videos.list page, read 2026-11-17), uncached, since
   * a cached answer would keep a deleted video's history past the check. A private or an unlisted
   * video is answered, as the owner's call by id answers it. An empty list makes no call. A refusal,
   * an error answer or an outage of any call ends the check as that refusal, never a throw.
   */
  existingVideos(
    tx: Scoped<'channel'>,
    channelId: string,
    videoIds: string[],
  ): Promise<ExistingVideosResult>
  /**
   * Resolves once every read in the background that `readManyScoped` started so far has ended, the
   * ones started meanwhile included, so a test can read what they cached.
   */
  refreshesSettled(): Promise<void>
}

interface Clients {
  authority: GoogleAuthority
  rootUrls: Record<YouTubeApi, string>
  callTimeoutMs: number
}

function auth(authority: GoogleAuthority) {
  const client = new OAuth2Client()
  client.setCredentials({ access_token: authority.bearer() })
  return client
}

// No automatic retry: each attempt spends quota, and the gateway records one call per attempt.
// `timeout` is gaxios' per-request bound in milliseconds, which a googleapis service client passes
// through (the gaxios and google-api-nodejs-client READMEs, read 2026-10-14). gaxios 7 aborts a call
// that passes it and rejects with no `response`, which `call` treats as a call Google did not answer.
function clientOptions({ authority, callTimeoutMs }: Clients) {
  return { auth: auth(authority), retry: false, timeout: callTimeoutMs }
}

function dataApi(clients: Clients) {
  return youtube({ version: 'v3', rootUrl: clients.rootUrls.data, ...clientOptions(clients) })
}

function analyticsApi(clients: Clients) {
  return youtubeAnalytics({
    version: 'v2',
    rootUrl: clients.rootUrls.analytics,
    ...clientOptions(clients),
  })
}

function reportingApi(clients: Clients) {
  return youtubereporting({
    version: 'v1',
    rootUrl: clients.rootUrls.reporting,
    ...clientOptions(clients),
  })
}

/** The quota day a time falls in. Google's quota day turns at midnight Pacific Time. */
export const quotaDayOf = pacificDayOf

/**
 * The reporting day a time falls in, as the Analytics API's dates name it: `pacificDayOf` from
 * api-types, which the fake Google server and the web app read too.
 */
export const reportingDayOf = pacificDayOf

/**
 * The hourly cache sweep: deletes every expired cache row, of every channel, and returns how many.
 * No WHERE clause, on purpose. The system scope's only policy on the cache admits the expired rows
 * to a DELETE, and a DELETE that read a column would need a SELECT policy the scope must not have.
 */
export async function sweepExpiredCache(tx: Scoped<'system'>): Promise<number> {
  const result = await tx.sql.delete(readCache)
  return result.rowCount ?? 0
}

function answeredByGoogle(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'response' in error && !!error.response
}

interface GoogleError {
  reason: string | undefined
  message: string | undefined
}

/**
 * Google's reason and message from an error body, `{ error: { message, errors: [{ reason }] } }`,
 * each when it is text. The reason is an identifier such as `forbidden` or `quotaExceeded`.
 */
function googleErrorOf(error: unknown): GoogleError {
  const none = { reason: undefined, message: undefined }
  const body = (error as { response: { data?: unknown } }).response.data
  if (typeof body !== 'object' || body === null || !('error' in body)) return none
  const detail: unknown = body.error
  if (typeof detail !== 'object' || detail === null) return none
  const message =
    'message' in detail && typeof detail.message === 'string' ? detail.message : undefined
  const first: unknown =
    'errors' in detail && Array.isArray(detail.errors) ? detail.errors[0] : undefined
  const reason =
    typeof first === 'object' &&
    first !== null &&
    'reason' in first &&
    typeof first.reason === 'string'
      ? first.reason
      : undefined
  return { reason, message }
}

/**
 * Google's reason and message as they read in a log line, `reason quotaExceeded: <message>`. The
 * text goes in the message, which the logger masks, because the context keeps only allowed keys.
 */
function reasonText({ reason, message }: GoogleError): string {
  return `reason ${reason ?? 'none'}: ${message ?? 'none'}`
}

/**
 * A Retry-After header's delay in seconds, from the headers gaxios 7 gives an error's response as a
 * fetch `Headers`. Only the delay-seconds form is read (RFC 9110, section 10.2.3): an HTTP date,
 * the header's other form, reads as none.
 */
function retryAfterSecondsOf(headers: unknown): number | undefined {
  if (typeof headers !== 'object' || headers === null || !('get' in headers)) return undefined
  if (typeof headers.get !== 'function') return undefined
  const value: unknown = headers.get('retry-after')
  if (typeof value !== 'string') return undefined
  return /^\d+$/.test(value.trim()) ? Number(value.trim()) : undefined
}

type GoogleErrorAnswer = { answered: false; status: number | undefined } & RateLimit & GoogleError
type GoogleAnswer<V> = { answered: true; value: V } | GoogleErrorAnswer

/** Google's error answer to a call, from an error `answeredByGoogle` takes. */
function errorAnswerOf(error: unknown): GoogleErrorAnswer {
  const { status, headers } = (error as { response: { status?: number; headers?: unknown } })
    .response
  return {
    answered: false,
    status,
    retryAfterSeconds: retryAfterSecondsOf(headers),
    ...googleErrorOf(error),
  }
}

/**
 * Ends a read whose Google call the quota refused, Google failed or rate limited, or Google refused
 * for a channel outside the YouTube Partner Program.
 */
class RefusedCall extends Error {
  readonly refusal: 'quota_reserved' | GoogleFailure | NotMonetized | RateLimited
  /** Google's Retry-After, for a rate_limited refusal. */
  readonly rateLimit: RateLimit | undefined
  /** True when `quota_reserved` came from the caller's own daily limit, not the shared quota. */
  readonly userLimit: boolean

  constructor(refusal: 'quota_reserved', options?: { userLimit?: boolean })
  constructor(refusal: GoogleFailure | NotMonetized)
  constructor(refusal: RateLimited, rateLimit: RateLimit)
  constructor(
    refusal: 'quota_reserved' | GoogleFailure | NotMonetized | RateLimited,
    extra?: RateLimit | { userLimit?: boolean },
  ) {
    super(refusal)
    this.refusal = refusal
    this.rateLimit = extra && 'retryAfterSeconds' in extra ? extra : undefined
    this.userLimit = extra !== undefined && 'userLimit' in extra && extra.userLimit === true
  }
}

const monetaryScope = 'yt-analytics-monetary.readonly'

type ReportingRefusal =
  | { ok: false; refusal: AuthorityRefusal | GoogleFailure }
  | ({ ok: false; refusal: RateLimited } & RateLimit)

// The Reporting API runs on the connection's own Analytics grant: no scope of its own.
const reportingNeeds: ScopeName[] = ['yt-analytics.readonly']

/** The cache row's payload: a read's value, or the refusal a channel outside the program gets. */
type CachedPayload<V> = { value: V } | { refusal: NotMonetized }

/** Maximum concurrent cold-cache Google reads inside one `readManyScoped` batch. */
const maxConcurrentReads = 8

/**
 * Maximum coalesced retries a joined read makes after caller-scoped leader failures before running
 * directly under its own scope, bounding waits under a stream of failing leaders.
 */
const maxCoalescedRetries = 8

/** Reads whose primary Google API is the YouTube Data API (every other read uses Analytics). */
const dataApiReads = new Set<keyof Reads>(['channelSnippet', 'uploads'])

/**
 * Runs `work` over `items` with at most `limit` promises in flight at once, preserving order.
 * Waits for every started worker to settle before rethrowing the first unexpected error so no
 * background call continues mutating shared state after the caller unwinds.
 */
async function mapBounded<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return []
  const results = new Array<R>(items.length)
  let next = 0
  let failed = false
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!failed && next < items.length) {
      const index = next++
      const item = items[index]
      if (item === undefined) continue
      try {
        results[index] = await work(item)
      } catch (error) {
        failed = true
        throw error
      }
    }
  })
  const settled = await Promise.allSettled(workers)
  for (const outcome of settled) {
    if (outcome.status === 'rejected') throw outcome.reason
  }
  return results
}

/**
 * The order a wave locks the quota rows in, both when it reserves its units and when it gives some
 * back. Two waves that locked them in opposite orders would each wait on the other, and Postgres
 * would end one with an error.
 */
const quotaRowOrder: readonly YouTubeApi[] = ['data', 'analytics', 'reporting']

type AnyReadValue = Reads[keyof Reads]['value']

type CacheWindows = Pick<
  ReadDefinition<never, unknown>,
  'cacheWindowMs' | 'staleWindowMs' | 'refusalWindowMs'
>

/**
 * When a payload read from Google at `now` leaves the cache: a refusal past its refusal window when
 * the read has one, anything else past its window and its stale window.
 */
function expiresAtOf(
  { cacheWindowMs, staleWindowMs = 0, refusalWindowMs }: CacheWindows,
  payload: CachedPayload<unknown>,
  now: Date,
): Date {
  if ('refusal' in payload && refusalWindowMs !== undefined) {
    return new Date(now.getTime() + refusalWindowMs)
  }
  return new Date(now.getTime() + cacheWindowMs + staleWindowMs)
}

/** Whether a cached value is past its cache window, so it answers only while it is refreshed. */
function isPastWindow({ cacheWindowMs }: CacheWindows, fetchedAt: Date, now: Date): boolean {
  return fetchedAt.getTime() + cacheWindowMs <= now.getTime()
}

type FlightResult<V = AnyReadValue> =
  | { retry: false; result: ReadResult<V>; googleMs: number }
  | { retry: true }

function singleflightKey(channelId: string, cacheKey: string): string {
  return `${channelId}:${cacheKey}`
}

export function createYouTubeGateway({
  vault,
  rootUrls,
  logger,
  reporter,
  callTimeoutMs = googleCallTimeoutMs,
  onRead,
  userDailyLimits = {},
}: YouTubeGatewayOptions): YouTubeGateway {
  const userQuota = createUserQuota(userDailyLimits)
  /**
   * Whose share of the quota a reservation counts against, in a user's scope alone: their Google
   * account's, which a new user made by deleting the account and signing in again keeps.
   */
  const quotaOwners = new Map<string, string>()
  let quotaOwnersDay: string | undefined
  async function quotaOwnerOf(
    tx: Scoped<'user' | 'channel'>,
    quotaDay: string,
  ): Promise<string | undefined> {
    if (tx.kind !== 'user' || tx.userId === undefined) return undefined
    if (quotaOwnersDay === undefined || quotaDay > quotaOwnersDay) {
      quotaOwners.clear()
      quotaOwnersDay = quotaDay
    }
    const known = quotaOwners.get(tx.userId)
    if (known !== undefined) return known
    const [google] = await tx.sql
      .select({ subject: accounts.accountId })
      .from(accounts)
      .where(and(eq(accounts.userId, tx.userId), eq(accounts.providerId, 'google')))
      .limit(1)
    const owner = google === undefined ? `user:${tx.userId}` : `google:${google.subject}`
    quotaOwners.set(tx.userId, owner)
    return owner
  }

  /**
   * Process-local singleflight map keyed by `singleflightKey(channelId, cacheKey)` so concurrent
   * requests (such as /summary and /videos arriving together) share one Google fetch instead of
   * duplicating calls. A caller joins only after its own RLS connection check succeeds.
   */
  const inFlight = new Map<string, Promise<FlightResult>>()

  /**
   * For each batch still running, the reads in flight when it began and those started since. Such a
   * read can end after the batch's cache lookup and before its wave, while the lookup is out or
   * the batch waits on its gate. The batch then finds it in neither place, and joins it from here
   * rather than ask Google again (stillstats#883).
   */
  const flightsOfBatches = new Set<Map<string, Promise<FlightResult>>>()

  function startFlight(flightKey: string, flight: Promise<FlightResult>): void {
    inFlight.set(flightKey, flight)
    for (const flights of flightsOfBatches) flights.set(flightKey, flight)
  }

  const clientsOf = (authority: GoogleAuthority): Clients => ({
    authority,
    rootUrls,
    callTimeoutMs,
  })

  /**
   * Makes one Google call and records its units, including when Google answers with an error. The
   * error comes back as a value, so the caller's transaction still commits the units. A call Google
   * never answered, such as a network failure, is an outage: it throws and records nothing.
   */
  async function spend<V>(
    tx: Scoped<'user' | 'channel'>,
    api: YouTubeApi,
    cost: number,
    call: () => Promise<V>,
  ): Promise<GoogleAnswer<V>> {
    let answer: GoogleAnswer<V>
    try {
      answer = { answered: true, value: await call() }
    } catch (error) {
      if (!answeredByGoogle(error)) throw error
      answer = errorAnswerOf(error)
    }
    await addQuotaUnits(tx, api, quotaDayOf(tx.now), cost)
    if (!answer.answered) {
      // Google's reason tells a quota or rate limit 403 from a permission one. The logger masks
      // the tokens, YouTube ids and numbers the message may carry, as with a revenue read's 403.
      logger.error(`The YouTube ${api} API answered a call with an error, ${reasonText(answer)}`, {
        status: answer.status,
      })
    }
    return answer
  }

  /**
   * `monetaryChannel`: the read needs the monetary scope, so a 403 is Google's answer for a channel
   * outside the YouTube Partner Program, every 6 hours of such a channel's reads. The 403 is logged
   * at warn with Google's reason and message, which the logger masks, and the channel's internal
   * id: no real 403 for such a channel has shown its reason yet (#119, W21), so the mapping may be
   * too wide.
   * Every other error Google answers is logged at error with the same reason text.
   *
   * Each call takes its units from `quota` before it goes, and one Google never answered gives them
   * back.
   */
  function callsWithin(
    quota: CallQuota,
    clients: Clients,
    monetaryChannel: string | undefined,
    googleTime: GoogleTime,
  ): GoogleCalls {
    const monetary = monetaryChannel !== undefined
    async function call<T>(api: YouTubeApi, cost: number, run: () => Promise<T>): Promise<T> {
      const reservation = await quota.reserve(api, cost)
      if (reservation !== 'granted') {
        throw new RefusedCall('quota_reserved', { userLimit: reservation === 'user_limit' })
      }
      let answer: GoogleAnswer<T>
      let unanswered = false
      const started = performance.now()
      try {
        answer = { answered: true, value: await run() }
      } catch (error) {
        if (!answeredByGoogle(error)) {
          unanswered = true
          // No status, as Google gave none, and no error: its message may carry the call's video ids.
          logger.error(`The YouTube ${api} API did not answer a call`)
          throw new RefusedCall('google_failed')
        }
        answer = errorAnswerOf(error)
      } finally {
        googleTime.ms += performance.now() - started
        if (unanswered) await quota.refund(api, cost)
      }
      const expectedStatus = monetary ? 403 : undefined
      if (!answer.answered && answer.status !== expectedStatus) {
        logger.error(
          `The YouTube ${api} API answered a call with an error, ${reasonText(answer)}`,
          { status: answer.status },
        )
      }
      if (!answer.answered) {
        if (monetary && answer.status === 403) {
          logger.warn(
            `The YouTube ${api} API answered a revenue read with a 403, ${reasonText(answer)}`,
            { channelId: monetaryChannel, status: answer.status },
          )
        }
        if (answer.status === 429) {
          throw new RefusedCall('rate_limited', { retryAfterSeconds: answer.retryAfterSeconds })
        }
        // The vault's check before the call refuses a read whose scope the connection lacks, so a
        // 403 to a revenue read is Google's answer for a channel outside the YouTube Partner Program.
        throw new RefusedCall(monetary && answer.status === 403 ? 'not_monetized' : 'google_failed')
      }
      return answer.value
    }
    return {
      data: (cost, run) => call('data', cost, () => run(dataApi(clients))),
      analytics: (run) => call('analytics', 1, () => run(analyticsApi(clients))),
      reporting: (run) => call('reporting', 1, () => run(reportingApi(clients))),
    }
  }

  /**
   * Calls whose units are reserved atomically in the caller's transaction, so worker reads and
   * pipelined multi-page reads share the exact same atomic `quota_usage` cap as `readManyScoped`.
   */
  function googleCalls(
    tx: Scoped<'user' | 'channel'>,
    clients: Clients,
    monetaryChannel: string | undefined,
    /** Adds the time inside each YouTube API call, a read's. Unset, the time is kept nowhere. */
    googleTime: GoogleTime = { ms: 0 },
  ): GoogleCalls {
    const quotaDay = quotaDayOf(tx.now)
    const quota: CallQuota = {
      reserve: (api, cost) => reserveQuota(tx, api, quotaDay, cost),
      refund: (api, cost) => refundQuota(tx, api, quotaDay, cost),
    }
    return callsWithin(quota, clients, monetaryChannel, googleTime)
  }

  const connectionRefusal: YouTubeGateway['connectionRefusal'] = async (tx, channelId, name) =>
    authorityRefusal(await vault.status(tx, channelId), catalogue[name].needs)

  /**
   * Ends a call that met an outage or a refusal as that refusal; any other error throws. A 429 is
   * google_failed here: only the Reporting API's lists and downloads answer it as rate_limited
   * (`onReportingApi`), since only a history download's job queues itself again after one.
   */
  function refusalOf(error: unknown): Exclude<RefusedCall['refusal'], RateLimited> {
    // A refresh of the connection's access token Google never answered is an outage too.
    if (error instanceof TokenEndpointUnansweredError) {
      logger.error("Google's token endpoint did not answer a call")
      return 'google_failed'
    }
    if (!(error instanceof RefusedCall)) throw error
    return error.refusal === 'rate_limited' ? 'google_failed' : error.refusal
  }

  /**
   * Runs Reporting API calls on the channel's Analytics grant. With no monetary scope and no daily
   * limit, a refused Reporting API call is a failure: it ends as google_failed, or as rate_limited
   * for Google's 429.
   */
  async function onReportingApi<T>(
    tx: Scoped<'user' | 'channel'>,
    channelId: string,
    run: (google: GoogleCalls) => Promise<T>,
  ): Promise<{ ok: true; value: T } | ReportingRefusal> {
    return vault
      .withAuthority(tx, channelId, reportingNeeds, (authority) =>
        run(googleCalls(tx, clientsOf(authority), undefined)),
      )
      .catch((error: unknown) => {
        refusalOf(error)
        if (error instanceof RefusedCall && error.refusal === 'rate_limited') {
          const retryAfterSeconds = error.rateLimit?.retryAfterSeconds
          return { ok: false as const, refusal: error.refusal, retryAfterSeconds }
        }
        return { ok: false as const, refusal: 'google_failed' as const }
      })
  }

  /**
   * A 429 to creating a reporting job ends as google_failed. A job queued again a minute later
   * would find nothing to download: Google's first report of a new job comes "within 48 hours of
   * the time that the job is created" (the Reporting API's reports guide, read 2026-11-23), and the
   * daily roster's run is no later than that.
   */
  function rateLimitFailed(refused: ReportingRefusal): {
    ok: false
    refusal: AuthorityRefusal | GoogleFailure
  } {
    return refused.refusal === 'rate_limited' ? { ok: false, refusal: 'google_failed' } : refused
  }

  /** A read itself: the connection check, then the cache, then Google. */
  async function readThrough<K extends keyof Reads>(
    tx: Scoped<'user' | 'channel'>,
    channelId: string,
    name: K,
    request: Reads[K]['request'],
    googleTime: GoogleTime,
  ): Promise<ReadResult<Reads[K]['value']>> {
    const definition = catalogue[name]
    // The connection first, so a revoked channel serves nothing, not even a cached value.
    const refusal = await connectionRefusal(tx, channelId, name)
    if (refusal) return { ok: false, refusal }

    const key = definition.cacheKey(request)
    const [cached] = await tx.sql
      .select({ payload: readCache.payload, fetchedAt: readCache.fetchedAt })
      .from(readCache)
      .where(
        and(
          eq(readCache.channelId, channelId),
          eq(readCache.key, key),
          gt(readCache.expiresAt, tx.now),
        ),
      )
    // A read on a caller's transaction cannot refresh in the background, so it waits on Google for
    // a value past its window.
    if (cached && !isPastWindow(definition, cached.fetchedAt, tx.now)) {
      const payload = cached.payload as CachedPayload<Reads[typeof name]['value']>
      if ('refusal' in payload) {
        return {
          ok: false,
          refusal: payload.refusal,
          fetchedAt: cached.fetchedAt,
          fromCache: true,
        }
      }
      return { ok: true, value: payload.value, fetchedAt: cached.fetchedAt, fromCache: true }
    }

    const monetary = definition.needs.includes(monetaryScope)
    // The units of every call made before a refused one stay recorded: the transaction commits.
    const called = await vault
      .withAuthority(tx, channelId, definition.needs, (authority) =>
        definition.fetch(
          googleCalls(tx, clientsOf(authority), monetary ? channelId : undefined, googleTime),
          request,
        ),
      )
      .catch((error: unknown) => ({ ok: false as const, refusal: refusalOf(error) }))
    if (!called.ok && called.refusal !== 'not_monetized') {
      return { ok: false, refusal: called.refusal }
    }

    // A channel outside the program keeps its refusal for the read's window, like an answer, and
    // the vault keeps its scope.
    const payload: CachedPayload<Reads[typeof name]['value']> = called.ok
      ? { value: called.value }
      : { refusal: 'not_monetized' }
    const entry = {
      payload,
      fetchedAt: tx.now,
      expiresAt: expiresAtOf(definition, payload, tx.now),
    }
    await tx.sql
      .insert(readCache)
      .values({ channelId, key, ...entry })
      .onConflictDoUpdate({ target: [readCache.channelId, readCache.key], set: entry })
    if (!called.ok) {
      return { ok: false, refusal: 'not_monetized', fetchedAt: tx.now, fromCache: false }
    }
    return { ok: true, value: called.value, fetchedAt: tx.now, fromCache: false }
  }

  /** Units a reservation took from a user's own share, less those it gave back. */
  interface UserUnits {
    owner: string
    api: YouTubeApi
    quotaDay: string
    units: number
  }

  /**
   * Runs a wave's reservation in a scope of its own. A user's share is counted in memory, where no
   * rollback undoes it, so a scope that fails gives back what its reservations `taken` hold.
   */
  async function reserveInScope<T>(
    runScope: RunScope,
    reserve: (tx: Scoped<'user' | 'channel'>, taken: UserUnits[]) => Promise<T>,
  ): Promise<T> {
    const taken: UserUnits[] = []
    try {
      return await runScope((tx) => reserve(tx, taken))
    } catch (error) {
      for (const { owner, api, quotaDay, units } of taken) {
        userQuota.refund(owner, api, quotaDay, units)
      }
      throw error
    }
  }

  /**
   * Reserves `cost` units of the user's own daily share first, in a user's scope, then of the shared
   * quota. Refused at the user's limit, the call goes no further and spends nothing shared, so one
   * user cannot spend the quota every creator shares (each user's limit is far below it).
   */
  async function reserveQuota(
    tx: Scoped<'user' | 'channel'>,
    api: YouTubeApi,
    quotaDay: string,
    cost: number,
    taken?: UserUnits[],
  ): Promise<QuotaReservation> {
    const owner = await quotaOwnerOf(tx, quotaDay)
    if (owner !== undefined && userQuota.reserve(owner, api, quotaDay, cost, false) < cost) {
      logger.warn(`Refused a YouTube ${api} API call at a user's daily limit`, { quotaDay })
      return 'user_limit'
    }
    let reserved: boolean
    try {
      reserved = await reserveSharedQuota(tx, api, quotaDay, cost)
    } catch (error) {
      if (owner !== undefined) userQuota.refund(owner, api, quotaDay, cost)
      throw error
    }
    if (!reserved) {
      if (owner !== undefined) userQuota.refund(owner, api, quotaDay, cost)
      return 'shared_limit'
    }
    if (owner !== undefined) taken?.push({ owner, api, quotaDay, units: cost })
    return 'granted'
  }

  /**
   * Like `reserveQuota` for a wave: grants up to `want` of the user's own share in a user's scope,
   * then up to that of the shared quota, and gives the user back what the shared quota did not
   * grant.
   */
  async function reserveUpTo(
    tx: Scoped<'user' | 'channel'>,
    api: 'data' | 'analytics',
    quotaDay: string,
    want: number,
    taken?: UserUnits[],
  ): Promise<number> {
    const owner = await quotaOwnerOf(tx, quotaDay)
    if (owner === undefined) return reserveSharedUpTo(tx, api, quotaDay, want)
    const userGrant = userQuota.reserve(owner, api, quotaDay, want, true)
    if (userGrant < want) {
      logger.warn(`Limited a YouTube ${api} API wave at a user's daily limit`, { quotaDay })
    }
    if (userGrant === 0) return 0
    let grant: number
    try {
      grant = await reserveSharedUpTo(tx, api, quotaDay, userGrant)
    } catch (error) {
      userQuota.refund(owner, api, quotaDay, userGrant)
      throw error
    }
    userQuota.refund(owner, api, quotaDay, userGrant - grant)
    if (grant > 0) taken?.push({ owner, api, quotaDay, units: grant })
    return grant
  }

  /**
   * Adds units to the day's count, and says whether it did. With a `limit`, a count that would pass
   * it is left as it is, but a day's first units are counted whatever the limit, so the caller
   * checks them against it first.
   */
  async function addQuotaUnits(
    tx: Scoped<'user' | 'channel'>,
    api: YouTubeApi,
    quotaDay: string,
    units: number,
    limit?: number,
  ): Promise<boolean> {
    const added = await tx.sql
      .insert(quotaUsage)
      .values({ api, quotaDay, units })
      .onConflictDoUpdate({
        target: [quotaUsage.api, quotaUsage.quotaDay],
        set: { units: sql`${quotaUsage.units} + excluded.units` },
        ...(limit === undefined
          ? {}
          : { setWhere: sql`${quotaUsage.units} + excluded.units <= ${limit}` }),
      })
      .returning({ units: quotaUsage.units })
    return added.length > 0
  }

  /**
   * Atomically reserves `cost` usable units in Postgres `quota_usage`, so concurrent API replicas
   * (`readManyScoped` in short transactions) and the worker (`gateway.read` / `existingVideos`
   * inside their channel scopes) share one authoritative counter. Precedent: `spend` above.
   */
  async function reserveSharedQuota(
    tx: Scoped<'user' | 'channel'>,
    api: YouTubeApi,
    quotaDay: string,
    cost: number,
  ): Promise<boolean> {
    const dailyLimit = dailyLimits[api]
    if (dailyLimit === undefined) {
      await addQuotaUnits(tx, api, quotaDay, cost)
      return true
    }
    const limit = dailyLimit * (1 - reservedShare)
    if (cost <= limit && (await addQuotaUnits(tx, api, quotaDay, cost, limit))) return true
    const [used] = await tx.sql
      .select({ units: quotaUsage.units })
      .from(quotaUsage)
      .where(and(eq(quotaUsage.api, api), eq(quotaUsage.quotaDay, quotaDay)))
    logger.warn(`Refused a YouTube ${api} API call to keep its reserved quota`, {
      quotaDay,
      unitsSpent: used?.units ?? 0,
      unitsUsable: limit,
    })
    return false
  }

  /**
   * Atomically reserves up to `want` usable units in Postgres `quota_usage` for a wave in one
   * short transaction before Google HTTP calls begin. Unused or unanswered units are refunded in
   * the post-wave flush. A failed refund leaves up to one wave's unspent units counted, and a
   * process crash up to those of every wave in flight, until the Pacific quota day rolls over (a
   * conservative over-count, not reconciled automatically).
   */
  async function reserveSharedUpTo(
    tx: Scoped<'user' | 'channel'>,
    api: 'data' | 'analytics',
    quotaDay: string,
    want: number,
  ): Promise<number> {
    if (want <= 0) return 0
    const limit = dailyLimits[api] * (1 - reservedShare)
    if (want <= limit && (await addQuotaUnits(tx, api, quotaDay, want, limit))) return want
    // Near the 90% boundary: grant only the remaining usable units, from a count no other scope can
    // change. The refused upsert above already holds the row's lock ("all rows will be locked when
    // the ON CONFLICT DO UPDATE action is taken", Postgres' INSERT page), and FOR UPDATE takes it
    // for a wave larger than the limit, which skips the upsert.
    const [existing] = await tx.sql
      .select({ units: quotaUsage.units })
      .from(quotaUsage)
      .where(and(eq(quotaUsage.api, api), eq(quotaUsage.quotaDay, quotaDay)))
      .for('update')
    const current = existing?.units ?? 0
    const grant = Math.min(want, Math.max(0, limit - current))
    if (grant <= 0) return 0
    await addQuotaUnits(tx, api, quotaDay, grant)
    return grant
  }

  /** Refunds an unanswered call's units, the user's and the shared, so it records zero quota. */
  async function refundQuota(
    tx: Scoped<'user' | 'channel'>,
    api: YouTubeApi,
    quotaDay: string,
    refund: number,
  ): Promise<void> {
    if (refund <= 0) return
    const owner = await quotaOwnerOf(tx, quotaDay)
    if (owner !== undefined) userQuota.refund(owner, api, quotaDay, refund)
    await refundSharedQuota(tx, api, quotaDay, refund)
  }

  /** Refunds the shared quota's units alone, which a rollback of `tx` undoes. */
  async function refundSharedQuota(
    tx: Scoped<'user' | 'channel'>,
    api: YouTubeApi,
    quotaDay: string,
    refund: number,
  ): Promise<void> {
    const [updated] = await tx.sql
      .update(quotaUsage)
      .set({ units: sql`GREATEST(0, ${quotaUsage.units} - ${refund})` })
      .where(and(eq(quotaUsage.api, api), eq(quotaUsage.quotaDay, quotaDay)))
      .returning({ units: quotaUsage.units })
    if (updated && updated.units === 0) {
      await tx.sql
        .delete(quotaUsage)
        .where(
          and(eq(quotaUsage.api, api), eq(quotaUsage.quotaDay, quotaDay), eq(quotaUsage.units, 0)),
        )
    }
  }

  interface WaveQuota {
    quotaDay: string
    budget: Map<YouTubeApi, number>
    refunds: Map<YouTubeApi, number>
    runScope: RunScope
  }

  /**
   * Like `googleCalls`, consuming units pre-reserved atomically in Postgres for this wave (and
   * reserving extra units atomically for multi-page reads such as `uploads`), refunding any
   * unanswered call in the post-wave scope — keeping zero Postgres transaction open during Google
   * HTTP requests.
   */
  function waveGoogleCalls(
    clients: Clients,
    monetaryChannel: string | undefined,
    googleTime: GoogleTime,
    waveQuota: WaveQuota,
  ): GoogleCalls {
    const quota: CallQuota = {
      async reserve(api, cost) {
        const available = waveQuota.budget.get(api) ?? 0
        if (available >= cost) {
          waveQuota.budget.set(api, available - cost)
          return 'granted'
        }
        return reserveInScope(waveQuota.runScope, (tx, taken) =>
          reserveQuota(tx, api, waveQuota.quotaDay, cost, taken),
        )
      },
      refund(api, cost) {
        waveQuota.refunds.set(api, (waveQuota.refunds.get(api) ?? 0) + cost)
      },
    }
    return callsWithin(quota, clients, monetaryChannel, googleTime)
  }

  /** The reads `readManyScoped` started in the background, each until it ends. */
  const refreshes = new Set<Promise<void>>()

  /**
   * Follows a read in the background to its end. The caller's answer is already out, so a refusal
   * is logged with `refused`, an error is logged and reported with `failed`, and neither rejects.
   */
  function followInBackground(
    channelId: string,
    items: readonly ScopedReadItem[],
    read: Promise<Iterable<ReadResult<AnyReadValue>>>,
    { refused, failed }: { refused: string; failed: string },
  ): void {
    const reads = items.map(({ name }) => name).join(',')
    const background: Promise<void> = read
      .then(
        (results) => {
          for (const result of results) {
            if (result.ok || result.refusal === 'not_monetized') continue
            logger.warn(`${refused}, ${result.refusal}`, { channelId, reads })
          }
        },
        (error: unknown) => {
          logger.error(failed, { channelId, reads }, error)
          reporter?.report({ message: failed, error, context: { channelId, reads } })
        },
      )
      .finally(() => refreshes.delete(background))
    refreshes.add(background)
  }

  /**
   * Reads again, in the background, each item a read answered from a value past its cache window.
   * An item whose read is already in flight is left to it, and refreshes that start together join
   * one flight in `runWave`, so Google is asked once. The next read past the window tries again
   * after a failed one.
   */
  function refreshInBackground(runScope: RunScope, channelId: string, items: ScopedReadItem[]) {
    const due = items.filter(
      ({ name, request }) =>
        !inFlight.has(singleflightKey(channelId, catalogue[name].cacheKey(request as never))),
    )
    if (due.length === 0) return
    followInBackground(
      channelId,
      due,
      readManyThrough(runScope, channelId, due, undefined, 'refresh'),
      {
        refused: 'A read past its cache window was not refreshed',
        failed: 'A read past its cache window failed to refresh',
      },
    )
  }

  async function readManyScoped<
    Items extends readonly ScopedReadItem[],
    Deferred extends keyof Reads = never,
  >(
    runScope: RunScope,
    channelId: string,
    items: Items,
    options?: ReadManyOptions<Deferred>,
  ): Promise<ReadManyResults<Items, Deferred>> {
    return readManyThrough(runScope, channelId, items, options, 'answer')
  }

  /**
   * `answer`: a read for a caller, which answers a value past its window while one is kept, and
   * refreshes it in the background. `refresh`: that background read, which goes to Google for a
   * value past its window and tells `onRead` nothing, since it belongs to no caller's request.
   * `join`: a read for a caller that starts nothing (`joinScoped`), so a miss that no running read
   * covers leaves its place in the results empty.
   */
  async function readManyThrough<
    Items extends readonly ScopedReadItem[],
    Deferred extends keyof Reads = never,
  >(
    runScope: RunScope,
    channelId: string,
    items: Items,
    options: ReadManyOptions<Deferred> | undefined,
    mode: 'answer' | 'refresh' | 'join',
  ): Promise<ReadManyResults<Items, Deferred>> {
    const flights = new Map(inFlight)
    flightsOfBatches.add(flights)
    try {
      return await runBatch(runScope, channelId, items, options, mode, flights)
    } finally {
      flightsOfBatches.delete(flights)
    }
  }

  /** `readManyThrough`'s work, with the reads this batch may join (`flightsOfBatches`). */
  async function runBatch<
    Items extends readonly ScopedReadItem[],
    Deferred extends keyof Reads = never,
  >(
    runScope: RunScope,
    channelId: string,
    items: Items,
    options: ReadManyOptions<Deferred> | undefined,
    mode: 'answer' | 'refresh' | 'join',
    flights: ReadonlyMap<string, Promise<FlightResult>>,
  ): Promise<ReadManyResults<Items, Deferred>> {
    type AnyResult = ReadResult<AnyReadValue>
    type MissEntry = [string, { item: ScopedReadItem; indices: number[] }]
    const results = new Array<AnyResult | PendingRead>(items.length)
    if (items.length === 0) return results as ReadManyResults<Items, Deferred>

    const timings = new Array<ReadTiming | undefined>(items.length)
    const keys = items.map(({ name, request }) => catalogue[name].cacheKey(request as never))

    // Step 1: Single short DB transaction to verify the channel connection ONCE and fetch every
    // cached entry in ONE SQL query.
    const cacheLookupStarted = performance.now()
    const cacheLookup = await runScope(async (tx) => {
      const status = await vault.status(tx, channelId)
      const refusals = items.map(({ name }) => authorityRefusal(status, catalogue[name].needs))
      const lookupKeys = [...new Set(keys.filter((_, index) => refusals[index] === undefined))]
      const cachedRows =
        lookupKeys.length === 0
          ? []
          : await tx.sql
              .select({
                key: readCache.key,
                payload: readCache.payload,
                fetchedAt: readCache.fetchedAt,
              })
              .from(readCache)
              .where(
                and(
                  eq(readCache.channelId, channelId),
                  inArray(readCache.key, lookupKeys),
                  gt(readCache.expiresAt, tx.now),
                ),
              )
      const cachedByKey = new Map(cachedRows.map((row) => [row.key, row]))
      return { refusals, cachedByKey, now: tx.now }
    })
    const perItemDbMs = (performance.now() - cacheLookupStarted) / items.length

    const probeGroup = options?.probeMissGroup
    let cachedProbeRefusal: AnyResult | undefined
    const staleByKey = new Map<string, ScopedReadItem>()
    const missesByKey = new Map<string, { item: ScopedReadItem; indices: number[] }>()
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const key = keys[i]
      if (!item || key === undefined) continue
      const refusal = cacheLookup.refusals[i]
      if (refusal) {
        const result: AnyResult = { ok: false, refusal }
        results[i] = result
        timings[i] = { name: item.name, cache: 'miss', googleMs: 0, databaseMs: perItemDbMs }
        if (probeGroup?.has(item.name) && !cachedProbeRefusal) cachedProbeRefusal = result
        continue
      }
      const cached = cacheLookup.cachedByKey.get(key)
      const stale =
        cached !== undefined &&
        isPastWindow(catalogue[item.name], cached.fetchedAt, cacheLookup.now)
      if (cached && (!stale || mode !== 'refresh')) {
        if (stale && mode === 'answer') staleByKey.set(key, item)
        const payload = cached.payload as CachedPayload<Reads[typeof item.name]['value']>
        const result: AnyResult =
          'refusal' in payload
            ? {
                ok: false,
                refusal: payload.refusal,
                fetchedAt: cached.fetchedAt,
                fromCache: true,
              }
            : {
                ok: true,
                value: payload.value,
                fetchedAt: cached.fetchedAt,
                fromCache: true,
              }
        results[i] = result
        timings[i] = {
          name: item.name,
          cache: stale ? 'stale' : 'hit',
          googleMs: 0,
          databaseMs: perItemDbMs,
        }
        if (probeGroup?.has(item.name) && !result.ok && !cachedProbeRefusal) {
          cachedProbeRefusal = result
        }
        continue
      }
      const group = missesByKey.get(key)
      if (group) group.indices.push(i)
      else missesByKey.set(key, { item, indices: [i] })
    }

    // If any item in `probeMissGroup` already resolved to a refusal from the cache lookup (such as
    // a cached `not_monetized` or `consent_missing`), short-circuit remaining misses in that group
    // without calling Google.
    if (probeGroup && cachedProbeRefusal) {
      for (const [key, { item, indices }] of [...missesByKey.entries()]) {
        if (probeGroup.has(item.name)) {
          for (const index of indices) results[index] = cachedProbeRefusal
          missesByKey.delete(key)
        }
      }
    }

    /**
     * Runs one wave of distinct cache misses: joins any already in-flight singleflight reads,
     * pre-reserves quota atomically in Postgres once for newly owned reads, executes Google calls
     * concurrently with zero open Postgres transactions, and flushes refunds and cache writes in a
     * single post-wave DB transaction. If a leader fails, hits its own user limit, or loses caller
     * authority mid-flight, waiting followers retry and coalesce onto one new leader instead of
     * inheriting the leader's failure or duplicating the Google call.
     */
    async function runWave(
      waveEntries: MissEntry[],
      retries = 0,
      seenFlights = new Set<Promise<FlightResult>>(),
    ): Promise<Map<string, AnyResult>> {
      const waveResults = new Map<string, AnyResult>()
      if (waveEntries.length === 0) return waveResults
      const allowCoalesce = retries < maxCoalescedRetries

      const joined: { entry: MissEntry; flight: Promise<FlightResult> }[] = []
      const owned: {
        entry: MissEntry
        flightKey: string
        resolve: (value: FlightResult) => void
        promise: Promise<FlightResult>
      }[] = []

      for (const entry of waveEntries) {
        const flightKey = singleflightKey(channelId, entry[0])
        const existing = allowCoalesce
          ? (inFlight.get(flightKey) ?? flights.get(flightKey))
          : undefined
        if (existing && !seenFlights.has(existing)) {
          seenFlights.add(existing)
          joined.push({ entry, flight: existing })
        } else if (mode !== 'join') {
          let resolve!: (value: FlightResult) => void
          const promise = new Promise<FlightResult>((res) => {
            resolve = res
          })
          if (allowCoalesce) startFlight(flightKey, promise)
          owned.push({ entry, flightKey, resolve, promise })
        }
      }

      const retryFromJoined: MissEntry[] = []
      const runJoined = Promise.all(
        joined.map(async ({ entry, flight }) => {
          const settled = await flight
          if (settled.retry) {
            retryFromJoined.push(entry)
            return
          }
          const [key, { indices }] = entry
          waveResults.set(key, settled.result)
          for (const index of indices) {
            const indexedItem = items[index]
            results[index] = settled.result
            if (indexedItem) {
              timings[index] = {
                name: indexedItem.name,
                cache: 'miss',
                googleMs: settled.googleMs,
                databaseMs: perItemDbMs,
              }
            }
          }
        }),
      )

      const runOwned = (async () => {
        if (owned.length === 0) return
        let waveDbMs = 0
        const timedRunScope: RunScope = async (work) => {
          const started = performance.now()
          try {
            return await runScope(work)
          } finally {
            waveDbMs += performance.now() - started
          }
        }

        // Only require scopes that EVERY owned item needs at the wave authority boundary so a
        // mid-flight revenue consent revocation never refuses non-revenue reads in the same wave.
        const everyOwnedNeedsMonetary = owned.every(({ entry }) =>
          catalogue[entry[1].item.name].needs.includes(monetaryScope),
        )
        const baseNeeds = [
          ...new Set(
            owned.flatMap(({ entry }) =>
              catalogue[entry[1].item.name].needs.filter(
                (scope) => everyOwnedNeedsMonetary || scope !== monetaryScope,
              ),
            ),
          ),
        ]
        const waveBudget = new Map<YouTubeApi, number>()
        const waveRefunds = new Map<YouTubeApi, number>()
        let quotaDay = ''
        let quotaOwner: string | undefined
        let userRefunded = false
        let refundsFlushed = false

        interface OwnedOutcome {
          item: (typeof owned)[number]
          googleMs: number
          outcome:
            | {
                cacheable: true
                payload: CachedPayload<AnyReadValue>
                ok: true
                value: AnyReadValue
              }
            | {
                cacheable: true
                payload: CachedPayload<AnyReadValue>
                ok: false
                refusal: NotMonetized
              }
            | {
                cacheable: false
                refusal: Exclude<ReadRefusal, NotMonetized>
                userLimit?: boolean
              }
        }

        const pendingRefunds = (): [YouTubeApi, number][] => {
          const totals = new Map<YouTubeApi, number>()
          for (const [api, left] of waveBudget) {
            if (left > 0) totals.set(api, (totals.get(api) ?? 0) + left)
          }
          for (const [api, back] of waveRefunds) {
            if (back > 0) totals.set(api, (totals.get(api) ?? 0) + back)
          }
          return quotaRowOrder.flatMap((api): [YouTubeApi, number][] => {
            const units = totals.get(api)
            return units === undefined ? [] : [[api, units]]
          })
        }

        /**
         * Gives the user back their share of the wave's unspent units, once: it is counted in
         * memory, so a refund of the shared quota that rolls back and runs again leaves it alone.
         */
        const refundUserOnce = (refunds: [YouTubeApi, number][]) => {
          if (userRefunded || quotaOwner === undefined) return
          userRefunded = true
          for (const [api, units] of refunds) userQuota.refund(quotaOwner, api, quotaDay, units)
        }

        try {
          let outcomes: OwnedOutcome[]
          const authorized = await vault
            .withScopedAuthority(timedRunScope, channelId, baseNeeds, async (authority) => {
              const pre = await reserveInScope(timedRunScope, async (tx, taken) => {
                const status = everyOwnedNeedsMonetary ? null : await vault.status(tx, channelId)
                const itemRefusals = owned.map(({ entry }) =>
                  status
                    ? authorityRefusal(status, catalogue[entry[1].item.name].needs)
                    : undefined,
                )
                const day = quotaDayOf(tx.now)
                let dataWant = 0
                let analyticsWant = 0
                for (let i = 0; i < owned.length; i++) {
                  if (itemRefusals[i]) continue
                  const name = owned[i]?.entry[1].item.name
                  if (!name) continue
                  if (dataApiReads.has(name)) dataWant += 1
                  else analyticsWant += 1
                }
                const dataGrant = await reserveUpTo(tx, 'data', day, dataWant, taken)
                const analyticsGrant = await reserveUpTo(tx, 'analytics', day, analyticsWant, taken)
                const owner = await quotaOwnerOf(tx, day)
                return { day, owner, itemRefusals, dataGrant, analyticsGrant }
              })
              quotaDay = pre.day
              quotaOwner = pre.owner
              if (pre.dataGrant > 0) waveBudget.set('data', pre.dataGrant)
              if (pre.analyticsGrant > 0) waveBudget.set('analytics', pre.analyticsGrant)
              const waveQuota: WaveQuota = {
                quotaDay: pre.day,
                budget: waveBudget,
                refunds: waveRefunds,
                runScope: timedRunScope,
              }
              const clients = clientsOf(authority)
              return mapBounded(
                owned.map((item, idx) => ({ item, refusal: pre.itemRefusals[idx] })),
                maxConcurrentReads,
                async ({ item: ownedItem, refusal: lateRefusal }): Promise<OwnedOutcome> => {
                  if (lateRefusal) {
                    return {
                      item: ownedItem,
                      googleMs: 0,
                      outcome: { cacheable: false, refusal: lateRefusal },
                    }
                  }
                  const { item } = ownedItem.entry[1]
                  const definition = catalogue[item.name]
                  const monetary = definition.needs.includes(monetaryScope)
                  const googleTime: GoogleTime = { ms: 0 }
                  try {
                    const value = await definition.fetch(
                      waveGoogleCalls(
                        clients,
                        monetary ? channelId : undefined,
                        googleTime,
                        waveQuota,
                      ),
                      item.request as never,
                    )
                    return {
                      item: ownedItem,
                      googleMs: googleTime.ms,
                      outcome: { cacheable: true, payload: { value }, ok: true, value },
                    }
                  } catch (error) {
                    const refusal = refusalOf(error)
                    if (refusal === 'not_monetized') {
                      return {
                        item: ownedItem,
                        googleMs: googleTime.ms,
                        outcome: {
                          cacheable: true,
                          payload: { refusal: 'not_monetized' },
                          ok: false,
                          refusal: 'not_monetized',
                        },
                      }
                    }
                    return {
                      item: ownedItem,
                      googleMs: googleTime.ms,
                      outcome: {
                        cacheable: false,
                        refusal,
                        userLimit: error instanceof RefusedCall && error.userLimit,
                      },
                    }
                  }
                },
              )
            })
            .catch((error: unknown) => {
              const refusal = refusalOf(error)
              return {
                ok: false as const,
                refusal: refusal === 'not_monetized' ? ('google_failed' as const) : refusal,
              }
            })

          if (!authorized.ok) {
            outcomes = owned.map((ownedItem) => ({
              item: ownedItem,
              googleMs: 0,
              outcome: { cacheable: false, refusal: authorized.refusal },
            }))
          } else {
            outcomes = authorized.value
          }

          const cacheWrites = outcomes.filter(
            (entry): entry is OwnedOutcome & { outcome: { cacheable: true } } =>
              entry.outcome.cacheable,
          )
          const refunds = pendingRefunds()
          refundUserOnce(refunds)
          let fetchedAt = new Date(0)
          if (refunds.length > 0 || cacheWrites.length > 0) {
            fetchedAt = await timedRunScope(async (tx) => {
              for (const [api, amount] of refunds) {
                await refundSharedQuota(tx, api, quotaDay, amount)
              }
              for (const { item: ownedItem, outcome } of cacheWrites) {
                const [key, { item }] = ownedItem.entry
                const definition = catalogue[item.name]
                const entry = {
                  payload: outcome.payload,
                  fetchedAt: tx.now,
                  expiresAt: expiresAtOf(definition, outcome.payload, tx.now),
                }
                await tx.sql
                  .insert(readCache)
                  .values({ channelId, key, ...entry })
                  .onConflictDoUpdate({
                    target: [readCache.channelId, readCache.key],
                    set: entry,
                  })
              }
              return tx.now
            })
            refundsFlushed = true
          }

          const perOwnedDbMs = perItemDbMs + waveDbMs / owned.length
          for (const ownedItem of owned) {
            if (inFlight.get(ownedItem.flightKey) === ownedItem.promise) {
              inFlight.delete(ownedItem.flightKey)
            }
          }
          for (const { item: ownedItem, googleMs, outcome } of outcomes) {
            const [key, { indices }] = ownedItem.entry
            const result: AnyResult = outcome.cacheable
              ? outcome.ok
                ? { ok: true, value: outcome.value, fetchedAt, fromCache: false }
                : { ok: false, refusal: 'not_monetized', fetchedAt, fromCache: false }
              : { ok: false, refusal: outcome.refusal }
            waveResults.set(key, result)
            for (const index of indices) {
              const indexedItem = items[index]
              results[index] = result
              if (indexedItem) {
                timings[index] = {
                  name: indexedItem.name,
                  cache: 'miss',
                  googleMs,
                  databaseMs: perOwnedDbMs,
                }
              }
            }
            const callerScopedRefusal =
              (!result.ok &&
                (result.refusal === 'not_connected' || result.refusal === 'consent_missing')) ||
              (!outcome.cacheable && outcome.userLimit === true)
            ownedItem.resolve(
              callerScopedRefusal ? { retry: true } : { retry: false, result, googleMs },
            )
          }
        } catch (error) {
          for (const ownedItem of owned) {
            if (inFlight.get(ownedItem.flightKey) === ownedItem.promise) {
              inFlight.delete(ownedItem.flightKey)
            }
          }
          if (!refundsFlushed && quotaDay) {
            const refunds = pendingRefunds()
            refundUserOnce(refunds)
            if (refunds.length > 0) {
              await runScope(async (tx) => {
                for (const [api, amount] of refunds) {
                  await refundSharedQuota(tx, api, quotaDay, amount)
                }
              }).catch((refundError: unknown) => {
                logger.warn('Could not refund pre-reserved YouTube quota after a wave error', {
                  quotaDay,
                })
                reporter?.report({
                  message: 'Could not refund pre-reserved YouTube quota after a wave error',
                  error: refundError,
                  context: { quotaDay },
                })
              })
            }
          }
          for (const ownedItem of owned) ownedItem.resolve({ retry: true })
          throw error
        }
      })()

      await Promise.all([runJoined, runOwned])
      if (retryFromJoined.length > 0) {
        const retried = await runWave(retryFromJoined, retries + 1, seenFlights)
        for (const [key, value] of retried) waveResults.set(key, value)
      }
      return waveResults
    }

    /**
     * Runs `entries` as a primary wave with the first miss of `probeMissGroup` in it, then the
     * group's other misses once that probe has passed, or answers them with its refusal. With a
     * probe result from earlier waves (`probed`), the group's misses follow it instead of probing
     * again. Returns the probe's result, if any probe has run.
     */
    async function runProbedWaves(
      entries: MissEntry[],
      probed: AnyResult | undefined,
    ): Promise<AnyResult | undefined> {
      const primaryWave: MissEntry[] = []
      const deferredProbe: MissEntry[] = []
      let probeEntry: MissEntry | null = null
      for (const entry of entries) {
        const [, { indices, item }] = entry
        if (!probeGroup?.has(item.name) || probed?.ok) {
          primaryWave.push(entry)
        } else if (probed) {
          for (const index of indices) results[index] = probed
        } else if (!probeEntry) {
          probeEntry = entry
          primaryWave.push(entry)
        } else {
          deferredProbe.push(entry)
        }
      }

      const primaryMap = await runWave(primaryWave)
      const probeResult = probed ?? (probeEntry ? primaryMap.get(probeEntry[0]) : undefined)
      if (deferredProbe.length > 0 && probeResult) {
        if (probeResult.ok) {
          await runWave(deferredProbe)
        } else {
          for (const [, { indices }] of deferredProbe) {
            for (const index of indices) results[index] = probeResult
          }
        }
      }
      return probeResult
    }

    // Step 2: Run cache misses in waves (gate -> primary + first probe -> deferred probes, then
    // the optional misses the same way from what quota is left).
    let gatedOut = false
    if (missesByKey.size > 0) {
      const missEntries = [...missesByKey.entries()]
      const gateName = options?.gateMiss
      let gateEntry: MissEntry | null = null
      const rest: MissEntry[] = []
      for (const entry of missEntries) {
        if (gateName && !gateEntry && entry[1].item.name === gateName) {
          gateEntry = entry
        } else {
          rest.push(entry)
        }
      }

      if (gateEntry) {
        const gateMap = await runWave([gateEntry])
        const gateResult = gateMap.get(gateEntry[0])
        if (gateResult && !gateResult.ok) {
          gatedOut = true
          for (const [, { indices }] of rest) {
            for (const index of indices) results[index] = gateResult
          }
        }
      }

      const deferMisses: ReadonlySet<keyof Reads> | undefined = options?.deferMisses
      const deferred = gatedOut ? [] : rest.filter(([, { item }]) => deferMisses?.has(item.name))
      if (deferred.length > 0) {
        for (const [, { indices }] of deferred) {
          for (const index of indices) results[index] = { ok: false, pending: true }
        }
        // `runWave` puts each read in `inFlight` before it returns, so any later read joins it. With
        // no indices it leaves this batch's results and timings alone, which are out by the time it
        // ends.
        followInBackground(
          channelId,
          deferred.map(([, { item }]) => item),
          runWave(deferred.map(([key, { item }]) => [key, { item, indices: [] }])).then((read) =>
            read.values(),
          ),
          {
            refused: 'A read no answer waited on was refused',
            failed: 'A read no answer waited on failed',
          },
        )
      }

      const waited = rest.filter((entry) => !deferred.includes(entry))
      if (!gatedOut && waited.length > 0) {
        const optional = options?.optionalMisses
        const required = waited.filter(([, { item }]) => !optional?.has(item.name))
        const optionalRest = waited.filter(([, { item }]) => optional?.has(item.name))
        const probed = await runProbedWaves(required, undefined)
        if (optionalRest.length > 0) await runProbedWaves(optionalRest, probed)
      }
    }

    // Emit timings in deterministic input order so cold and warm reads always match.
    if (mode !== 'refresh') {
      for (const timing of timings) {
        if (timing) onRead?.(timing)
      }
    }
    if (!gatedOut && staleByKey.size > 0) {
      refreshInBackground(runScope, channelId, [...staleByKey.values()])
    }

    return results as ReadManyResults<Items, Deferred>
  }

  return {
    async identifyGrant(tx, grant) {
      let unanswered = false
      const identified = await vault
        .withAuthority(tx, grant, ['youtube.readonly'], (authority) =>
          // channels.list costs one unit, from Google's quota calculator, checked 2026-10-04.
          spend(tx, 'data', 1, async () => {
            const response = await dataApi(clientsOf(authority))
              .channels.list({ part: ['id'], mine: true })
              .catch((error: unknown) => {
                unanswered = !answeredByGoogle(error)
                throw error
              })
            return response.data.items?.[0]?.id
          }),
        )
        .catch((error: unknown) => {
          // An outage ends the connect on the google_failed landing, not the API's error handler.
          if (!unanswered) throw error
          // No status, as Google gave none, and no error: its message may carry identifiers.
          logger.error('The YouTube data API did not answer a call')
          return undefined
        })
      if (!identified) return { ok: false, refusal: 'google_failed' }
      if (!identified.ok) return identified
      const answer = identified.value
      if (!answer.answered) return { ok: false, refusal: 'google_failed' }
      const youtubeChannelId = answer.value
      if (!youtubeChannelId) return { ok: false, refusal: 'no_channel' }
      return { ok: true, grant: { grant, youtubeChannelId } }
    },

    connectionRefusal,

    async readCached(tx, channelIds, name, request) {
      const results = new Map<string, Reads[typeof name]['value']>()
      if (channelIds.length === 0) return results
      const definition = catalogue[name]
      const key = definition.cacheKey(request)
      const activeIds: string[] = []
      for (const channelId of channelIds) {
        const refusal = await connectionRefusal(tx, channelId, name)
        if (!refusal) activeIds.push(channelId)
      }
      if (activeIds.length === 0) return results
      const rows = await tx.sql
        .select({ channelId: readCache.channelId, payload: readCache.payload })
        .from(readCache)
        .where(
          and(
            inArray(readCache.channelId, activeIds),
            eq(readCache.key, key),
            gt(readCache.expiresAt, tx.now),
          ),
        )
      for (const row of rows) {
        const payload = row.payload as CachedPayload<Reads[typeof name]['value']>
        if ('value' in payload) results.set(row.channelId, payload.value)
      }
      return results
    },

    async read(tx, channelId, name, request) {
      const started = performance.now()
      const googleTime: GoogleTime = { ms: 0 }
      let fromCache = false
      try {
        const result = await readThrough(tx, channelId, name, request, googleTime)
        fromCache = 'fromCache' in result && result.fromCache
        return result
      } finally {
        const googleMs = googleTime.ms
        onRead?.({
          name,
          cache: fromCache ? 'hit' : 'miss',
          googleMs,
          databaseMs: Math.max(0, performance.now() - started - googleMs),
        })
      }
    },

    async readScoped(runScope, channelId, name, request) {
      const [result] = await readManyScoped(runScope, channelId, [{ name, request }] as const)
      return result
    },

    readManyScoped,

    async joinScoped(runScope, channelId, name, request) {
      const items = [{ name, request }] as const
      const [result] = await readManyThrough(runScope, channelId, items, undefined, 'join')
      return result ?? null
    },

    async refreshesSettled() {
      while (refreshes.size > 0) await Promise.all(refreshes)
    },

    async ensureReportingJob(tx, channelId) {
      const [stored] = await tx.sql
        .select({ jobId: reportingJobs.jobId })
        .from(reportingJobs)
        .where(eq(reportingJobs.channelId, channelId))
      if (stored) return { ok: true, created: false }

      const called = await onReportingApi(tx, channelId, reachJobAtGoogle)
      if (!called.ok) return rateLimitFailed(called)
      const { job, created } = called.value
      if (!job) {
        logger.error('The YouTube reporting API answered a job without its id or creation time')
        return { ok: false, refusal: 'google_failed' }
      }
      await tx.sql.insert(reportingJobs).values({ channelId, ...job })
      return { ok: true, created }
    },

    async listReachReports(tx, channelId, createdAfter) {
      const [stored] = await tx.sql
        .select({ jobId: reportingJobs.jobId })
        .from(reportingJobs)
        .where(eq(reportingJobs.channelId, channelId))
      if (!stored) return { ok: false, refusal: 'no_reporting_job' }
      const called = await onReportingApi(tx, channelId, (google) =>
        reachReportsAtGoogle(google, stored.jobId, createdAfter),
      )
      if (!called.ok) return called
      if (!called.value) {
        logger.error('The YouTube reporting API answered a report without its id, times or URL')
        return { ok: false, refusal: 'google_failed' }
      }
      return { ok: true, reports: called.value }
    },

    async downloadReachReport(tx, channelId, report) {
      const resourceName = mediaResourceOf(report.downloadUrl, rootUrls.reporting)
      if (resourceName === undefined) {
        logger.error('The YouTube reporting API answered a download URL off its own root')
        return { ok: false, refusal: 'google_failed' }
      }
      const called = await onReportingApi(tx, channelId, (google) =>
        google.reporting((api) =>
          api.media.download({ resourceName, alt: 'media' }, { responseType: 'text' }),
        ),
      )
      if (!called.ok) return called
      try {
        return { ok: true, rows: reachRowsOf(String(called.value.data)) }
      } catch (error) {
        // Logged as written: each refusal of `reachRowsOf` names its rule and column, no row value.
        logger.error(`A reach report file could not be read: ${(error as Error).message}`)
        return { ok: false, refusal: 'unreadable_report' }
      }
    },

    async existingVideos(tx, channelId, videoIds) {
      if (videoIds.length === 0) return { ok: true, videoIds: new Set() }
      const called = await vault
        .withAuthority(tx, channelId, ['youtube.readonly'], async (authority) => {
          const google = googleCalls(tx, clientsOf(authority), undefined)
          const existing = new Set<string>()
          for (let start = 0; start < videoIds.length; start += maxItemsPerCall) {
            const items = await google.data(1, async (api) => {
              const response = await api.videos.list({
                part: ['id'],
                id: videoIds.slice(start, start + maxItemsPerCall),
              })
              return response.data.items ?? []
            })
            for (const { id } of items) if (id) existing.add(id)
          }
          return existing
        })
        .catch((error: unknown) => {
          const refusal = refusalOf(error)
          // A Data API call never asks the monetary scope, so no answer is not_monetized.
          return {
            ok: false as const,
            refusal: refusal === 'not_monetized' ? ('google_failed' as const) : refusal,
          }
        })
      if (!called.ok) return called
      return { ok: true, videoIds: called.value }
    },
  }
}
