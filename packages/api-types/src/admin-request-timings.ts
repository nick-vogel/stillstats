/**
 * Whether the cache answered a gateway read. `stale`: it answered a value past its window while a
 * read in the background refreshes it (ADR 0025).
 */
export type RequestTimingCacheResult = 'hit' | 'stale' | 'miss'

/** One gateway read of an API request: its name, cache result, Google ms and database ms. */
export interface RequestTimingRead {
  name: string
  cache: RequestTimingCacheResult
  googleMs: number
  databaseMs: number
}

/**
 * One read of a paid channel's stored history in an API request, and how long it took. It
 * can run beside the gateway's reads, so leave it out, by its name, of any sum of theirs.
 */
export interface RequestTimingHistoryRead {
  name: 'storedHistory'
  elapsedMs: number
}

/**
 * One API request's timing row as the admin route answers it: when it finished (ISO string),
 * method, matched route pattern (never its path), status, total ms, and each gateway read and
 * stored history read in the order it finished. Holds no channel, video or user ID.
 */
export interface AdminRequestTiming {
  finishedAt: string
  method: string
  route: string
  status: number
  totalMs: number
  reads: (RequestTimingRead | RequestTimingHistoryRead)[]
}

/**
 * The answer of GET /api/admin/request-timings?from=<iso>&to=<iso>: every recorded API request
 * whose `finishedAt` falls in the half-open range `[from, to)` (`from <= finishedAt < to`),
 * oldest first. A missing, repeated, malformed, sub-millisecond, or out-of-range (outside UTC years
 * 0001 to 9999) `from` or `to`, or a `to` before `from`, answers 400 `invalid_query`; a `to` later
 * than one minute before now answers 400 `window_open`; and anyone not on the allowlist gets 404
 * `not_found`.
 */
export interface AdminRequestTimingsAnswer {
  timings: AdminRequestTiming[]
}
