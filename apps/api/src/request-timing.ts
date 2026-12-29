import { AsyncLocalStorage } from 'node:async_hooks'
import { requestTimings, type WebDatabase } from '@creator-analytics/database'
import type {
  Logger,
  Reporter,
  RequestTimingEntry,
  StoredHistoryRead,
} from '@creator-analytics/reporter'
import type { ReadTiming } from '@creator-analytics/youtube-gateway'
import type { MiddlewareHandler } from 'hono'
import { routePath } from 'hono/route'
import { channelIdOf } from './signed-in.ts'

/** One entry of a request's timing: a gateway read, or a read of the stored history. */
type TimedRead = ReadTiming | StoredHistoryRead

/** The reads of the request in flight, in the order they finished. */
const requestReads = new AsyncLocalStorage<TimedRead[]>()

/**
 * The gateway's `onRead`: keeps the read's timing on the request it ran in. A read outside an API
 * request, such as one a test makes on the gateway itself, is kept nowhere.
 */
export function recordRead(timing: ReadTiming): void {
  requestReads.getStore()?.push(timing)
}

/**
 * Runs a read of a channel's stored history and keeps its time on the request it ran in, whatever
 * its outcome, as `recordRead` keeps a gateway read's. Call it once the history is known to be
 * readable, so a free channel's request carries no entry.
 */
export async function timedHistoryRead<T>(read: () => Promise<T>): Promise<T> {
  const started = performance.now()
  try {
    return await read()
  } finally {
    requestReads.getStore()?.push({ name: 'storedHistory', elapsedMs: performance.now() - started })
  }
}

/** The timing fields persisted for one finished /api/ request. Holds no channel, video or user ID. */
export interface RecordedRequestTiming {
  finishedAt: Date
  method: string
  route: string
  status: number
  totalMs: number
  reads: readonly RequestTimingEntry[]
}

/** Records each finished /api/ request's timing in the background, never blocking a response. */
export interface RequestTimingWriter {
  record(timing: RecordedRequestTiming): void
}

/**
 * Buffers finished /api/ request timings in memory and flushes them in batches in the background,
 * never blocking a response.
 */
export interface RequestTimingBatchWriter extends RequestTimingWriter {
  /** Flushes everything buffered so far and resolves once every in-flight flush has settled. */
  settled(): Promise<void>
  /**
   * Stops the periodic flush timer, discards buffered rows, ignores any later `record()` calls,
   * and waits for any in-flight flush to settle. Safe to call more than once.
   */
  close(): Promise<void>
}

export interface RequestTimingWriterOptions {
  database: Pick<WebDatabase, 'asAnonymous'>
  reporter: Reporter
  flushIntervalMs?: number | undefined
  /** Row count that triggers an immediate flush when no flush is already in flight. */
  batchSize?: number | undefined
  /** Maximum buffered rows kept in memory while waiting to flush; oldest rows drop beyond this. */
  maxBuffered?: number | undefined
}

const defaultFlushIntervalMs = 5_000
// Keeps each multi-row insert small under bursts while letting normal traffic coalesce into one flush per interval.
const defaultBatchSize = 50
// Bounds in-memory backlog to a few megabytes during a database outage before dropping the oldest rows.
const defaultMaxBuffered = 1_000

/**
 * Buffers request timings in memory and flushes them as one multi-row insert per anonymous-scope
 * transaction, at most one flush in flight at a time, on a timer and when the batch reaches
 * `batchSize`. A deploy or restart loses at most the rows buffered since the last flush (one flush
 * interval). Dropped rows and failed flushes are reported once per flush with ID-free context
 * (leaving logging to the reporter), and a flush never rejects.
 */
export function createRequestTimingWriter({
  database,
  reporter,
  flushIntervalMs = defaultFlushIntervalMs,
  batchSize = defaultBatchSize,
  maxBuffered = defaultMaxBuffered,
}: RequestTimingWriterOptions): RequestTimingBatchWriter {
  // Capture the construction context so flushes triggered during a request never inherit that
  // request's AsyncLocalStorage (such as Sentry's request scope, whose URL may hold a channel ID).
  const runDetached = AsyncLocalStorage.snapshot()
  const buffer: (typeof requestTimings.$inferInsert)[] = []
  let dropped = 0
  let inFlight: Promise<void> | null = null
  let closed = false

  function startFlush(): Promise<void> {
    if (inFlight) return inFlight
    if (buffer.length === 0) return Promise.resolve()
    const batch = buffer.splice(0)
    const droppedCount = dropped
    dropped = 0
    let succeeded = false
    const flush = runDetached(() =>
      (async () => {
        try {
          await database.asAnonymous((scope) => scope.sql.insert(requestTimings).values(batch))
          succeeded = true
          if (droppedCount > 0) {
            reporter.report({
              message: 'Dropped buffered request timings because the buffer reached its cap',
              context: { droppedTimings: String(droppedCount) },
            })
          }
        } catch (error) {
          const context = {
            timingRows: String(batch.length),
            ...(droppedCount > 0 ? { droppedTimings: String(droppedCount) } : {}),
          }
          reporter.report({
            message: 'Request timings could not be saved',
            context,
            error,
          })
        }
      })().finally(() => {
        inFlight = null
        if (!closed && succeeded && buffer.length >= batchSize) {
          void startFlush()
        }
      }),
    )
    inFlight = flush
    return flush
  }

  const timer = setInterval(() => {
    void startFlush()
  }, flushIntervalMs)
  timer.unref()

  async function drain(): Promise<void> {
    while (inFlight || buffer.length > 0) {
      await (inFlight ?? startFlush())
    }
  }

  return {
    record({ finishedAt, method, route, status, totalMs, reads }) {
      if (closed) return
      // Pin the stored fields so a field added to either entry later cannot reach jsonb unreviewed.
      const storedReads = reads.map(
        (read): RequestTimingEntry =>
          'cache' in read
            ? {
                name: read.name,
                cache: read.cache,
                googleMs: read.googleMs,
                databaseMs: read.databaseMs,
              }
            : { name: read.name, elapsedMs: read.elapsedMs },
      )
      buffer.push({
        finishedAt,
        method,
        route,
        status,
        totalMs,
        reads: storedReads,
      })
      if (buffer.length > maxBuffered) {
        const overflow = buffer.length - maxBuffered
        buffer.splice(0, overflow)
        dropped += overflow
      }
      if (buffer.length >= batchSize) {
        void startFlush()
      }
    },
    settled: drain,
    async close() {
      closed = true
      clearInterval(timer)
      buffer.length = 0
      dropped = 0
      await inFlight
    },
  }
}

const isGatewayRead = (read: TimedRead): read is ReadTiming => 'cache' in read

const durationOf = (ms: number) => ms.toFixed(1)

/**
 * The `Server-Timing` value: the total, then a Google entry and a database entry for each read.
 * Each entry's name is unique, and its description names the read and its cache result, so it
 * reads alone in a browser's timing view. It names no channel, video or user, only reads. The stored
 * history reads follow, one `history<i>-db` entry each, outside the gateway reads' numbers, so a
 * parser of those skips them.
 */
export function serverTimingOf(totalMs: number, reads: readonly TimedRead[]): string {
  const gateway = reads.filter(isGatewayRead)
  const history = reads.filter((read) => !isGatewayRead(read))
  return [
    `total;dur=${durationOf(totalMs)}`,
    ...gateway.flatMap(({ name, cache, googleMs, databaseMs }, i) => [
      `read${i + 1}-google;desc="${name} ${cache} Google";dur=${durationOf(googleMs)}`,
      `read${i + 1}-db;desc="${name} ${cache} database";dur=${durationOf(databaseMs)}`,
    ]),
    ...history.map(
      ({ name, elapsedMs }, i) =>
        `history${i + 1}-db;desc="${name} database";dur=${durationOf(elapsedMs)}`,
    ),
  ].join(', ')
}

/**
 * Times each request under /api/: sets its `Server-Timing` header, writes its one request line,
 * and buffers its timing row for batched background persistence, whatever it answers, a refusal or
 * an error included, since Hono's error handler has answered by the time `next` returns. Every
 * other path, /health, the web app and the site, is left alone.
 */
export function requestTiming(
  logger: Logger,
  writer: RequestTimingWriter,
  clock: () => Date = () => new Date(),
): MiddlewareHandler {
  return async (c, next) => {
    if (!c.req.path.startsWith('/api/')) return next()
    const started = performance.now()
    const reads: TimedRead[] = []
    await requestReads.run(reads, next)
    const totalMs = performance.now() - started
    const finishedAt = clock()
    const method = c.req.method
    // The route's pattern, never its path, as the error report names it.
    const route = routePath(c)
    const status = c.res.status
    c.header('Server-Timing', serverTimingOf(totalMs, reads))
    logger.request({
      method,
      route,
      status,
      totalMs,
      channelId: channelIdOf(c),
      reads,
    })
    writer.record({ finishedAt, method, route, status, totalMs, reads })
  }
}

/**
 * The gateway reads the request in flight has made so far, for a middleware that runs inside
 * `requestTiming`, such as its trace, whose cache result a stored history read has no part in.
 * Outside a timed request, none.
 */
export function readsOfRequest(): readonly ReadTiming[] {
  return (requestReads.getStore() ?? []).filter(isGatewayRead)
}
