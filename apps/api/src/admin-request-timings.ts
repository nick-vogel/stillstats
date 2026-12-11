import {
  type AdminRequestTiming,
  type AdminRequestTimingsAnswer,
  isDayText,
} from '@creator-analytics/api-types'
import { requestTimings, type Scoped } from '@creator-analytics/database'
import { and, asc, gte, lt } from 'drizzle-orm'

/** Half-open UTC time range `[from, to)` for reading recorded request timings. */
export interface RequestTimingsRange {
  from: Date
  to: Date
}

const isoTimestampPattern =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/

/**
 * Parses a strict ISO 8601 timestamp with timezone, at most millisecond precision, and a UTC
 * instant in years 0001 to 9999 (the range Postgres `timestamptz` holds for ISO strings from
 * `Date.prototype.toISOString`), or undefined otherwise.
 */
function parseIsoTimestamp(value: string | undefined): Date | undefined {
  if (value === undefined) return undefined
  const match = isoTimestampPattern.exec(value)
  if (!match) return undefined
  const [, day, hour] = match
  // Date.parse accepts 24:00:00 as next-day midnight; reject hour 24 to keep timestamps canonical.
  if (!day || !isDayText(day) || Number(hour) > 23) return undefined
  const time = Date.parse(value)
  if (Number.isNaN(time)) return undefined
  const instant = new Date(time)
  const year = instant.getUTCFullYear()
  return year >= 1 && year <= 9999 ? instant : undefined
}

/**
 * The requested range from `from` and `to` query values, or undefined when either is missing,
 * malformed, finer than a millisecond, outside UTC years 0001 to 9999, or `to` falls before `from`.
 */
export function requestTimingsRangeOf(
  fromText: string | undefined,
  toText: string | undefined,
): RequestTimingsRange | undefined {
  const from = parseIsoTimestamp(fromText)
  const to = parseIsoTimestamp(toText)
  if (!from || !to || to.getTime() < from.getTime()) return undefined
  return { from, to }
}

/**
 * Every recorded API request whose `finishedAt` falls in the half-open range `[from, to)`
 * (`from <= finishedAt < to`), oldest first, with the row ID breaking ties.
 */
export async function listRequestTimings(
  scope: Scoped<'admin'>,
  { from, to }: RequestTimingsRange,
): Promise<AdminRequestTimingsAnswer> {
  const rows = await scope.sql
    .select({
      finishedAt: requestTimings.finishedAt,
      method: requestTimings.method,
      route: requestTimings.route,
      status: requestTimings.status,
      totalMs: requestTimings.totalMs,
      reads: requestTimings.reads,
    })
    .from(requestTimings)
    .where(and(gte(requestTimings.finishedAt, from), lt(requestTimings.finishedAt, to)))
    .orderBy(asc(requestTimings.finishedAt), asc(requestTimings.id))
  return {
    timings: rows.map(
      ({ finishedAt, ...row }): AdminRequestTiming => ({
        ...row,
        finishedAt: finishedAt.toISOString(),
      }),
    ),
  }
}
