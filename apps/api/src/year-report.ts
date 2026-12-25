import {
  currencyOf,
  type EarlierYear,
  openingYearOf,
  type RangeBounds,
  type RevenueCurrency,
  type YearDays,
  type YearReportAnswer,
  type YearRevenue,
  yearDaysOf,
  yearsOf,
  yearsOnViewOf,
} from '@creator-analytics/api-types'
import type { Reporter } from '@creator-analytics/reporter'
import {
  type ReadRefusal,
  type ReadResult,
  type Revenue,
  reportingDayOf,
  type YearFigures,
  type YouTubeGateway,
} from '@creator-analytics/youtube-gateway'
import { channelBoundsScoped } from './calendar-range.ts'
import { scopedFreshnessTracker, type UserScope } from './freshness.ts'
import { readPreferences } from './preferences.ts'

/** A year's days as the gateway's reads take them. */
function dateRangeOf({ from, to }: YearDays) {
  return { startDate: from, endDate: to }
}

/**
 * A year's revenue as the answer carries it: its estimated revenue with the ad and YouTube Premium
 * parts the same query answers, or its read's own refusal.
 */
function yearRevenueOf(revenue: ReadResult<Revenue>, currency: RevenueCurrency): YearRevenue {
  return revenue.ok ? { ...revenue.value, currency } : { refusal: revenue.refusal }
}

/** An earlier year as the answer carries it: a refused totals read refuses that year alone. */
function earlierYearOf(
  days: YearDays,
  totals: ReadResult<YearFigures>,
  revenue: YearRevenue,
): EarlierYear {
  return totals.ok
    ? { ...days, totals: { ...totals.value, revenue } }
    : { ...days, refusal: totals.refusal }
}

/**
 * A channel's **Year report** (stillstats#677): the totals of `askedYear`, or of the year the report
 * opens on when the channel does not have it (`openingYearOf`), beside those of up to four years
 * before it. Each is YouTube's own total over that year's days (`yearDaysOf`), in at most two
 * queries a year, one for the ten figures and one for the revenue in the creator's saved currency.
 *
 * The selected year is read before the earlier ones, so a tight quota refuses those and not the
 * report. A year still running is cached as the channel summary's own range is, 6 hours, and every
 * other year as its earlier range is, 24 hours, so a year that has ended keeps its cache entry
 * whether it is the selected one or an earlier one.
 *
 * A refused read of the selected year's figures refuses the report. A refused revenue read never
 * does: the answer carries the refusal in the revenue's place, and with the selected year's revenue
 * refused, no earlier year's is asked for. A refused earlier year refuses that year alone.
 */
export async function reportYear(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
  askedYear: number | undefined,
  { reporter }: { reporter: Reporter },
): Promise<{ ok: true; answer: YearReportAnswer } | { ok: false; refusal: ReadRefusal }> {
  const { readMany, freshness } = scopedFreshnessTracker(gateway, runScope, channelId)
  const { now, currency } = await runScope(async (tx) => ({
    now: tx.now,
    currency: currencyOf(await readPreferences(tx)),
  }))
  const channelBounds = await channelBoundsScoped(readMany, reportingDayOf(now))
  if (!channelBounds.ok) return channelBounds
  const bounds: RangeBounds = {
    lastProcessedDay: channelBounds.processedThrough,
    creationDay: channelBounds.creationDay,
  }

  const years = yearsOf(bounds)
  const year =
    askedYear !== undefined && years.includes(askedYear) ? askedYear : openingYearOf(bounds)
  const selected = yearDaysOf(year, year, bounds)
  const earlier = yearsOnViewOf(year, bounds)
    .filter((each) => each !== year)
    .map((each) => yearDaysOf(each, year, bounds))

  const isRunning = !selected.to.endsWith('-12-31')
  const [totals, revenue] = await readMany([
    { name: isRunning ? 'yearTotals' : 'endedYearTotals', request: dateRangeOf(selected) },
    {
      name: isRunning ? 'channelRevenue' : 'earlierChannelRevenue',
      request: { ...dateRangeOf(selected), currency },
    },
  ] as const)
  if (!totals.ok) return totals
  const selectedRevenue = yearRevenueOf(revenue, currency)

  return {
    ok: true,
    answer: {
      years,
      selected: { ...selected, totals: { ...totals.value, revenue: selectedRevenue } },
      earlier: await readEarlierYears(selectedRevenue),
      ...bounds,
      ...freshness(),
    },
  }

  /**
   * The earlier years in one batch, their totals ahead of their revenue, so a tight quota reaches
   * those first. A failure of the batch itself, such as its cache lookup's, refuses each earlier
   * year with `read_failed` and goes to the reporter, as the channel summary's earlier reads do:
   * the selected year has answered by now.
   */
  async function readEarlierYears(ofSelected: YearRevenue): Promise<EarlierYear[]> {
    if (earlier.length === 0) return []
    const totalsReads = earlier.map((days) => ({
      name: 'endedYearTotals' as const,
      request: dateRangeOf(days),
    }))
    const revenueReads = earlier.map((days) => ({
      name: 'earlierChannelRevenue' as const,
      request: { ...dateRangeOf(days), currency },
    }))
    try {
      const reads = await readMany([...totalsReads, ...(ofSelected.refusal ? [] : revenueReads)])
      const totalsOf = reads.slice(0, earlier.length) as ReadResult<YearFigures>[]
      const revenueOf = reads.slice(earlier.length) as ReadResult<Revenue>[]
      return earlier.flatMap((days, index) => {
        const totals = totalsOf[index]
        if (!totals) return []
        const revenue = revenueOf[index]
        return [
          earlierYearOf(days, totals, revenue ? yearRevenueOf(revenue, currency) : ofSelected),
        ]
      })
    } catch (error) {
      reporter.report({ message: "The year report's earlier reads failed", error })
      return earlier.map((days) => ({ ...days, refusal: 'read_failed' }))
    }
  }
}
