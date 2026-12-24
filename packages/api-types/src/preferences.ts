import type { RevenueCurrency } from './currencies.ts'
import type { Layout } from './layouts.ts'

/** How many videos a page of the video list shows. */
export const pageSizes = [10, 25, 50] as const
export type PageSize = (typeof pageSizes)[number]

/** How the views chart draws its days: each day on its own, or each day added to the days before. */
export const chartModes = ['daily', 'aggregate'] as const
export type ChartMode = (typeof chartModes)[number]

/**
 * How the channel summary's charts group their days into points: each day, or each Monday-to-Sunday
 * week, calendar month or calendar quarter.
 */
export const chartGroupings = ['day', 'week', 'month', 'quarter'] as const
export type ChartGrouping = (typeof chartGroupings)[number]

/**
 * The charts' cards, in the fixed chart order: the order the charts stack in, the address and the
 * saved chart choice list them in, and the one-chart screen picks the first of a choice by.
 */
export const chartCards = [
  'engagedViews',
  'watchTime',
  'revenue',
  'rpm',
  'views',
  // The subscribers gained card's chart, and the Subscribers card's net subscribers chart, gained
  // less lost by day (stillstats#294).
  'subscribersGained',
  // The average view duration card's chart, YouTube's own figure for each day (stillstats#295).
  'averageViewDuration',
  // The Average viewed card's chart, YouTube's own figure for each day (stillstats#635).
  'averageViewPercentage',
  'impressions',
  'ctr',
  'subscribers',
] as const
export type ChartCard = (typeof chartCards)[number]

/**
 * The charts the old single `chartCard` takes: the six charts before the views chart
 * (stillstats#293). The database's check on the column holds only these, and the API still accepts
 * only these from a web app of an earlier release. A chart added after them is a chart choice's
 * alone.
 */
export const singleChartCards = [
  'engagedViews',
  'watchTime',
  'revenue',
  'rpm',
  'impressions',
  'ctr',
] as const satisfies readonly ChartCard[]
export type SingleChartCard = (typeof singleChartCards)[number]

/** Which videos the video list shows: the public ones only, or the unlisted and private ones too. */
export const visibilities = ['public', 'all'] as const
export type Visibility = (typeof visibilities)[number]

/** How the web app draws: light, dark, or as the system draws. */
export const themes = ['light', 'dark', 'system'] as const
export type Theme = (typeof themes)[number]

/**
 * Which numbers the web app shows: every one, or the estimated revenue alone. A display choice
 * outside any channel, so it applies to each of the user's channels.
 */
export const viewPreferences = ['everything', 'revenue'] as const
/**
 * @deprecated The view came before the layout, which replaced it. The web app derives it from the
 * layout and saves it beside the layout only so the previous release's images, which read it, show
 * the creator's latest choice. The saved view is still read by the server's `/app/*` preload
 * (`apps/api/src/web-entry.ts`). The remove release one release after the layouts release
 * (stillstats#122), stillstats#134, drops it and every read of it. What `studio_link_opened`
 * reports in its place is stillstats#190's decision.
 */
export type ViewPreference = (typeof viewPreferences)[number]

/**
 * A user's preferences, saved on the server outside any channel: the display choices, the
 * dismissals of the sidebar's support and upgrade prompts, and the "What's new" marker. An absent
 * key means the default, but the answer always carries the two keys `preferencesAnswerOf` adds.
 */
export interface Preferences {
  pageSize?: PageSize
  viewsColumn?: boolean
  watchTimeColumn?: boolean
  revenueColumn?: boolean
  /**
   * Whether the numbers table and the video list show the revenue source columns: ads, YouTube
   * Premium and other sources. One choice for both. Hidden by default.
   */
  revenueSources?: boolean
  /**
   * Whether every RPM counts only ads and YouTube Premium, leaving other sources (memberships and
   * Supers) out. Off by default, and RPM then counts the whole estimated revenue.
   */
  rpmAdsAndPremiumOnly?: boolean
  chartMode?: ChartMode
  /**
   * The chart choice: the set of charts the creator chose, in the fixed chart order of
   * `chartCards`. An empty set means every chart turned off. Unsaved, the web app reads the old
   * `chartCard` as a set of one (stillstats#289). A choice saves this set alone (stillstats#298).
   */
  chartChoice?: ChartCard[]
  /**
   * The one chart a screen too small to stack the charts showed, before the chart choice became a
   * set. Read only: the web app no longer writes it (stillstats#298), so `PreferencesUpdate` leaves
   * it out, and reads a saved one with no chart choice as a set of one, since a creator who has not
   * pressed a chart since the set holds only this. The API still accepts it from a web app of an
   * earlier release still open in a tab.
   */
  chartCard?: SingleChartCard
  /**
   * Whether each metric card shows its change against the earlier range, the same number of days
   * just before the chosen range. On by default.
   */
  compareToEarlierRange?: boolean
  /** How the channel summary's charts group their days. By day by default. */
  chartGrouping?: ChartGrouping
  /** The currency revenue shows in, one of the codes Google's Analytics API documents. */
  currency?: RevenueCurrency
  visibility?: Visibility
  /** The web app's theme. An absent theme means System, which follows the system's own. */
  theme?: Theme
  /**
   * The view: Everything or Revenue only. The web app reads the layout instead, and keeps writing
   * the view beside it only so the previous release's images, which read the view, show the
   * creator's latest choice. A later remove release drops it (stillstats#126).
   */
  view?: ViewPreference
  /**
   * The current layout: the channel summary's cards, the Audience and Retention switches, and
   * where it came from, a built-in layout or a saved layout. The metric set is read from its metric cards. Every user who existed at
   * migration 0051 holds one; a user created after it holds none until they choose one. "Reset
   * preferences" sets it to a copy of Everything.
   */
  layout?: Layout
  /** Whether the sidebar is open, at 48rem and up. Open by default. */
  sidebarOpen?: boolean
  /**
   * Set once the creator hides the sidebar's support item, with its x or "Hide". The web app sends
   * `true`, the server stamps the time, and the answer carries `true`, never the time. Only "Reset
   * preferences" clears it, so the type is `true` rather than a boolean an update could undo.
   */
  supportPromptDismissed?: true
  /**
   * Set once the creator hides the sidebar's "Upgrade" item, with its x or "Hide", as the support
   * prompt's dismissal is: the web app sends `true`, the server stamps the time, the answer carries
   * `true`, and only "Reset preferences" clears it (creator-analytics#907).
   */
  upgradePromptDismissed?: true
  /**
   * The "What's new" marker: the newest app version whose highlights the user has seen, such as
   * `2026.11.9`. The API accepts only an app version the build holds a release note for. Unset, the
   * user has seen none, and only "Reset preferences" clears it.
   */
  whatsNewMarker?: string
}

/**
 * The two preferences every answer carries, at these values when unsaved, since the API reads them
 * for the channel summary (stillstats#245).
 */
const answeredPreferenceDefaults = {
  compareToEarlierRange: true,
  chartGrouping: 'day',
} as const satisfies Preferences

/** The preferences as the API answers them: the saved ones, with the two it always carries. */
export function preferencesAnswerOf(saved: Preferences): PreferencesAnswer {
  return { ...answeredPreferenceDefaults, ...saved }
}

/**
 * GET, PUT and DELETE /api/me/preferences: the values now saved, with the comparison switch and the
 * chart grouping at their defaults when unsaved. DELETE answers a copy of the Everything layout,
 * the one value a reset leaves, with those two at their defaults.
 */
export type PreferencesAnswer = Preferences

/**
 * The body of PUT /api/me/preferences the web app sends: the values to save. A key left out keeps
 * its value. The old `chartCard` is no key the app writes (stillstats#298).
 */
export type PreferencesUpdate = Omit<Preferences, 'chartCard'>
