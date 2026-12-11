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

// Strict ISO 8601 timestamp with an explicit timezone (Z or +/-HH:MM).
const isoTimestampPattern =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|([+-])(\d{2}):(\d{2}))$/

/** Parses a strict ISO 8601 timestamp with timezone, or undefined if malformed or non-existent. */
function parseIsoTimestamp(value: string | undefined): Date | undefined {
  if (value === undefined) return undefined
  const match = isoTimestampPattern.exec(value)
  if (!match) return undefined
  const [, day, hour, minute, second, sign, offsetHour, offsetMinute] = match
  if (!day || !isDayText(day)) return undefined
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return undefined
  if (sign !== undefined && (Number(offsetHour) > 23 || Number(offsetMinute) > 59)) {
    return undefined
  }
  const time = Date.parse(value)
  return Number.isNaN(time) ? undefined : new Date(time)
}

/**
 * The requested range from `from` and `to` query values, or undefined when either is missing,
 * malformed, or `to` falls before `from`.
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
