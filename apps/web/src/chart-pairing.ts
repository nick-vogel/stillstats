import {
  type ChartGrouping,
  type EarlierMatch,
  matchMonthsOf,
  sameDayMonthsAfter,
} from '@creator-analytics/api-types'
import {
  axisNameOf,
  earlierLaidPeriodsOf,
  type Period,
  periodHoverOf,
  periodNameOf,
  periodsOf,
} from './chart-grouping.ts'
import type { HoverCard } from './chart-slider.ts'
import { withEarlierHoverOf } from './metric-charts.ts'
import { formattedRangeOf } from './processing.ts'
import type { ChartDay, ChartPoint } from './views-chart.ts'

// Drafts for Nick's word-for-word approval, stillstats#534: the cursor's words at a point one side
// has no partner for, and a week's actual dates. Change them only with Nick once approved.
export const chartPairingText = {
  /** "No matching day in November", "No matching day in 2025", or "No matching week". */
  noMatching: (unit: ChartGrouping, where: string | null) =>
    where === null ? `No matching ${unit}` : `No matching ${unit} in ${where}`,
}

/**
 * One place on the charts' shared x axis (stillstats#534): the index of the selected range's
 * period drawn there and of the earlier range's, either one null where that side has no partner.
 */
export interface Slot {
  selected: number | null
  earlier: number | null
}

/**
 * The earlier range's periods the charts draw: with an earlier range of the same number of days
 * just before (no `match`), its day k laid on the selected day k and grouped by the selected
 * range's periods, as before (stillstats#281); with one that matches by the calendar
 * (stillstats#533), its own days grouped on their own boundaries, each paired by `pairedSlotsOf`.
 */
export function earlierPeriodsOf(
  earlier: ChartDay[],
  days: ChartDay[],
  grouping: ChartGrouping,
  match: EarlierMatch | undefined,
): Period[] {
  return match === undefined
    ? earlierLaidPeriodsOf(earlier, days, grouping)
    : periodsOf(earlier, grouping)
}

/**
 * Lays the selected and the earlier periods, each in its own order, on one x axis, pairing each
 * selected period with the earlier one at `partnerOf` (an earlier index, or null for none). A
 * period with no partner takes a place of its own, an earlier one before the selected one where
 * both wait, so neither side's order changes and every point of either line has a place.
 */
function laidInOrder(
  selected: readonly Period[],
  earlier: readonly Period[],
  partnerOf: (index: number) => number | null,
): Slot[] {
  const partners = selected.map((_, index) => partnerOf(index))
  const paired = new Set(partners.filter((index): index is number => index !== null))
  const slots: Slot[] = []
  let s = 0
  let e = 0
  while (s < selected.length || e < earlier.length) {
    // Undefined once every selected period has its place: the earlier ones left have none.
    const partner = s < selected.length ? (partners[s] ?? null) : undefined
    if (partner === undefined) {
      slots.push({ selected: null, earlier: e++ })
    } else if (partner === e) {
      slots.push({ selected: s++, earlier: e++ })
    } else if (partner !== null && partner > e) {
      // Its partner further on: the earlier periods before it have none.
      slots.push({ selected: null, earlier: e++ })
    } else if (partner === null && e < earlier.length && !paired.has(e)) {
      slots.push({ selected: null, earlier: e++ })
    } else {
      slots.push({ selected: s++, earlier: null })
    }
  }
  return slots
}

/**
 * The places of the charts' x axis (stillstats#534, the research doc's "The card and the line must
 * agree"). With no earlier line, or one of the same number of days just before (no `match`), one
 * place per selected period, the earlier period at the same index under it, as before. With one
 * that matches by the calendar, the two sides pair by date:
 *
 * - **Day.** A day pairs with the same day of the month the earlier range's months back: a month
 *   with the month before, a year with the year before, the rolling months with as many months
 *   before. A day with no partner, 31 October against November or 29 February against a year
 *   without one, keeps a place of its own on its side alone.
 * - **Week.** The weeks pair in order, the first with the first; an extra week has its own place.
 * - **Month and Quarter.** Each side's periods on their own boundaries pair by their offset, the
 *   earlier range's months back, so an edge that only one side holds keeps its own place.
 */
export function pairedSlotsOf(
  selected: readonly Period[],
  earlier: readonly Period[],
  match: EarlierMatch | undefined,
): Slot[] {
  if (match === undefined) {
    return selected.map((_, index) => ({
      selected: index,
      earlier: index < earlier.length ? index : null,
    }))
  }
  const grouping = selected[0]?.grouping ?? earlier[0]?.grouping
  if (grouping === 'week') {
    return laidInOrder(selected, earlier, (index) => (index < earlier.length ? index : null))
  }
  const months = matchMonthsOf(match)
  const earlierAt = new Map(earlier.map(({ start }, index) => [start, index]))
  return laidInOrder(selected, earlier, (index) => {
    const start = selected[index]?.start
    const partner = start === undefined ? null : sameDayMonthsAfter(start, -months)
    return partner === null ? null : (earlierAt.get(partner) ?? null)
  })
}

/**
 * A drawn place on the charts' x axis: the selected range's point there and the earlier range's,
 * each in the chart's mode over its own side's points, and the periods they stand for. A side with
 * no partner at the place leaves its point out, so its line has a gap there.
 */
export interface PairedPoint {
  day: ChartDay | undefined
  earlier: ChartDay | undefined
  period: Period | null
  earlierPeriod: Period | null
  /** Whether the selected range holds only part of its period, so its line dashes into it. */
  partial: boolean
  /**
   * Whether the earlier range holds only part of its period, so the earlier line dashes into it:
   * its own side's, as a whole selected week can pair with a partial earlier one.
   */
  earlierPartial: boolean
}

/**
 * Each place's points, from the selected range's drawn points (one per selected period, in the
 * chart's mode) and the earlier range's (one per earlier period), so a running total stays each
 * side's own, added in its own order: an earlier day with no partner counts once in the earlier
 * total, at its own place, and in every earlier point after it.
 */
export function pairedPointsOf(
  slots: readonly Slot[],
  periods: readonly Period[],
  drawn: readonly ChartPoint[],
  earlierPeriods: readonly Period[],
  earlierDrawn: readonly ChartPoint[] | undefined,
): PairedPoint[] {
  return slots.map(({ selected, earlier }) => {
    const period = selected === null ? null : (periods[selected] ?? null)
    const earlierPeriod = earlier === null ? null : (earlierPeriods[earlier] ?? null)
    return {
      day: selected === null ? undefined : drawn[selected]?.day,
      earlier: earlier === null ? undefined : earlierDrawn?.[earlier]?.day,
      period,
      earlierPeriod,
      partial: period?.partial != null,
      earlierPartial: earlierPeriod?.partial != null,
    }
  })
}

/** A YYYY-MM-DD day with the parts `options` names, in the reader's locale. */
function dateTextOf(day: string, options: Intl.DateTimeFormatOptions, locale?: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: 'UTC' })
}

/** A period's actual dates, the days the range holds of it: "Mar 2 to 8, 2026" in en-US. */
function spanOf(period: Period, locale?: string): string {
  const from = period.days[0] ?? period.start
  const to = period.days.at(-1) ?? from
  return formattedRangeOf({ from, to }, { day: 'numeric', month: 'short', year: 'numeric' }, locale)
}

/**
 * The words naming where a day with no partner would fall: the month for a month's comparison,
 * "November", else the year, "2025", as the year before has no 29 February.
 */
function whereOf(period: Period, months: number, match: EarlierMatch, locale?: string): string {
  // The first of a month is in every month, so the shift always lands.
  const first = sameDayMonthsAfter(`${period.start.slice(0, 7)}-01`, months) ?? period.start
  return match.by === 'month' || match.by === 'monthStart'
    ? dateTextOf(first, { month: 'long' }, locale)
    : dateTextOf(first, { year: 'numeric' }, locale)
}

/** The cursor's line at a period with no partner on the other side, its side `months` from it. */
function noMatchingOf(period: Period, months: number, match: EarlierMatch, locale?: string) {
  const { grouping } = period
  return {
    label: chartPairingText.noMatching(
      grouping,
      grouping === 'day' ? whereOf(period, months, match, locale) : null,
    ),
    value: '',
  }
}

/**
 * The card's line saying how much of its period a side holds, as `periodHoverOf` says it: "5 of 7
 * days", or on the impressions and CTR charts (`history`) how much the stored history holds; none
 * for a whole period.
 */
function heldOf(period: Period, history: boolean): HoverCard['values'] {
  const held = (history && period.historyPartial) || period.partial
  return held ? [{ label: held, value: '' }] : []
}

/**
 * The label of the earlier figure in a hover card under a grouping that pairs by the calendar: a
 * week's actual dates, and a month's or a quarter's name, or its actual dates when the earlier
 * range holds only part of it. Under Day, and with equal days, the earlier line's name.
 */
function earlierLabelOf(
  earlierPeriod: Period,
  name: string,
  match: EarlierMatch | undefined,
  locale?: string,
): string {
  if (match === undefined || earlierPeriod.grouping === 'day') return name
  if (earlierPeriod.grouping === 'week' || earlierPeriod.partial !== null) {
    return spanOf(earlierPeriod, locale)
  }
  return periodNameOf(earlierPeriod, locale)
}

/**
 * A tick's name on the charts' x axis: under a calendar `match`, a week at the first day the range
 * holds of it, as its hover card's title, so the chosen range's first week and an extra earlier
 * week never both sit at the Monday they share, while that day names a month or a quarter as its
 * own first day does; else `axisNameOf`'s. Under a match the two sides' places share the axis, so a
 * tick takes its year wherever it changes from the tick before it, though neither range runs across
 * a year: 30 December 2024 after January 2025 (stillstats#605).
 */
export function pairedAxisNameOf(
  period: Period,
  before: Period | undefined,
  match: EarlierMatch | undefined,
  locale?: string,
): string {
  if (match === undefined) return axisNameOf(period, before, locale)
  const placeOf = (item: Period): Period => ({
    ...item,
    start: item.days[0] ?? item.start,
    acrossYears: true,
  })
  return axisNameOf(placeOf(period), before && placeOf(before), locale)
}

/**
 * The hover card at a place on the charts' x axis (stillstats#534): the selected point's card with
 * the earlier figure after its own, then how much of its period it holds (`periodHoverOf`). With a
 * calendar `match`, a week is titled with its actual dates and the earlier figure labelled with the
 * earlier week's, a partial month's or quarter's with its own dates; each side's count of the days
 * it holds follows its own figures, the selected one's before the earlier figure and the earlier
 * one's after it; and a place one side has no partner at says so, "No matching day in November".
 * An earlier point alone is titled with its own period. `cardOf` is the chart's own card of a
 * point, `name` the earlier line's, or null where this chart draws no earlier line.
 */
export function pairedHoverOf(
  point: PairedPoint,
  cardOf: (day: ChartDay) => HoverCard,
  name: string | null,
  match: EarlierMatch | undefined,
  history: boolean,
  locale?: string,
): HoverCard {
  const { day, earlier, period, earlierPeriod } = point
  const months = match === undefined ? 0 : matchMonthsOf(match)
  if (period === null || day === undefined) {
    if (earlierPeriod === null) return { title: '', values: [] }
    const title =
      match !== undefined && earlierPeriod.grouping === 'week'
        ? spanOf(earlierPeriod, locale)
        : periodNameOf(earlierPeriod)
    const figure =
      name !== null && earlier
        ? [
            { label: name, value: cardOf(earlier).values[0]?.value ?? '' },
            ...heldOf(earlierPeriod, history),
          ]
        : []
    const unmatched = match ? [noMatchingOf(earlierPeriod, months, match, locale)] : []
    return { title, values: [...figure, ...unmatched] }
  }
  const card = cardOf(day)
  if (match === undefined) {
    const withEarlier =
      name !== null && earlier && earlierPeriod
        ? withEarlierHoverOf(card, cardOf(earlier), name)
        : card
    return periodHoverOf(withEarlier, period, history)
  }
  const earlierFigure =
    name !== null && earlier && earlierPeriod
      ? [
          {
            label: earlierLabelOf(earlierPeriod, name, match, locale),
            value: cardOf(earlier).values[0]?.value ?? '',
          },
          ...heldOf(earlierPeriod, history),
        ]
      : []
  // Said only on a chart that draws the earlier line, which the missing day is a gap in.
  const unmatched =
    earlierPeriod === null && name !== null ? [noMatchingOf(period, -months, match, locale)] : []
  return {
    title: period.grouping === 'week' ? spanOf(period, locale) : periodNameOf(period),
    values: [...card.values, ...heldOf(period, history), ...earlierFigure, ...unmatched],
  }
}
