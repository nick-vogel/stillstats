// Test only: `app-*.test.ts` renders App against this stand-in for the API. No production file
// imports it.

import './without-owner-stacks.ts'
import { CSPProvider } from '@base-ui/react/csp-provider'
import {
  type AdminFeedbackMessage,
  type AdminGrant,
  type AdminGrantRequest,
  type AgeGroup,
  type AppBootstrap,
  type AudienceAnswer,
  type AudienceRetentionPoint,
  type AudienceWindow,
  adminFeedbackPageSize,
  adminGrantMaxBlocks,
  appliedCopyOf,
  type BlockPreviewAnswer,
  type BlockRemovalPreviewAnswer,
  type ChannelSummaryAnswer,
  type City,
  type ClientSettingsAnswer,
  type Country,
  type Device,
  type EntitlementsAnswer,
  type Gender,
  type ListedChannel,
  type MeAnswer,
  type OperatingSystem,
  type Preferences,
  type PublishDayVideo,
  preferencesAnswerOf,
  type RangeBounds,
  type RetentionCurvesAnswer,
  type SavedLayout,
  type SponsorReportAnswer,
  type SponsorReportFigure,
  type StoredRetentionCurve,
  type SubscriberSplit,
  type SummaryUpload,
  type SummaryUploadsAnswer,
  type SummaryWindow,
  type SupportAnswer,
  savedLayoutLimit,
  sponsorFigures,
  sponsorHistoryFigures,
  type UpgradeAnswer,
  type UsState,
  type VideoDetailAnswer,
  type VideoFormatFilter,
  type VideoListAnswer,
  type VideoRow,
  type VideoWindow,
  videoFormatFilters,
  videoWindows,
  windowsAfterPublish,
  type YearReportAnswer,
  type YearReportMetric,
  type YearTotals,
  yearDaysOf,
  yearReportChoiceOf,
  yearsOf,
  yearsOnViewOf,
} from '@creator-analytics/api-types'
import { suiteFlags } from '@creator-analytics/api-types/testing'
import { act, createElement, Profiler, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { vi } from 'vitest'
import { App } from './App.tsx'
// Preload lazy route modules in the test environment so React.lazy resolves within settle()'s
// microtasks instead of waiting on Vite's first-hit disk transform.
import './AdminFeedback.tsx'
import './AdminGrants.tsx'
import './Audience.tsx'
import './CustomRangeCalendar.tsx'
import './Feedback.tsx'
import './LaunchChart.tsx'
import './MetricCharts.tsx'
import './RetentionComparison.tsx'
import './Settings.tsx'
import './SponsorReport.tsx'
import './Upgrade.tsx'
import './VideoDetail.tsx'
import './WhatsNew.tsx'
import './YearReport.tsx'
import { readClientSettings } from './client-settings.ts'
import { boundsOf } from './custom-range.ts'
import { compareToEarlierRangeOf } from './preferences.ts'
import { windowOptions } from './windows.ts'

export const fakeChannel: ListedChannel = {
  id: 'c-1',
  youtubeChannelId: 'UC1234567890',
  title: 'Example Creator',
  handle: '@example_creator',
  revenueConsentedAt: null,
}

export const fakeVideo: VideoRow = {
  id: 'video-1',
  title: 'A video',
  thumbnailUrl: null,
  thumbnails: [],
  durationSeconds: 754,
  publishedAt: '2026-10-01T16:00:00.000Z',
  scheduled: false,
  privacy: 'public',
  format: 'video',
  engagedViews: 1200,
  views: 1500,
  averageViewPercentage: 42.5,
  subscribersGained: 7,
  estimatedMinutesWatched: 738,
  awaitingProcessing: false,
}

// The name starts with another letter than the email, so a test can tell which field the avatar
// letter comes from. The account is created after every fixture release (apps/web/test/fixtures/),
// so a test sees no "What's new" banner unless it sets an earlier creation.
const me: MeAnswer = {
  email: 'nick@example.com',
  name: 'Ada',
  createdAt: '2026-11-10T12:00:00.000Z',
}

/** The nine figures over a window, each from `n`. */
function sponsorNumbersOf(n: number): SponsorReportAnswer['windows'][number]['numbers'] {
  return {
    views: n,
    engagedViews: n - 300,
    estimatedMinutesWatched: n / 2,
    averageViewDuration: 184,
    averageViewPercentage: 42.5,
    likes: n / 20,
    comments: n / 100,
    shares: n / 300,
    subscribersGained: n / 150,
  }
}

/**
 * The sponsor report every video's report answers: `fakeVideo`, published on 2026-10-01, with the
 * last processed day 2026-10-10, so its first 7 days are whole and its first 14 and 30 hold 10.
 */
export const fakeSponsorReport: SponsorReportAnswer = {
  video: {
    id: fakeVideo.id,
    title: fakeVideo.title,
    thumbnailUrl: fakeVideo.thumbnailUrl,
    thumbnails: fakeVideo.thumbnails,
    publishedAt: fakeVideo.publishedAt,
    scheduled: fakeVideo.scheduled,
  },
  figures: [...sponsorFigures],
  windows: [
    { days: 7, numbers: sponsorNumbersOf(1500) },
    { days: 14, numbers: sponsorNumbersOf(2100), partial: { days: 10, of: 14 } },
    { days: 30, numbers: sponsorNumbersOf(2400), partial: { days: 10, of: 30 } },
  ],
  lastProcessedDay: '2026-10-10',
  awaitingProcessing: false,
  fetchedAt: '2026-10-13T09:00:00.000Z',
  fromCache: false,
}

const freshness = {
  lastProcessedDay: '2026-10-04',
  creationDay: '2019-02-28',
  fetchedAt: '2026-10-07T09:00:00.000Z',
  fromCache: false,
}

/** The bounds the fake's answers give its one channel: its creation day and last processed day. */
export const fakeBounds: RangeBounds = boundsOf(freshness)

function windowOf<W extends VideoWindow>(
  query: URLSearchParams,
  windows: readonly W[],
): W | 'last28' {
  const window = query.get('window')
  return windows.find((each) => each === window) ?? 'last28'
}

const summaryWindows = videoWindows.filter(
  (window): window is SummaryWindow => !windowsAfterPublish.some((each) => each === window),
)

/** The summary's average view percentage for the query's format, or nothing when none is set. */
function averageViewPercentageOf(
  byFormat: FakeApi['summaryAverageViewPercentage'],
  query: URLSearchParams,
): Pick<ChannelSummaryAnswer, 'averageViewPercentage'> {
  const format = videoFormatFilters.find((each) => each === query.get('format')) ?? 'all'
  const figure = byFormat?.[format]
  return figure === undefined ? {} : { averageViewPercentage: figure }
}

function summaryOf(
  {
    creationDay,
    lastProcessedDay,
    summaryRevenue,
    summaryDays,
    summaryDaysByFormat,
    summaryUploads,
    summaryUploadsPending,
    summaryHistory,
    summaryHistoryPending,
    summarySubscriberTotal,
    summaryEarlier,
    summaryEveryFormatSubscribers,
    summaryAverageViewPercentage,
    preferences,
    fromCache,
  }: Pick<
    FakeApi,
    | 'creationDay'
    | 'lastProcessedDay'
    | 'summaryRevenue'
    | 'summaryDays'
    | 'summaryDaysByFormat'
    | 'summaryUploads'
    | 'summaryUploadsPending'
    | 'summaryHistory'
    | 'summaryHistoryPending'
    | 'summarySubscriberTotal'
    | 'summaryEarlier'
    | 'summaryEveryFormatSubscribers'
    | 'summaryAverageViewPercentage'
    | 'preferences'
    | 'fromCache'
  >,
  query: URLSearchParams,
): ChannelSummaryAnswer {
  // Answer the query's format when a test supplies format days or whole-channel subscribers.
  const format =
    summaryEveryFormatSubscribers === undefined && !summaryDaysByFormat
      ? 'all'
      : (videoFormatFilters.find((each) => each === query.get('format')) ?? 'all')
  return {
    window: windowOf(query, summaryWindows),
    format,
    engagedViews: 1200,
    views: 1500,
    estimatedMinutesWatched: 738,
    subscribersGained: 46,
    averageViewDuration: 212,
    ...averageViewPercentageOf(summaryAverageViewPercentage, query),
    revenue: summaryRevenue,
    daily: summaryDaysByFormat?.[format] ?? summaryDays,
    ...(summaryUploadsPending && query.get('uploads') === 'when-cached' && format === 'all'
      ? { uploadsPending: true as const }
      : { uploads: summaryUploads }),
    ...(summaryHistory ? { history: summaryHistory } : {}),
    ...(summaryHistoryPending ? { historyPending: summaryHistoryPending } : {}),
    ...(summarySubscriberTotal === undefined ? {} : { subscriberTotal: summarySubscriberTotal }),
    ...(format !== 'all' && summaryEveryFormatSubscribers
      ? { everyFormatSubscribers: summaryEveryFormatSubscribers }
      : {}),
    ...(summaryEarlier && compareToEarlierRangeOf(preferences) ? { earlier: summaryEarlier } : {}),
    ...freshness,
    lastProcessedDay,
    creationDay,
    fromCache,
  }
}

const audienceWindows = summaryWindows.filter(
  (window): window is AudienceWindow => window !== 'lifetime',
)

function audienceOf(
  {
    creationDay,
    lastProcessedDay,
    countries,
    usStates,
    cities,
    ageGroups,
    genders,
    devices,
    operatingSystems,
    subscriberSplit,
    fromCache,
  }: FakeApi,
  query: URLSearchParams,
): AudienceAnswer {
  const format = videoFormatFilters.find((each) => each === query.get('format'))
  return {
    window: windowOf(query, audienceWindows),
    format: format ?? ('all' satisfies VideoFormatFilter),
    countries,
    usStates,
    cities,
    ageGroups,
    genders,
    devices,
    operatingSystems,
    subscriberSplit,
    ...freshness,
    lastProcessedDay,
    creationDay,
    fromCache,
  }
}

/**
 * The Year report of the query's year, or of the newest year without one, by the API's own rules for
 * its days and years. Each year answers `yearTotals`' own, or with none, zeros.
 */
function yearReportOf(
  { creationDay, lastProcessedDay, yearTotals, fromCache }: FakeApi,
  query: URLSearchParams,
): YearReportAnswer {
  const bounds = { creationDay, lastProcessedDay }
  const years = yearsOf(bounds)
  const selected = years.find((year) => String(year) === query.get('year')) ?? years[0] ?? 0
  const totalsOf = (year: number) => yearTotals[year] ?? noYearTotals
  const totals = totalsOf(selected)
  return {
    ...freshness,
    ...bounds,
    fromCache,
    years,
    selected: {
      ...yearDaysOf(selected, selected, bounds),
      totals: totals === 'refused' ? noYearTotals : totals,
    },
    earlier: yearsOnViewOf(selected, bounds)
      .filter((year) => year !== selected)
      .map((year) => {
        const each = totalsOf(year)
        const days = yearDaysOf(year, selected, bounds)
        return each === 'refused'
          ? { ...days, refusal: 'google_failed' as const }
          : { ...days, totals: each }
      }),
  }
}

/**
 * The Year report routes' answer, or undefined for any other route: the report, alike for each of
 * `channels`, and the channel's own stored metrics, which a PUT replaces by the API's own rule.
 */
function yearReportAnswerOf(
  api: FakeApi,
  { method, path, query, body }: FakeRequest,
): Answer | undefined {
  const [, channelId = '', screen] =
    /^\/api\/channels\/([^/]+)\/(year-report|year-report-metrics)$/.exec(path) ?? []
  if (screen === undefined) return undefined
  if (!api.channels.some(({ id }) => id === channelId)) {
    return { status: 404, body: { refusal: 'not_connected' } }
  }
  if (method === 'GET' && screen === 'year-report') {
    return { status: 200, body: yearReportOf(api, query) }
  }
  if (method === 'GET') {
    return { status: 200, body: { metrics: api.yearReportChoices[channelId] ?? null } }
  }
  if (method !== 'PUT' || screen === 'year-report') return undefined
  const metrics = yearReportChoiceOf(body)
  if (!metrics) return { status: 400, body: { error: 'invalid_metric' } }
  api.yearReportChoices[channelId] = metrics
  return { status: 200, body: { metrics } }
}

const noYearTotals: YearTotals = {
  views: 0,
  engagedViews: 0,
  estimatedMinutesWatched: 0,
  averageViewDuration: 0,
  averageViewPercentage: 0,
  likes: 0,
  comments: 0,
  shares: 0,
  subscribersGained: 0,
  subscribersLost: 0,
  revenue: { refusal: 'consent_missing' },
}

function videoListOf(
  {
    creationDay,
    lastProcessedDay,
    videos,
    pageCount,
    listRevenue,
    publishDayTop,
    listHistory,
    newestHistoryAverage,
    fromCache,
  }: FakeApi,
  query: URLSearchParams,
): VideoListAnswer {
  const listWindow = windowOf(query, videoWindows)
  const isAfterPublish = windowsAfterPublish.some((each) => each === listWindow)
  return {
    videos,
    window: listWindow,
    page: Number(query.get('page') ?? 1),
    pageSize: 10,
    pageCount,
    revenue: listRevenue,
    ...(isAfterPublish ? { publishDayTop } : {}),
    ...(listHistory ? { history: listHistory } : {}),
    ...(listHistory && isAfterPublish && newestHistoryAverage ? { newestHistoryAverage } : {}),
    ...freshness,
    lastProcessedDay,
    creationDay,
    fromCache,
  }
}

function videoDetailOf(
  video: VideoRow,
  {
    creationDay,
    lastProcessedDay,
    days,
    retention,
    detailRevenue,
    playability,
    trafficSources,
    detailHistory,
    fromCache,
  }: Pick<
    FakeApi,
    | 'creationDay'
    | 'lastProcessedDay'
    | 'days'
    | 'retention'
    | 'detailRevenue'
    | 'playability'
    | 'trafficSources'
    | 'detailHistory'
    | 'fromCache'
  >,
  query: URLSearchParams,
): VideoDetailAnswer {
  const detailWindow = windowOf(query, videoWindows)
  const isAfterPublish = windowsAfterPublish.some((each) => each === detailWindow)
  // The API answers the newest average in a window after publish only.
  const history = detailHistory && (isAfterPublish ? detailHistory : withoutAverage(detailHistory))
  const {
    id,
    title,
    thumbnailUrl,
    thumbnails,
    publishedAt,
    scheduled,
    durationSeconds,
    format,
    privacy,
  } = video
  return {
    video: {
      id,
      title,
      thumbnailUrl,
      thumbnails,
      publishedAt,
      scheduled,
      durationSeconds,
      format,
      privacy,
      embeddable: playability[id]?.embeddable ?? true,
      madeForKids: playability[id]?.madeForKids ?? false,
    },
    window: detailWindow,
    totals: {
      engagedViews: 1200,
      views: 1500,
      averageViewPercentage: 42.5,
      subscribersGained: 7,
      estimatedMinutesWatched: 738,
    },
    days,
    audienceRetention: retention,
    trafficSources,
    subscriberSplit: {
      subscribed: { engagedViews: 300, views: 400 },
      unsubscribed: { engagedViews: 900, views: 1100 },
    },
    sincePublish: { rows: [] },
    awaitingProcessing: video.awaitingProcessing,
    ...(detailRevenue ? { revenue: detailRevenue } : {}),
    ...(history ? { history } : {}),
    ...freshness,
    lastProcessedDay,
    creationDay,
    fromCache,
  }
}

/** A video's history without its newest average, as a calendar window answers it. */
function withoutAverage({
  newestAverage: _,
  ...history
}: NonNullable<VideoDetailAnswer['history']>): VideoDetailAnswer['history'] {
  return history
}

/**
 * The curves read's answer: each listed id's stored curve, or a video of the list not read yet,
 * and the count still to read. An id of no video in `videos` or `retentionCurves` is refused, as
 * the API refuses a video the channel does not hold.
 */
function retentionCurvesOf(
  { retentionCurves, retentionUnread, retentionRefusal, videos }: FakeApi,
  query: URLSearchParams,
): Answer {
  if (retentionRefusal) return { status: 403, body: retentionRefusal }
  const ids = query.get('ids')?.split(',') ?? []
  const curves = ids.map((id): StoredRetentionCurve | undefined => {
    const stored = retentionCurves.find(({ video }) => video.id === id)
    if (stored) return stored
    const listed = videos.find((video) => video.id === id)
    return (
      listed && {
        video: {
          id,
          title: listed.title,
          durationSeconds: listed.durationSeconds,
          publishedAt: listed.publishedAt,
        },
        readAt: null,
        points: [],
      }
    )
  })
  if (curves.some((curve) => curve === undefined)) {
    return { status: 404, body: { refusal: 'video_not_found' } }
  }
  return {
    status: 200,
    body: {
      curves: curves.filter((curve) => curve !== undefined),
      unread: retentionUnread,
    } satisfies RetentionCurvesAnswer,
  }
}

/** A request the app made: its method, path, query string and JSON body, if any. */
export interface FakeRequest {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
}

/**
 * How a request fails: the API answers 500, or the answer given, such as a 429 with its error, or
 * the connection drops and `fetch` rejects.
 */
export type Failure = 'status' | 'network' | { status: number; body: unknown }

/** A request held until the test lets it through or fails it. */
export interface Held {
  release(): void
  fail(how?: Failure): void
}

export interface FakeApi {
  /** The signed-in account `GET /api/me` answers: created 2026-11-10 unless set. */
  me: MeAnswer
  /**
   * The preferences the server holds, which a save changes and a reset clears to the Everything
   * layout alone: a copy of Everything under those `installFakeApi` was given, unless set.
   */
  preferences: Preferences
  /**
   * The saved layouts the server holds (stillstats#131), in the order they were saved: none unless
   * set. A create, a rename, a save and a delete change them as the API does.
   */
  savedLayouts: SavedLayout[]
  /**
   * The channels `GET /api/channels` answers: `fakeChannel` alone unless set. A disconnect removes
   * the channel, as the server does.
   */
  channels: ListedChannel[]
  /** The channel's videos, on one page, each with its detail: `fakeVideo` unless set. */
  videos: VideoRow[]
  /** How many pages the list answers it has, each listing `videos`: 1 unless set. */
  pageCount: number
  /** The days every video's detail answers in every window: two unless set. */
  days: VideoDetailAnswer['days']
  /** The retention points every video's detail answers: none unless set, so no chart draws. */
  retention: AudienceRetentionPoint[]
  /**
   * Whether a video's detail answers it embeddable and made for kids, by video id: embeddable and
   * not made for kids unless set.
   */
  playability: Record<string, { embeddable?: boolean; madeForKids?: boolean }>
  /**
   * The revenue every video's detail answers, or why it carries none: absent unless set, so the
   * detail shows no revenue card and no revenue chart. Set `days` with the revenue fields along
   * with it, as the API puts them on every day exactly when the revenue answered.
   */
  detailRevenue?: VideoDetailAnswer['revenue']
  /**
   * The channel summary's revenue, or why it carries none: `consent_missing` unless set, as
   * `fakeChannel` has no revenue consent. Set `channels` to a channel with consent, and
   * `summaryDays` with the revenue fields, along with a revenue, as the API answers.
   */
  summaryRevenue: ChannelSummaryAnswer['revenue']
  /** The channel's creation day, which every answer carries: `fakeBounds`' unless set. */
  creationDay: string | null
  /** The channel's last processed day, which every answer carries: `fakeBounds`' unless set. */
  lastProcessedDay: string
  /**
   * The totals the Year report answers for each year, or `refused` for one Google failed: none
   * unless set, when a year answers zeros and no revenue consent.
   */
  yearTotals: Record<number, YearTotals | 'refused'>
  /**
   * Each channel's stored Year report metrics, by channel id, which a PUT of the choice sets: none
   * unless set, when the read answers `metrics: null`, as the API does.
   */
  yearReportChoices: Record<string, YearReportMetric[]>
  /** The days the channel summary answers in every window: none unless set, so no chart draws. */
  summaryDays: ChannelSummaryAnswer['daily']
  /**
   * The days the channel summary answers for a format, in place of `summaryDays`: absent unless
   * set. Set, the answer follows the query's format.
   */
  summaryDaysByFormat?: Partial<Record<VideoFormatFilter, ChannelSummaryAnswer['daily']>>
  /** The uploads the channel summary answers in every window: none unless set, so no marker draws. */
  summaryUploads: SummaryUpload[]
  /**
   * Whether the channel's uploads list is out of the cache, so a summary asked for its uploads only
   * when cached answers `uploadsPending` in their place (stillstats#883). Off unless set.
   */
  summaryUploadsPending?: boolean
  /**
   * The whole channel's subscribers gained and lost by day, which a format's summary answers
   * (stillstats#294). Unset, the summary answers every format whatever the query; set, it answers
   * the query's format, and with a format these days, or with null none, as when their read was
   * refused.
   */
  summaryEveryFormatSubscribers?: ChannelSummaryAnswer['everyFormatSubscribers'] | null
  /**
   * A paid channel's stored history, which the channel summary answers in every window: absent
   * unless set, as for a free channel; with `purgeDate`, an ended channel's. Set `summaryDays` with
   * the history fields on the days it holds along with it, as the API answers.
   */
  summaryHistory?: ChannelSummaryAnswer['history']
  /** Whether the channel summary answers a Pro channel whose history holds no day yet. */
  summaryHistoryPending?: ChannelSummaryAnswer['historyPending']
  /**
   * The channel's subscriber total, which the channel summary answers in every window: absent
   * unless set, as when Google answers no statistics.
   */
  summarySubscriberTotal?: number
  /**
   * The earlier range the channel summary answers in every window while the stored
   * `compareToEarlierRange` is on, as the API reads it, which the cards' change reads
   * (stillstats#248), and with its `daily`, the charts' earlier line (stillstats#281): absent
   * unless set, as with the comparison off.
   */
  summaryEarlier?: ChannelSummaryAnswer['earlier']
  /**
   * YouTube's own average view percentage the channel summary answers for each format the query
   * asks for, a percent as Google gives it (stillstats#634): 42.5 with no format chosen by default
   * (`installFakeApi`). A format the record leaves out is answered without the figure; delete the
   * record for an answer with none at all, as the previous API image's.
   */
  summaryAverageViewPercentage?: Partial<Record<VideoFormatFilter, number>>
  /**
   * A paid channel's history ends, which the list answers in every window: absent unless set, as
   * for a free channel. Set `videos` with the history fields on every row along with it, as the
   * API answers.
   */
  listHistory?: VideoListAnswer['history']
  /**
   * The newest uploads' average impressions and CTR, which the list answers with `listHistory` in
   * a window after publish only, as the API does: absent unless set.
   */
  newestHistoryAverage?: VideoListAnswer['newestHistoryAverage']
  /**
   * The stored retention curves the curves read answers, by video: none unless set, so a picked
   * video of `videos` answers as not read yet.
   */
  retentionCurves: StoredRetentionCurve[]
  /** The published uploads the curves read counts as never read: 0 unless set. */
  retentionUnread: number
  /**
   * The refusal the curves read answers with a 403, such as a free channel's
   * `sort_without_history`, and with it the video list read with `withRetentionCurve` answers
   * `filter_without_history`: none unless set, a paid channel's answer.
   */
  retentionRefusal?: { error: 'sort_without_history' }
  /**
   * The sponsor report every video in `videos` answers: `fakeSponsorReport` unless set, narrowed
   * to `sponsorChoice` when one is stored.
   */
  sponsorReport: SponsorReportAnswer
  /**
   * The channel's stored sponsor report figures, which a PUT of the choice sets: none unless set.
   * The report then answers only them, impressions and CTR only when `sponsorReport.history` is
   * set, as the API does.
   */
  sponsorChoice?: SponsorReportFigure[]
  /** The traffic sources every video's detail answers in every window: none unless set. */
  trafficSources: VideoDetailAnswer['trafficSources']
  /**
   * A paid channel's history every video's detail answers, its newest average in a window after
   * publish only, as the API does: absent unless set, as for a free channel. Set
   * `trafficSources` with the history fields along with it.
   */
  detailHistory?: VideoDetailAnswer['history']
  /**
   * The list's revenue, or why it carries none: `consent_missing` unless set, as `fakeChannel` has
   * no revenue consent. Set `channels` to a channel with consent along with a revenue, as the API
   * answers.
   */
  listRevenue: VideoListAnswer['revenue']
  /**
   * The publish day top the list answers in a window after publish, as the API does, and in no
   * other window: none unless set. A video here has no detail unless it is in `videos` too.
   */
  publishDayTop: PublishDayVideo[]
  /** The countries the Audience answer holds in every window and format: three unless set. */
  countries: Country[]
  /** The US states the Audience answer holds in every window and format: three unless set. */
  usStates: UsState[]
  /** The cities the Audience answer holds in every window and format: three unless set. */
  cities: City[]
  /** The age groups the Audience answer holds in every window and format: three unless set. */
  ageGroups: AgeGroup[]
  /** The genders the Audience answer holds in every window and format: three unless set. */
  genders: Gender[]
  /** The devices the Audience answer holds in every window and format: three unless set. */
  devices: Device[]
  /**
   * The operating systems the Audience answer holds in every window and format: three unless set.
   */
  operatingSystems: OperatingSystem[]
  /** The subscriber split the Audience answer holds in every window and format: one unless set. */
  subscriberSplit: SubscriberSplit | null
  /**
   * The support answer: no link and no prompt unless set, as with Stripe not configured. Its
   * prompt is off while `preferences` hold a dismissal, as the server answers.
   */
  support: SupportAnswer
  /**
   * The entitlements answer: Pro not offered, no blocks, each channel the creator's own and free,
   * and nothing they may subscribe or manage, unless set, as with Pro not configured. The user's
   * Checkout, `POST /api/me/checkout`, answers `fakeCheckoutUrl`, and their Customer Portal,
   * `POST /api/me/portal`, `fakePortalUrl`. A pick, `PUT /api/channels/:channelId/pro-pick`, makes
   * an owned channel paid and picked while a slot of the paid or granted blocks is free and
   * answers 409 `no_free_slot` while none is; an unpick, `DELETE`, makes it free and unpicked with
   * `fakePurgeDate`. Both answer the changed entitlements. The block preview, `GET /api/me/block-preview`, answers
   * `fakeBlockPreviewOf` one block more while `canAddBlock`, and 409 `removal_pending` while a removal is, `not_subscribed` otherwise;
   * an add, `POST /api/me/blocks`, of one block more at the preview's proration date raises
   * `blocks` and answers it, of any other count answers 409 `blocks_changed`, and of any other
   * proration date 400 `invalid_blocks`. The removal preview, `GET /api/me/block-removal`,
   * answers `fakeBlockRemovalOf` the answer while `canRemoveBlock`, and 409 `last_block` for one
   * paid block, `removal_pending` while one is pending, `not_subscribed` otherwise; a removal,
   * `POST`, of one block less with exactly `leave` of the Pro channels pends it until
   * `fakePeriodEnd`, marks those channels and answers the changed entitlements, with 409
   * `blocks_changed` or `picks_changed` otherwise; its undo, `DELETE`, clears it, or answers 409
   * `no_removal` with none (stillstats#23).
   */
  entitlements: EntitlementsAnswer
  /**
   * What the channel's upgrade route answers: the comparisons a subscription today would have.
   * Unset, the route answers 404, as with Pro not configured.
   */
  upgrade?: UpgradeAnswer
  /**
   * The client settings, public as the API answers them: production's, with a version, its
   * release page, a commit, an OpenPanel client ID and no flag on, unless set.
   */
  clientSettings: ClientSettingsAnswer
  /**
   * The feedback messages the admin routes answer, newest first, for a creator on the allowlist:
   * unset, every admin route answers 404, as it does for anyone not on it. A set of "Done" keeps an
   * earlier time, else takes `fakeDoneAt`, and a clear empties it, as the server does.
   */
  adminFeedback?: AdminFeedbackMessage[]
  /**
   * The Pro grants the Grants tab's routes answer, newest first, for a creator on the allowlist
   * (stillstats#24): unset, every grant route answers 404, as it does for anyone not on it. A grant
   * posted to an email of `adminGrantUsers` goes first, made at `fakeGrantCreatedAt`; a body that
   * breaks a rule, an end day not after `fakeGrantToday` among them, answers 400 `invalid_grant`,
   * and any other email 404 `unknown_email`. A removal of an unknown grant answers 404 `not_found`.
   * Each change answers the whole list, with every grant's `grantedBlocks` summed again.
   */
  adminGrants?: AdminGrant[]
  /** The users a grant may go to, by email, each with their paid blocks: none unless set. */
  adminGrantUsers?: Record<string, number>
  /**
   * Whether the summary, the list, a video's detail and Audience answer from the API's cache:
   * false, as a read from Google, unless set.
   */
  fromCache: boolean
  /** Every request the app made, oldest first. A feedback message's body is among them. */
  requests: FakeRequest[]
  /**
   * Holds the next request to `route`, such as `PUT /api/me/preferences`, until the test settles
   * it. The answer reads the fake's state at release, unless `answerAt` is `'request'`, which reads
   * it when the request arrives, as a server that answers slowly would.
   */
  hold(route: string, options?: { answerAt?: 'request' | 'release' }): Held
  /** Fails the next request to `route`. */
  failNext(route: string, how?: Failure): void
}

interface Answer {
  status: number
  body: unknown
}

/** The plans' prices an upgrade answer carries: $7 a month and $70 a year (ADR 0022). */
export const fakePrices: UpgradeAnswer['prices'] = {
  monthly: { amount: 700, currency: 'usd' },
  annual: { amount: 7000, currency: 'usd' },
}

/** Where the fake API's Checkout sends the creator. */
export const fakeCheckoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_fake'

/** Where the fake API's Customer Portal sends the creator. */
export const fakePortalUrl = 'https://billing.stripe.com/p/session/test_fake'

/**
 * What the fake API's block preview answers for the count after the add: $7 a month, and $3.50
 * charged now for the rest of the period, prorated from 2026-12-02, to 2026-12-17.
 */
export function fakeBlockPreviewOf(blocks: number): BlockPreviewAnswer {
  return {
    blocks,
    plan: 'monthly',
    price: { amount: 700, currency: 'usd' },
    prorated: { amount: 350, currency: 'usd' },
    prorationDate: Date.UTC(2026, 11, 2, 12) / 1000,
    periodEnd: '2026-12-17T12:00:00.000Z',
  }
}

/** The block routes' answer, or undefined for any other route. */
function blockAnswerOf(api: FakeApi, { method, path, body }: FakeRequest): Answer | undefined {
  const route = `${method} ${path}`
  if (route !== 'GET /api/me/block-preview' && route !== 'POST /api/me/blocks') return undefined
  const entitlements = api.entitlements
  if (!entitlements.canAddBlock) {
    const refusal = entitlements.removal ? 'removal_pending' : 'not_subscribed'
    return { status: 409, body: { refusal } }
  }
  const next = entitlements.blocks + 1
  const previewed = fakeBlockPreviewOf(next)
  if (method === 'GET') return { status: 200, body: previewed }
  const requested = body as { blocks?: unknown; prorationDate?: unknown } | null
  if (requested?.prorationDate !== previewed.prorationDate) {
    return { status: 400, body: { error: 'invalid_blocks' } }
  }
  if (requested.blocks !== next) return { status: 409, body: { refusal: 'blocks_changed' } }
  api.entitlements = { ...entitlements, blocks: next, canRemoveBlock: next >= 2 }
  return { status: 200, body: { blocks: next } }
}

/** The end of the paid period the fake API's block removal takes effect at. */
export const fakePeriodEnd = '2026-12-17T12:00:00.000Z'

/**
 * What the fake API's removal preview answers for the entitlements: one block less at
 * `fakePeriodEnd`, the picked owned channels the newest first, as the answer lists the oldest
 * first, and how many of them the slots left of the paid and granted blocks cannot hold.
 */
export function fakeBlockRemovalOf(entitlements: EntitlementsAnswer): BlockRemovalPreviewAnswer {
  const granted = entitlements.grants.reduce((total, grant) => total + grant.blocks, 0)
  const channels = entitlements.channels
    .filter(({ owner, picked, tier }) => owner && picked && tier === 'paid')
    .map(({ channelId }) => channelId)
    .reverse()
  const slotsLeft = (entitlements.blocks - 1 + granted) * 4
  return {
    blocks: entitlements.blocks - 1,
    periodEnd: fakePeriodEnd,
    leave: Math.max(0, channels.length - slotsLeft),
    channels,
  }
}

/** The block removal routes' answer, or undefined for any other route. */
function blockRemovalAnswerOf(
  api: FakeApi,
  { method, path, body }: FakeRequest,
): Answer | undefined {
  if (path !== '/api/me/block-removal') return undefined
  const entitlements = api.entitlements
  if (method === 'DELETE') {
    if (!entitlements.removal) return { status: 409, body: { refusal: 'no_removal' } }
    api.entitlements = {
      ...entitlements,
      removal: null,
      canAddBlock: true,
      canRemoveBlock: entitlements.blocks >= 2,
      channels: entitlements.channels.map((each) => ({ ...each, leavesAt: null })),
    }
    return { status: 200, body: api.entitlements }
  }
  if (method !== 'GET' && method !== 'POST') return undefined
  if (!entitlements.canRemoveBlock) {
    const refusal = entitlements.removal
      ? 'removal_pending'
      : entitlements.blocks === 1
        ? 'last_block'
        : 'not_subscribed'
    return { status: 409, body: { refusal } }
  }
  const preview = fakeBlockRemovalOf(entitlements)
  if (method === 'GET') return { status: 200, body: preview }
  const { blocks, leaving } = (body ?? {}) as { blocks?: unknown; leaving?: unknown }
  if (blocks !== preview.blocks) return { status: 409, body: { refusal: 'blocks_changed' } }
  const chosen = Array.isArray(leaving) ? (leaving as string[]) : []
  if (chosen.length !== preview.leave || chosen.some((id) => !preview.channels.includes(id))) {
    return { status: 409, body: { refusal: 'picks_changed' } }
  }
  api.entitlements = {
    ...entitlements,
    removal: { blocks: preview.blocks, endsAt: fakePeriodEnd },
    canAddBlock: false,
    canRemoveBlock: false,
    channels: entitlements.channels.map((each) => ({
      ...each,
      leavesAt: chosen.includes(each.channelId) ? fakePeriodEnd : null,
    })),
  }
  return { status: 200, body: api.entitlements }
}

/** The purge date the fake API's unpick gives the channel it takes out of Pro. */
export const fakePurgeDate = '2026-12-26T12:00:00.000Z'

const proPickPattern = /^\/api\/channels\/([^/]+)\/pro-pick$/

/** The pick routes' answer, or undefined for any other route. */
function proPickAnswerOf(api: FakeApi, { method, path }: FakeRequest): Answer | undefined {
  const channelId = proPickPattern.exec(path)?.[1]
  if (!channelId || (method !== 'PUT' && method !== 'DELETE')) return undefined
  const entitlements = api.entitlements
  const channel = entitlements.channels.find((each) => each.channelId === channelId)
  if (!channel) return { status: 404, body: { refusal: 'not_connected' } }
  if (!channel.owner) return { status: 403, body: { refusal: 'not_owner' } }
  const pick = method === 'PUT'
  if (channel.picked === pick) return { status: 200, body: entitlements }
  const granted = entitlements.grants.reduce((total, grant) => total + grant.blocks, 0)
  if (pick && entitlements.slotsInUse >= (entitlements.blocks + granted) * 4) {
    return { status: 409, body: { refusal: 'no_free_slot' } }
  }
  const changed = pick
    ? { ...channel, tier: 'paid' as const, picked: true, purgeDate: null }
    : { ...channel, tier: 'free' as const, picked: false, purgeDate: fakePurgeDate }
  api.entitlements = {
    ...entitlements,
    slotsInUse: entitlements.slotsInUse + (pick ? 1 : -1),
    channels: entitlements.channels.map((each) => (each === channel ? changed : each)),
  }
  return { status: 200, body: api.entitlements }
}

/** The Google page the fake API answers a sign-in or a connect with. */
export const fakeGoogleUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=fake'

/** The time the fake API's admin routes set as a message's "Done" time. */
export const fakeDoneAt = '2026-11-15T13:00:00.000Z'

const doneRoutePattern = /^\/api\/admin\/feedback\/([^/]+)\/done$/

/** The admin routes' answer, or undefined for any other route. */
function adminAnswerOf(api: FakeApi, { method, path, query }: FakeRequest): Answer | undefined {
  const messages = api.adminFeedback
  if (!messages || !path.startsWith('/api/admin/')) return undefined
  if (method === 'GET' && path === '/api/admin/feedback') {
    const kept = query.get('open') === 'true' ? messages.filter((m) => m.doneAt === null) : messages
    const page = Number(query.get('page') ?? 1)
    const start = (page - 1) * adminFeedbackPageSize
    return {
      status: 200,
      body: {
        messages: kept.slice(start, start + adminFeedbackPageSize),
        pageCount: Math.ceil(kept.length / adminFeedbackPageSize),
      },
    }
  }
  const id = doneRoutePattern.exec(path)?.[1]
  const index = messages.findIndex((message) => message.id === id)
  const message = messages[index]
  if ((method === 'PUT' || method === 'DELETE') && message) {
    const doneAt = method === 'PUT' ? (message.doneAt ?? fakeDoneAt) : null
    const changed = { ...message, doneAt }
    api.adminFeedback = messages.map((each, place) => (place === index ? changed : each))
    return { status: 200, body: changed }
  }
  return undefined
}

/** The day the fake API's grant routes take as today, in UTC. */
export const fakeGrantToday = '2026-11-27'

/** The time the fake API's grant routes give a new grant. */
const fakeGrantCreatedAt = '2026-11-27T12:00:00.000Z'

const grantRoutePattern = /^\/api\/admin\/grants\/([^/]+)$/

/** Whether a grant's body keeps every rule the API checks. */
function isValidGrant(body: unknown): body is AdminGrantRequest {
  const { email, blocks, endsOn } = (body ?? {}) as Partial<Record<string, unknown>>
  return (
    typeof email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    Number.isInteger(blocks) &&
    (blocks as number) >= 1 &&
    (blocks as number) <= adminGrantMaxBlocks &&
    (endsOn === null ||
      (typeof endsOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endsOn) && endsOn > fakeGrantToday))
  )
}

/** The grants with each one's `grantedBlocks` the sum of its user's grants, as the API answers. */
function summedGrantsOf(grants: AdminGrant[]): AdminGrant[] {
  return grants.map((grant) => ({
    ...grant,
    grantedBlocks: grants
      .filter(({ email }) => email === grant.email)
      .reduce((total, { blocks }) => total + blocks, 0),
  }))
}

/** The grant routes' answer, or undefined for any other route. */
function adminGrantsAnswerOf(
  api: FakeApi,
  { method, path, body }: FakeRequest,
): Answer | undefined {
  const grants = api.adminGrants
  if (!grants) return undefined
  const changed = (after: AdminGrant[], status = 200): Answer => {
    api.adminGrants = summedGrantsOf(after)
    return { status, body: { grants: api.adminGrants } }
  }
  if (path === '/api/admin/grants' && method === 'GET') return { status: 200, body: { grants } }
  if (path === '/api/admin/grants' && method === 'POST') {
    if (!isValidGrant(body)) return { status: 400, body: { error: 'invalid_grant' } }
    const paidBlocks = api.adminGrantUsers?.[body.email]
    if (paidBlocks === undefined) return { status: 404, body: { error: 'unknown_email' } }
    const grant: AdminGrant = {
      // The request's place among every request the app made, so no two grants share an ID.
      id: `00000000-0000-4000-8000-${String(api.requests.length).padStart(12, '0')}`,
      email: body.email,
      blocks: body.blocks,
      endsAt: body.endsOn === null ? null : `${body.endsOn}T00:00:00.000Z`,
      createdAt: fakeGrantCreatedAt,
      paidBlocks,
      grantedBlocks: body.blocks,
    }
    return changed([grant, ...grants], 201)
  }
  const id = grantRoutePattern.exec(path)?.[1]
  if (id !== undefined && method === 'DELETE') {
    if (!grants.some((grant) => grant.id === id)) {
      return { status: 404, body: { error: 'not_found' } }
    }
    return changed(grants.filter((grant) => grant.id !== id))
  }
  return undefined
}

const savedLayoutRoutePattern = /^\/api\/me\/layouts\/([^/]+)$/

/** Whether `name` is held by one of the saved layouts other than `id`, in any case, as the API checks. */
function layoutNameTaken(api: FakeApi, name: string, id?: string): boolean {
  const lower = name.toLowerCase()
  return api.savedLayouts.some((each) => each.id !== id && each.name.toLowerCase() === lower)
}

/**
 * The saved layout routes' answer (stillstats#131), or undefined for any other route. The fake
 * trusts the web app's bodies, which the API's own tests check, and keeps the case-insensitive name
 * rule, the ceiling on how many a creator holds, and the 404 of an id it does not hold.
 */
function savedLayoutsAnswerOf(
  api: FakeApi,
  { method, path, body }: FakeRequest,
): Answer | undefined {
  const taken: Answer = { status: 409, body: { error: 'layout_name_taken' } }
  if (path === '/api/me/layouts' && method === 'GET') {
    return { status: 200, body: { layouts: api.savedLayouts } }
  }
  if (path === '/api/me/layouts' && method === 'POST') {
    const { name, layout } = body as Omit<SavedLayout, 'id'>
    if (api.savedLayouts.length >= savedLayoutLimit) {
      return { status: 409, body: { error: 'layout_limit_reached' } }
    }
    if (layoutNameTaken(api, name)) return taken
    // The request's place among every request the app made, so no two layouts share an ID.
    const id = `00000000-0000-4000-9000-${String(api.requests.length).padStart(12, '0')}`
    const saved: SavedLayout = { id, name: name.trim(), layout }
    api.savedLayouts = [...api.savedLayouts, saved]
    return { status: 201, body: saved }
  }
  const id = savedLayoutRoutePattern.exec(path)?.[1]
  if (id === undefined) return undefined
  const held = api.savedLayouts.find((each) => each.id === id)
  if (!held) return { status: 404, body: { error: 'not_found' } }
  if (method === 'PUT') {
    const change = body as Partial<Omit<SavedLayout, 'id'>>
    if (change.name !== undefined && layoutNameTaken(api, change.name, id)) return taken
    const updated: SavedLayout = {
      ...held,
      ...(change.name === undefined ? {} : { name: change.name.trim() }),
      ...(change.layout === undefined ? {} : { layout: change.layout }),
    }
    api.savedLayouts = api.savedLayouts.map((each) => (each.id === id ? updated : each))
    return { status: 200, body: updated }
  }
  if (method === 'DELETE') {
    api.savedLayouts = api.savedLayouts.filter((each) => each.id !== id)
    return { status: 200, body: { layouts: api.savedLayouts } }
  }
  return undefined
}

function answerOf(api: FakeApi, { method, path, query, body }: FakeRequest): Answer {
  const route = `${method} ${path}`
  const ok = (answer: unknown): Answer => ({ status: 200, body: answer })
  if (route === 'GET /api/client-settings') return ok(api.clientSettings)
  if (route === 'GET /api/me') return ok(api.me)
  if (route === 'DELETE /api/me') return ok({ revokedAtGoogle: true })
  if (route === 'GET /api/channels') return ok({ channels: api.channels })
  if (route === 'GET /api/me/preferences') return ok(preferencesAnswerOf(api.preferences))
  if (route === 'GET /api/me/support') {
    const dismissed = api.preferences.supportPromptDismissed === true
    return ok(dismissed ? { ...api.support, prompt: false } : api.support)
  }
  if (route === 'GET /api/me/entitlements') return ok(api.entitlements)
  if (route === 'POST /api/me/checkout') return ok({ url: fakeCheckoutUrl })
  if (route === 'POST /api/me/portal') return ok({ url: fakePortalUrl })
  const pickAnswer = proPickAnswerOf(api, { method, path, query, body })
  if (pickAnswer) return pickAnswer
  const blockAnswer = blockAnswerOf(api, { method, path, query, body })
  if (blockAnswer) return blockAnswer
  const removalAnswer = blockRemovalAnswerOf(api, { method, path, query, body })
  if (removalAnswer) return removalAnswer
  if (route === 'PUT /api/me/preferences') {
    api.preferences = { ...api.preferences, ...(body as Preferences) }
    return ok(preferencesAnswerOf(api.preferences))
  }
  if (route === 'DELETE /api/me/preferences') {
    api.preferences = { layout: appliedCopyOf('everything') }
    return ok(preferencesAnswerOf(api.preferences))
  }
  const savedLayoutsAnswer = savedLayoutsAnswerOf(api, { method, path, query, body })
  if (savedLayoutsAnswer) return savedLayoutsAnswer
  if (route === 'POST /api/auth/sign-out') return ok({})
  if (route === 'POST /api/auth/sign-in/google' || route === 'POST /api/channels/connect') {
    return ok({ url: fakeGoogleUrl })
  }
  if (route === `POST /api/channels/${fakeChannel.id}/revenue-consent`) {
    return ok({ url: fakeGoogleUrl })
  }
  if (route === 'POST /api/feedback') return { status: 201, body: null }
  const admin = adminAnswerOf(api, { method, path, query, body })
  if (admin) return admin
  const adminGrants = adminGrantsAnswerOf(api, { method, path, query, body })
  if (adminGrants) return adminGrants
  const disconnected = api.channels.find(({ id }) => path === `/api/channels/${id}/disconnect`)
  if (method === 'POST' && disconnected) {
    api.channels = api.channels.filter((channel) => channel !== disconnected)
    const kept = api.entitlements.channels.filter(({ channelId }) => channelId !== disconnected.id)
    api.entitlements = {
      ...api.entitlements,
      canSubscribe: api.entitlements.canSubscribe && kept.some(({ owner }) => owner),
      slotsInUse: kept.filter(({ owner, tier }) => owner && tier === 'paid').length,
      channels: kept,
    }
    return ok({ revokedAtGoogle: true })
  }
  const yearReport = yearReportAnswerOf(api, { method, path, query, body })
  if (yearReport) return yearReport
  const channelPath = `/api/channels/${fakeChannel.id}`
  if (route === `GET ${channelPath}/summary`) {
    return ok(
      query.get('uploads') === 'only'
        ? ({ uploads: api.summaryUploads } satisfies SummaryUploadsAnswer)
        : summaryOf(api, query),
    )
  }
  if (route === `GET ${channelPath}/audience`) return ok(audienceOf(api, query))
  if (route === `GET ${channelPath}/retention-curves`) return retentionCurvesOf(api, query)
  if (
    route === `GET ${channelPath}/videos` &&
    api.retentionRefusal &&
    query.get('withRetentionCurve') === 'true'
  ) {
    return { status: 403, body: { error: 'filter_without_history' } }
  }
  if (route === `GET ${channelPath}/videos`) return ok(videoListOf(api, query))
  if (route === `GET ${channelPath}/upgrade` && api.upgrade) return ok(api.upgrade)
  const reported = api.videos.some(
    ({ id }) => path === `${channelPath}/videos/${id}/sponsor-report`,
  )
  if (method === 'GET' && reported) return ok(sponsorReportOf(api))
  if (route === `PUT ${channelPath}/sponsor-figures`) {
    api.sponsorChoice = (body as { figures: SponsorReportFigure[] }).figures
    return ok({ figures: api.sponsorChoice })
  }
  const video = api.videos.find(({ id }) => path === `${channelPath}/videos/${id}`)
  if (method === 'GET' && video) return ok(videoDetailOf(video, api, query))
  return { status: 404, body: { error: 'not_found' } }
}

/** The sponsor report narrowed to the stored choice, as the API answers it. */
function sponsorReportOf({ sponsorReport, sponsorChoice }: FakeApi): SponsorReportAnswer {
  if (!sponsorChoice) return sponsorReport
  const figures = sponsorChoice.filter(
    (figure) =>
      sponsorReport.history !== undefined ||
      !(sponsorHistoryFigures as readonly string[]).includes(figure),
  )
  return {
    ...sponsorReport,
    figures,
    windows: sponsorReport.windows.map((window) => ({
      ...window,
      numbers: Object.fromEntries(
        Object.entries(window.numbers).filter(([figure]) =>
          (figures as readonly string[]).includes(figure),
        ),
      ),
    })),
  }
}

function responseOf({ status, body }: Answer): Response {
  // A plain object, not a Response, so the body is read in a microtask the test's `act` flushes.
  return { ok: status < 400, status, json: async () => body } as Response
}

/** The Date range picker's trigger button in the controls bar, or null when absent. */
export function dateRangeTriggerIn(container: HTMLElement): HTMLButtonElement | null {
  return container.querySelector<HTMLButtonElement>(
    '.controls-bar button[aria-label^="Date range,"]',
  )
}

/**
 * Puts the fake API in place with the channel's `bounds` and `preferences` saved, for the date
 * range picker's tests.
 */
export function pickerApi(
  bounds: { lastProcessedDay: string; creationDay: string | null } = {
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
  },
  preferences: Preferences = {},
): FakeApi {
  const api = installFakeApi(preferences)
  api.lastProcessedDay = bounds.lastProcessedDay
  api.creationDay = bounds.creationDay
  return api
}

/**
 * Makes `locale` the reader's, as the browser's would be: every date the page formats without
 * naming a locale follows it. The test's `vi.restoreAllMocks` puts the runtime's back.
 */
export function readerLocale(locale: string): void {
  const NativeDateTimeFormat = Intl.DateTimeFormat
  // A class, as the app builds a format with `new`.
  class ReaderDateTimeFormat extends NativeDateTimeFormat {
    constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      super(locales ?? locale, options)
    }
  }
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    ReaderDateTimeFormat as unknown as typeof Intl.DateTimeFormat,
  )
  const nativeToLocaleDateString = Date.prototype.toLocaleDateString
  vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (
    this: Date,
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions,
  ) {
    return nativeToLocaleDateString.call(this, locales ?? locale, options)
  })
}

/** Presses `element` and lets what it starts land. */
export async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click()
  })
  await settle()
}

/** happy-dom's own window API, which sets the viewport its media queries read. */
export function setViewport(viewport: { width: number; height: number }): void {
  ;(
    window as unknown as { happyDOM: { setViewport(size: typeof viewport): void } }
  ).happyDOM.setViewport(viewport)
}

/** The date range picker's field on the page, or null when absent. */
export function pickerField(): HTMLButtonElement | null {
  return dateRangeTriggerIn(document.body)
}

/** The date range picker's field, failing the test when the page has none. */
export function requirePickerField(): HTMLButtonElement {
  const field = pickerField()
  if (!field) throw new Error('No Date range picker trigger')
  return field
}

/** The open date range picker, its desktop panel or its phone sheet, or null when it is closed. */
export function pickerDialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '[data-slot="date-range-panel"], [data-slot="date-range-sheet"]',
  )
}

/** The open date range picker, failing the test when it is closed. */
export function requirePickerDialog(): HTMLElement {
  const dialog = pickerDialog()
  if (!dialog) throw new Error('No Date range picker dialog')
  return dialog
}

function pickerRowByLabel(dialog: HTMLElement, label: string): HTMLButtonElement | undefined {
  return [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) =>
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() === label,
  )
}

/** Lists the window values offered by the Date range picker in `container`, closing it afterwards. */
export async function pickerWindowsIn(container: HTMLElement): Promise<string[]> {
  const trigger = dateRangeTriggerIn(container)
  if (!trigger) throw new Error('No Date range picker trigger')
  await click(trigger)
  const dialog = requirePickerDialog()
  const valueForLabel = (label: string) => {
    const found = windowOptions.find((option) => option.label === label)?.value
    if (!found) throw new Error(`Unknown window label ${label}`)
    return found
  }
  const recent = [
    ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-recent"] button'),
  ].map((button) =>
    valueForLabel(
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ?? '',
    ),
  )
  const hasCustom = pickerRowByLabel(dialog, 'Custom range') !== undefined
  const afterPublishAction = pickerRowByLabel(dialog, 'After publish')
  let afterPublish: string[] = []
  if (afterPublishAction) {
    await click(afterPublishAction)
    afterPublish = [
      ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-list"] button'),
    ].map((button) =>
      valueForLabel(
        button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ?? '',
      ),
    )
  }
  const close = dialog.querySelector<HTMLButtonElement>('button[aria-label="Close date range"]')
  if (close) await click(close)
  return [...recent, ...(hasCustom ? ['custom'] : []), ...afterPublish]
}

/** Picks `value` in the Date range picker inside `container`. */
export async function choosePickerWindow(container: HTMLElement, value: string): Promise<void> {
  const trigger = dateRangeTriggerIn(container)
  if (!trigger) throw new Error('No Date range picker trigger')
  await click(trigger)
  const dialog = requirePickerDialog()
  const targetLabel = windowOptions.find((option) => option.value === value)?.label
  if (!targetLabel) throw new Error(`Unknown window ${value}`)
  if (value.startsWith('first') && !dialog.textContent?.includes('Day one is the day')) {
    const afterPublish = pickerRowByLabel(dialog, 'After publish')
    if (!afterPublish) throw new Error('No After publish action')
    await click(afterPublish)
  }
  const row = pickerRowByLabel(dialog, targetLabel)
  if (!row) throw new Error(`No picker row "${targetLabel}"`)
  await click(row)
}

/**
 * Puts the fake API in place of `fetch`, answering as the server does for a signed-in creator with
 * one channel and `preferences` saved. The test's `afterEach` undoes it with `vi.unstubAllGlobals`.
 * The creator is one who used Stillstats before layouts: the server holds a copy of Everything
 * under `preferences`, unless they give a layout of their own. A first-run test (stillstats#132)
 * sets `api.preferences = {}` before it renders, as the API holds none for a user created since.
 */
export function installFakeApi(preferences: Preferences = {}): FakeApi {
  const settles = new Map<string, Array<(request: FakeRequest) => Promise<Answer>>>()
  function nextFor(route: string, settle: (request: FakeRequest) => Promise<Answer>) {
    settles.set(route, [...(settles.get(route) ?? []), settle])
  }
  const failed = (how: Failure): Answer => {
    if (how === 'network') throw new TypeError('Failed to fetch')
    return how === 'status' ? { status: 500, body: { error: 'internal' } } : how
  }
  const api: FakeApi = {
    me,
    preferences: { layout: appliedCopyOf('everything'), ...preferences },
    savedLayouts: [],
    channels: [fakeChannel],
    videos: [fakeVideo],
    pageCount: 1,
    days: [
      { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
      { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
    ],
    retention: [],
    retentionCurves: [],
    retentionUnread: 0,
    sponsorReport: fakeSponsorReport,
    trafficSources: [],
    playability: {},
    summaryRevenue: { refusal: 'consent_missing' },
    summaryAverageViewPercentage: { all: 42.5 },
    creationDay: freshness.creationDay,
    lastProcessedDay: freshness.lastProcessedDay,
    yearTotals: {},
    yearReportChoices: {},
    summaryDays: [],
    summaryUploads: [],
    listRevenue: { refusal: 'consent_missing' },
    publishDayTop: [],
    fromCache: false,
    countries: [
      { code: 'US', engagedViews: 3150, views: 4300 },
      { code: 'IN', engagedViews: 1420, views: 2100 },
      { code: 'DE', engagedViews: 640, views: 910 },
    ],
    usStates: [
      { code: 'US-CA', engagedViews: 680, views: 940 },
      { code: 'US-TX', engagedViews: 310, views: 400 },
      { code: 'US-NY', engagedViews: 290, views: 380 },
    ],
    cities: [
      { name: 'Mumbai', engagedViews: 300, views: 600 },
      { name: 'Chicago', engagedViews: 120, views: 200 },
      { name: 'London', engagedViews: 90, views: 150 },
    ],
    ageGroups: [
      { ageGroup: 'age18-24', viewerPercentage: 27.4 },
      { ageGroup: 'age25-34', viewerPercentage: 44.3 },
      { ageGroup: 'age35-44', viewerPercentage: 28.3 },
    ],
    genders: [
      { gender: 'female', viewerPercentage: 37.2 },
      { gender: 'male', viewerPercentage: 62.4 },
      { gender: 'user_specified', viewerPercentage: 0.4 },
    ],
    devices: [
      { deviceType: 'MOBILE', engagedViews: 2400, views: 3300 },
      { deviceType: 'DESKTOP', engagedViews: 1900, views: 2600 },
      { deviceType: 'TV', engagedViews: 300, views: 400 },
    ],
    operatingSystems: [
      { operatingSystem: 'ANDROID', engagedViews: 1500, views: 2000 },
      { operatingSystem: 'WINDOWS', engagedViews: 1300, views: 1800 },
      { operatingSystem: 'IOS', engagedViews: 800, views: 1000 },
    ],
    subscriberSplit: {
      subscribed: { engagedViews: 1300, views: 1700 },
      unsubscribed: { engagedViews: 3300, views: 4600 },
    },
    support: { link: null, prompt: false },
    entitlements: {
      paidTierOffered: false,
      canSubscribe: false,
      canManage: false,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: null,
      cancelsAt: null,
      blocks: 0,
      grants: [],
      slotsInUse: 0,
      channels: [
        {
          channelId: fakeChannel.id,
          tier: 'free',
          owner: true,
          picked: false,
          purgeDate: null,
          canSubscribe: false,
          canManage: false,
          leavesAt: null,
        },
      ],
    },
    clientSettings: {
      environment: 'production',
      version: '2026.11.9',
      commit: 'abc1234',
      releasePath: '/releases/2026.11.9',
      openPanelClientId: 'a-client-id',
      // The suite's flags (`suiteFlags`), as the API's test harness answers them.
      flags: suiteFlags(
        (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env
          .STILLSTATS_SUITE_FLAGS,
      ),
    },
    requests: [],
    hold(route, { answerAt = 'release' } = {}) {
      let settle: (how: Failure | null) => void = () => {}
      const settled = new Promise<Failure | null>((resolve) => {
        settle = resolve
      })
      nextFor(route, async (request) => {
        const early = answerAt === 'request' ? answerOf(api, request) : null
        const how = await settled
        return how === null ? (early ?? answerOf(api, request)) : failed(how)
      })
      return { release: () => settle(null), fail: (how = 'status') => settle(how) }
    },
    failNext(route, how = 'status') {
      nextFor(route, async () => failed(how))
    },
  }
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost')
    const method = init.method ?? 'GET'
    const request: FakeRequest = {
      method,
      path: url.pathname,
      query: url.searchParams,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    }
    api.requests.push(request)
    const route = `${method} ${url.pathname}`
    const [settle, ...rest] = settles.get(route) ?? []
    settles.set(route, rest)
    return responseOf(settle ? await settle(request) : answerOf(api, request))
  })
  return api
}

/** Lets every answer the fake API has given, and the renders they cause, land. */
export async function settle(): Promise<void> {
  for (let round = 0; round < 5; round += 1) {
    await act(async () => {
      for (let tick = 0; tick < 20; tick += 1) await Promise.resolve()
    })
  }
}

export interface RenderedApp {
  container: HTMLElement
  /** The address on view under the web app's base, path and query string. */
  address(): string
  /**
   * The app's text as each render from now on commits it, one entry a commit: a render the next one
   * replaces at once is in it, which `container` no longer shows once `act` returns.
   */
  watchDraws(): string[]
  unmount(): void
}

/**
 * Renders App, as `main.tsx` does with the client settings it reads, under StrictMode and Base UI's CSPProvider, on `address` under
 * the base Vitest gives (`/`), and lets the reads it starts land.
 */
export async function renderApp(address = ''): Promise<RenderedApp> {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.history.replaceState(null, '', `/${address}`)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  // Read before the render, as main.tsx reads it.
  const clientSettings = await readClientSettings()
  let draws: string[] | null = null
  await act(async () => {
    root.render(
      createElement(
        StrictMode,
        null,
        createElement(
          Profiler,
          { id: 'app', onRender: () => draws?.push(container.textContent ?? '') },
          createElement(
            CSPProvider,
            { disableStyleElements: true },
            createElement(App, { landingMessage: null, clientSettings }),
          ),
        ),
      ),
    )
  })
  await settle()
  return {
    container,
    address: () => `${window.location.pathname.slice(1)}${window.location.search}`,
    watchDraws() {
      draws = []
      return draws
    },
    unmount() {
      act(() => root.unmount())
      container.remove()
    },
  }
}

/** The page's bootstrap for the signed-in creator and the channels `api` holds. */
export function bootstrapOf(api: FakeApi): Extract<AppBootstrap, { signedIn: true }> {
  return {
    signedIn: true,
    user: { email: api.me.email, name: api.me.name, createdAt: api.me.createdAt },
    channels: api.channels,
    channelsNeedNames: false,
    preferences: preferencesAnswerOf(api.preferences),
    support: api.support,
    entitlements: api.entitlements,
  }
}

/** Mounts App on the page's own address from a bootstrap, with the errors its root reports. */
export async function mountFromBootstrap(
  initialBootstrap: AppBootstrap,
  clientSettings: ClientSettingsAnswer,
) {
  const caught: unknown[] = []
  const uncaught: unknown[] = []
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container, {
    onCaughtError: (error) => caught.push(error),
    onUncaughtError: (error) => uncaught.push(error),
  })
  await act(async () => {
    root.render(
      createElement(
        StrictMode,
        null,
        createElement(
          CSPProvider,
          { disableStyleElements: true },
          createElement(App, { landingMessage: null, clientSettings, initialBootstrap }),
        ),
      ),
    )
  })
  await settle()
  return {
    container,
    caught,
    uncaught,
    unmount() {
      act(() => root.unmount())
      container.remove()
    },
  }
}

/** The app at a phone's width, and its video list's Filters button. */
export async function renderPhoneFilters(): Promise<{
  app: RenderedApp
  filters: HTMLButtonElement
}> {
  const api = pickerApi()
  api.listHistory = { firstDay: '2026-01-01', newestDay: '2026-12-12' }
  setViewport({ width: 375, height: 812 })
  const app = await renderApp('?window=last28')
  const filters = await vi.waitFor(
    async () => {
      await settle()
      const found = app.container.querySelector<HTMLButtonElement>(
        '.video-list [aria-label="Filters"]',
      )
      if (!found) throw new Error('No Filters button')
      return found
    },
    { timeout: 5000 },
  )
  return { app, filters }
}
