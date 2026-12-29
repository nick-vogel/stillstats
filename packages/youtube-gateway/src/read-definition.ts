import type { ScopeName } from '@creator-analytics/token-vault'
import type { youtube_v3 } from '@googleapis/youtube'
import type { youtubeAnalytics_v2 } from '@googleapis/youtubeanalytics'
import type { youtubereporting_v1 } from '@googleapis/youtubereporting'

export const hourMs = 60 * 60 * 1000

export interface DateRange {
  /** YYYY-MM-DD, a reporting day in Pacific Time, as the Analytics API takes it. */
  startDate: string
  endDate: string
}

/**
 * The Google calls a read makes. Each call checks the quota before it goes, and records its units
 * whatever Google answers. A refused call, an error answer, or an unanswered call ends the read
 * with a refusal.
 */
export interface GoogleCalls {
  /** One Data API call, at its cost in units from Google's quota calculator. */
  data<T>(cost: number, call: (api: youtube_v3.Youtube) => Promise<T>): Promise<T>
  /** One Analytics API query. The Analytics API counts queries, not units, so each costs one. */
  analytics<T>(call: (api: youtubeAnalytics_v2.Youtubeanalytics) => Promise<T>): Promise<T>
  /** One Reporting API call, recorded as one unit and never refused to keep the reserve. */
  reporting<T>(call: (api: youtubereporting_v1.Youtubereporting) => Promise<T>): Promise<T>
}

/** One catalogue entry for each read. */
export interface ReadDefinition<R, V> {
  needs: ScopeName[]
  /**
   * The value's key in the cache. A change of the value's shape needs a new version in the key,
   * such as `:v2`, so a value cached in the old shape is never read as the new one.
   */
  cacheKey(request: R): string
  /**
   * How long a cached value answers before the read goes to Google again. With `staleWindowMs`, at
   * most 23 hours: an expired row waits up to an hour for the sweep, and has to leave the table
   * inside the 24-hour retention window (ADR 0006, ADR 0025).
   */
  cacheWindowMs: number
  /**
   * How much longer, past `cacheWindowMs`, a cached value still answers at once while one read in
   * the background replaces it (ADR 0025). Unset, none: past its window the read waits on Google.
   * With `cacheWindowMs`, at most 23 hours, as said there.
   */
  staleWindowMs?: number
  /**
   * How long a cached refusal answers, when it must leave the cache sooner than a value. Unset, a
   * refusal stays as long as a value does.
   */
  refusalWindowMs?: number
  fetch(google: GoogleCalls, request: R): Promise<V>
}
