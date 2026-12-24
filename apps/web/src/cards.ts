import {
  type ChannelDay,
  type ChannelHistory,
  type ChartCard,
  type RevenueAmounts,
  type RevenueRefusal,
  rpmRevenueOf,
  type VideoRevenue,
} from '@creator-analytics/api-types'
import type { ChangeLine } from './card-change.ts'
import type { Figure } from './Figures.tsx'
import { ctrTextOf, historyText } from './history.ts'
import { everyMetric, type MetricSet, rpmShownIn } from './metric-set.ts'
import { timeLabelOf } from './retention.ts'
import { revenueText, rpmLineOf, rpmOf, wrappableMoneyTextOf } from './revenue.ts'
import { noDataLabel } from './video-list.ts'
import { watchHoursTextOf } from './watch-hours.ts'

/**
 * A headline number in its box: the label, the number, and an optional smaller line under it. Or,
 * with `message`, a sentence in place of the number, which can end in a button that gives revenue
 * consent.
 */
export interface Card extends Figure {
  /**
   * The **Change** line right under the number (`changeLineOf`, stillstats#248): its text, its
   * bracketed percent and the words a screen reader reads. `null` keeps the line, empty, on a card
   * that shows no figure of its own. Absent where the summary holds no place for it
   * (`changeShownOf`), as on lifetime or with the comparison off, and where the answer carries no
   * earlier range, as from an API image before it, when the card holds the place empty.
   */
  change?: ChangeLine | null
  detail?: string
  /**
   * A smaller line under `detail`, or under the number with none: the text it shows, and the words a
   * screen reader reads in its place, with "times" for the "×" sign or "about" for the "~".
   * `null` keeps the line's place, empty, at zero engaged views.
   */
  ratio?: RatioLine | null
  /** The text is a sentence, not a number. */
  message?: true
  /** The text of a button under the message, which opens the revenue consent screen. */
  consentButton?: string
  /**
   * The chart the card toggles (stillstats#290). It toggles only while the screen draws that chart
   * (`ChartCardChoice.charts`), so the views card's views chart only on the channel summary
   * (stillstats#293). A card with a message has none, so it never chooses a chart.
   */
  chart?: ChartCard
  /**
   * The chart the `detail` line chooses there, apart from the card's own: the revenue card's RPM
   * line chooses the RPM chart (creator-analytics#356). Absent with no `detail`.
   */
  detailChart?: ChartCard
}

/** A card that never carries a consent button, so the cards show it with no consent handler. */
export type NoConsentCard = Card & { consentButton?: never }

// The card text is approved word for word in creator-analytics#76. Change it only with Nick.
// The revenue label is approved word for word in creator-analytics#54.
export const cardLabels = {
  engagedViews: 'Engaged views',
  watchHours: 'Watch hours',
  estimatedRevenue: 'Estimated revenue',
  // Drafted for stillstats#133, for Nick's approval word for word: the names the video list's
  // columns and the sponsor report already give these numbers.
  views: 'Views',
  subscribersGained: 'Subscribers gained',
  averageViewDuration: 'Average view duration',
  // The video list's own name for the figure, reused for the channel's card (stillstats#634), for
  // Nick's approval word for word as the card's label.
  averageViewPercentage: 'Average viewed',
  // The spec's name for the card (stillstats#152), for Nick's approval word for word.
  subscribers: 'Subscribers',
}

/** The smaller line under engaged views, such as "1,234 views". */
export function viewsLineOf(views: number, locale?: string): string {
  return `${views.toLocaleString(locale)} ${views === 1 ? 'view' : 'views'}`
}

/**
 * A line that shows `text`, which a screen reader reads as `spoken`: words in place of a sign it may
 * not read so, as "times" for the "×" or "about" for the "~".
 */
export interface RatioLine {
  text: string
  spoken: string
}

/**
 * The line under the views line, such as "Views are 1.6× engaged views": views over engaged views,
 * with one decimal place in the locale's digits. None at zero engaged views.
 */
export function ratioLineOf(
  views: number,
  engagedViews: number,
  locale?: string,
): RatioLine | null {
  if (engagedViews === 0) return null
  const multiple = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(views / engagedViews)
  // The line is approved word for word on 2026-10-19, in creator-analytics#242. Change it only with
  // Nick.
  return {
    text: `Views are ${multiple}× engaged views`,
    spoken: `Views are ${multiple} times engaged views`,
  }
}

/**
 * Engaged views, with the views as the smaller line under them, and how many times engaged views
 * the views are as a second smaller line, whose place stays empty at zero engaged views.
 */
export function engagedViewsCardOf(
  { engagedViews, views }: Pick<ChannelDay, 'engagedViews' | 'views'>,
  locale?: string,
): Card {
  return {
    label: cardLabels.engagedViews,
    text: engagedViews.toLocaleString(locale),
    detail: viewsLineOf(views, locale),
    ratio: ratioLineOf(views, engagedViews, locale),
    chart: 'engagedViews',
  }
}

/** YouTube's minutes watched, as watch hours. */
export function watchHoursCardOf(minutes: number, locale?: string): Card {
  return {
    label: cardLabels.watchHours,
    text: watchHoursTextOf(minutes, locale),
    chart: 'watchTime',
  }
}

/**
 * The channel's views, whose chart, the views chart, it toggles on the channel summary
 * (stillstats#293). A video's detail screen's charts (`detailCharts`) never hold it.
 */
export function viewsCardOf(views: number, locale?: string): Card {
  return { label: cardLabels.views, text: views.toLocaleString(locale), chart: 'views' }
}

/**
 * The subscribers the channel gained, YouTube's own total, whose chart, the subscribers gained
 * chart, it toggles on the channel summary (stillstats#294).
 */
export function subscribersGainedCardOf(subscribersGained: number, locale?: string): Card {
  return {
    label: cardLabels.subscribersGained,
    text: subscribersGained.toLocaleString(locale),
    chart: 'subscribersGained',
  }
}

/**
 * YouTube's average view duration, in minutes and seconds, as the retention screen and the sponsor
 * report show a time, whose chart, the average view duration chart, it toggles on the channel
 * summary (stillstats#295).
 */
export function averageViewDurationCardOf(seconds: number, locale?: string): Card {
  return {
    label: cardLabels.averageViewDuration,
    text: timeLabelOf(seconds, locale),
    chart: 'averageViewDuration',
  }
}

/**
 * A percent (22.5 for 22.5%) in the locale's percent with up to one decimal place, as the video
 * list writes one, in full past 100%, as "134.2%". It is rounded to a tenth in its own unit, with
 * the binary error of the scaling cleared first, so 40.05 shows as 40.1%.
 */
export function averageViewedTextOf(percent: number, locale?: string): string {
  const tenths = Math.round(Number((percent * 10).toFixed(6)))
  return (tenths / 1000).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 })
}

/**
 * YouTube's own average view percentage for the channel (stillstats#634), whose chart, the Average
 * viewed chart, it toggles on the channel summary (stillstats#635). Nothing grades or colours it
 * (ADR 0011).
 */
export function averageViewedCardOf(percent: number, locale?: string): Card {
  return {
    label: cardLabels.averageViewPercentage,
    text: averageViewedTextOf(percent, locale),
    chart: 'averageViewPercentage',
  }
}

/**
 * A number in the locale's compact notation with up to three significant figures, as "87.6K", or
 * with `long`, in the words a screen reader reads, as "87.6 thousand".
 */
function compactOf(value: number, locale?: string, long?: 'long'): string {
  return new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumSignificantDigits: 3,
    ...(long && { compactDisplay: long }),
  }).format(value)
}

/**
 * YouTube's own subscriber thresholds, in order: the 1,000 subscribers of the YouTube Partner
 * Program, then the four Creator Awards' plaques. The list is closed (ADR 0026): a threshold
 * Stillstats invents would be a target, which ADR 0011 refuses. Sources, read 2026-12-04: Google's
 * Creator Awards help page (support.google.com/youtube/answer/7682560) and YouTube Partner Program
 * help page (support.google.com/youtube/answer/72851).
 */
const subscriberThresholds = [
  { at: 1_000 },
  { at: 100_000, plaque: 'Silver' },
  { at: 1_000_000, plaque: 'Gold' },
  { at: 10_000_000, plaque: 'Diamond' },
  { at: 100_000_000, plaque: 'Red Diamond' },
] as const

/**
 * How far the next of YouTube's subscriber thresholds is, the smallest one above the total, as a
 * plain distance from the total as given: under 1,000 exact, as "412 to 1,000 subscribers"; from
 * 1,000 compact after a tilde, as "~12.4K to a Silver plaque", which a screen reader reads as "about
 * 12.4 thousand to a Silver plaque". None from 100,000,000, the last threshold.
 */
function thresholdLineOf(total: number, locale?: string): RatioLine | undefined {
  const next = subscriberThresholds.find(({ at }) => at > total)
  if (!next) return undefined
  const distance = next.at - total
  // The line is stillstats#153's own wording, approved there word for word. Change it only with
  // Nick.
  if (!('plaque' in next)) {
    const exact = new Intl.NumberFormat(locale)
    const text = `${exact.format(distance)} to ${exact.format(next.at)} subscribers`
    return { text, spoken: text }
  }
  return {
    text: `~${compactOf(distance, locale)} to a ${next.plaque} plaque`,
    spoken: `about ${compactOf(distance, locale, 'long')} to a ${next.plaque} plaque`,
  }
}

/**
 * The channel's subscriber total, YouTube's own figure (stillstats#152): from 1,000 in the locale's
 * compact notation with up to three significant figures, as "87.6K", since YouTube rounds it down
 * to three; under 1,000 the exact number. Under it, how far the next of YouTube's own subscriber
 * thresholds is (stillstats#153, `thresholdLineOf`), with no line from 100,000,000. Its chart is
 * the net subscribers chart, which it toggles on the channel summary (stillstats#294). With no
 * total, as when Google
 * answers no statistics, the app's "No data" as a sentence, with no line and no chart.
 */
export function subscribersCardOf(total: number | undefined, locale?: string): Card {
  const label = cardLabels.subscribers
  if (total === undefined) return { label, text: noDataLabel, message: true }
  const text = total < 1000 ? total.toLocaleString(locale) : compactOf(total, locale)
  const line = thresholdLineOf(total, locale)
  const chart = 'subscribers'
  return line ? { label, text, ratio: line, chart } : { label, text, chart }
}

export function revenueReportedIn(days: Pick<ChannelDay, 'estimatedRevenue'>[]): boolean {
  return days.some(({ estimatedRevenue }) => !!estimatedRevenue)
}

export function withoutRevenue<Day extends Partial<RevenueAmounts>>({
  estimatedRevenue: _,
  estimatedAdRevenue: __,
  estimatedRedPartnerRevenue: ___,
  ...day
}: Day): Omit<Day, keyof RevenueAmounts> {
  return day
}

/**
 * Which revenue an RPM counts: the whole estimated revenue, or with `adsAndPremiumOnly`, the RPM
 * switch on, ads and YouTube Premium only. Off by default.
 */
export interface RpmOptions {
  adsAndPremiumOnly?: boolean
}

/** The revenue card's options: the RPM switch and the metric set (stillstats#124). */
export type CardOptions = RpmOptions & { metrics?: MetricSet }

/**
 * Estimated revenue in the answer's currency, the channel's or one video's, with RPM as the smaller
 * line when there are engaged views. Without revenue consent, a message and a button that gives it;
 * for a channel outside the YouTube Partner Program, a message saying YouTube reports no revenue for
 * it. When YouTube reports no revenue over the answer's date range, a message saying so in place of
 * "$0.00": Google answers a channel outside the program with zeros as often as with a 403 (Nick's
 * walk of 2026-10-10), and no YouTube API says whether a channel is in it. With the RPM switch on
 * (`adsAndPremiumOnly`), the RPM line counts only ads and YouTube Premium; off by default. The RPM
 * line shows only when the metric set (`metrics`, every metric by default) holds RPM (`rpmShownIn`,
 * stillstats#124), so never in Revenue only; without it the card shows its number with
 * no RPM line, and every message as with it (stillstats#102).
 */
export function revenueCardOf(
  // A channel's revenue fits too: a video's, with the no-format and every-format amounts added.
  revenue: VideoRevenue | RevenueRefusal,
  engagedViews: number,
  revenueReported: boolean,
  locale?: string,
  { adsAndPremiumOnly = false, metrics = everyMetric }: CardOptions = {},
): Card {
  const label = cardLabels.estimatedRevenue
  if (revenue.refusal) {
    return revenue.refusal === 'consent_missing'
      ? {
          label,
          text: revenueText.consentMissing,
          message: true,
          consentButton: revenueText.consentButton,
        }
      : { label, text: revenueText.notMonetized, message: true }
  }
  if (!revenueReported) return noRevenueCardOf()
  const rpm = rpmShownIn(metrics)
    ? rpmOf(rpmRevenueOf(revenue, adsAndPremiumOnly), engagedViews)
    : null
  return {
    label,
    text: wrappableMoneyTextOf(revenue.estimatedRevenue, revenue.currency, locale),
    ...(rpm === null
      ? {}
      : { detail: rpmLineOf(rpm, revenue.currency, locale), detailChart: 'rpm' as const }),
    chart: 'revenue',
  }
}

/**
 * The revenue card when YouTube reports no revenue over the date range: a message saying so in
 * place of a number. A video's detail in Revenue only shows it too when its answer carries no
 * revenue at all (stillstats#104).
 */
export function noRevenueCardOf(): Card {
  return { label: cardLabels.estimatedRevenue, text: revenueText.noRevenue, message: true }
}

/**
 * The impressions and CTR cards of a range the history holds no day of, before its start or after
 * its newest day: a sentence saying so on each in place of a number, which would read as none.
 */
export function unheldHistoryCardsOf(): Card[] {
  return [historyText.impressions, historyText.ctr].map((label) => ({
    label,
    text: historyText.noStoredHistory,
    message: true,
  }))
}

/**
 * The stored history's impressions over the range, the channel's or one video's, with the partial
 * label, "N of M days", as its smaller line when the history holds only some of the range's days.
 */
export function impressionsCardOf(
  history: Pick<ChannelHistory, 'impressions'>,
  partial: string | null,
  locale?: string,
): NoConsentCard {
  return {
    label: historyText.impressions,
    text: history.impressions.toLocaleString(locale),
    ...(partial === null ? {} : { detail: partial }),
    chart: 'impressions',
  }
}

/**
 * The channel's or one video's CTR over the range (ADR 0013), with the partial label as its smaller
 * line as the impressions card has it; with no impressions, a sentence saying so in place of a rate.
 */
export function ctrCardOf(
  history: Pick<ChannelHistory, 'ctr'>,
  partial: string | null,
  locale?: string,
): NoConsentCard {
  const label = historyText.ctr
  const detail = partial === null ? {} : { detail: partial }
  if (history.ctr === null)
    return { label, text: historyText.noImpressions, ...detail, message: true }
  return { label, text: ctrTextOf(history.ctr, locale), ...detail, chart: 'ctr' }
}
