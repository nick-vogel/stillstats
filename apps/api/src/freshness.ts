import type { Freshness } from '@creator-analytics/api-types'
import type { Scoped } from '@creator-analytics/database'
import type {
  PendingRead,
  ReadManyOptions,
  ReadManyResults,
  ReadResult,
  Reads,
  ScopedReadItem,
  YouTubeGateway,
} from '@creator-analytics/youtube-gateway'

/** Runs a short user-scoped database transaction. */
export type UserScope = <T>(work: (tx: Scoped<'user'>) => Promise<T>) => Promise<T>

/** A read of the one channel an answer is for. */
export type ReadChannel = <K extends keyof Reads>(
  name: K,
  request: Reads[K]['request'],
) => Promise<ReadResult<Reads[K]['value']>>

/** A batched read of the one channel an answer is for. */
export type ReadChannelMany = <
  Items extends readonly ScopedReadItem[],
  Deferred extends keyof Reads = never,
>(
  items: Items,
  options?: ReadManyOptions<Deferred>,
) => Promise<ReadManyResults<Items, Deferred>>

/** A settled background promise, captured without leaving an unhandled rejection while awaited later. */
export type BackgroundRead<T> = { ok: true; value: T } | { ok: false; error: unknown }

/**
 * Starts a background read with a rejection handler attached immediately, so a fast failure while
 * sibling work is in flight never triggers an unhandled rejection and the error still surfaces when
 * awaited.
 */
export function startBackground<T>(promise: Promise<T>): Promise<BackgroundRead<T>> {
  return promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  )
}

/**
 * Freshness tracker backed by `gateway.readScoped` / `gateway.readManyScoped`, so every read runs
 * outside a long-held transaction and waves of reads share one DB cache check and run concurrently
 * on misses.
 */
export function scopedFreshnessTracker(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
): {
  read: ReadChannel
  readMany: ReadChannelMany
  freshness(): Freshness
} {
  const fetched: { fetchedAt: Date; fromCache: boolean }[] = []
  const record = <R extends ReadResult<unknown> | PendingRead>(result: R): R => {
    // A pending read has no answer yet, so it gives the answer no age.
    if (result.ok || ('refusal' in result && result.refusal === 'not_monetized')) {
      fetched.push(result)
    }
    return result
  }
  return {
    async read(name, request) {
      return record(await gateway.readScoped(runScope, channelId, name, request))
    },
    async readMany(items, options) {
      const results = await gateway.readManyScoped(runScope, channelId, items, options)
      for (const result of results) record(result)
      return results
    },
    freshness() {
      const oldest = fetched.reduce((a, b) => (a.fetchedAt <= b.fetchedAt ? a : b))
      return {
        fetchedAt: oldest.fetchedAt.toISOString(),
        fromCache: fetched.every((result) => result.fromCache),
      }
    },
  }
}
