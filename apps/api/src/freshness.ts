import type { Freshness } from '@creator-analytics/api-types'
import type { Scoped } from '@creator-analytics/database'
import type {
  ReadManyOptions,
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
export type ReadChannelMany = <Items extends readonly ScopedReadItem[]>(
  items: Items,
  options?: ReadManyOptions,
) => Promise<{ [I in keyof Items]: ReadResult<Reads[Items[I]['name']]['value']> }>

/**
 * The gateway's read, keeping each answered read, and each not_monetized refusal, which is Google's
 * answer too, so an answer built from several reads can carry their freshness: when the oldest was
 * fetched, and whether every one came from the cache.
 */
export function freshnessTracker(gateway: YouTubeGateway): {
  read: YouTubeGateway['read']
  /** Only after at least one read answered. */
  freshness(): Freshness
} {
  const fetched: { fetchedAt: Date; fromCache: boolean }[] = []
  return {
    async read(...args) {
      const result = await gateway.read(...args)
      if (result.ok || result.refusal === 'not_monetized') fetched.push(result)
      return result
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
  const record = <V>(result: ReadResult<V>): ReadResult<V> => {
    if (result.ok || result.refusal === 'not_monetized') fetched.push(result)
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
