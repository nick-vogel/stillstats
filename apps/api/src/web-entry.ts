import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  type AppBootstrap,
  customRangeOfDays,
  defaultVideoWindow,
  type ListedChannel,
  type PageSize,
  type Preferences,
  pageSizes,
  reachTrafficSourceTypes,
  type VideoFormatFilter,
  type VideoWindow,
  type Visibility,
  videoFormatFilters,
  videoWindows,
  visibilities,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import type { Context } from 'hono'
import type { ApiDependencies } from './app.ts'
import { webAppPath } from './auth.ts'
import { flagsOf } from './flags.ts'
import { isOneOf } from './one-of.ts'
import { readPreferences } from './preferences.ts'
import { entitlementsAnswerOf } from './routes/billing.ts'
import { supportAnswerOf } from './routes/support.ts'
import { allowedWindowsOf } from './window-query.ts'

function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

/** Encodes a JSON payload into a `<meta>` tag so the entry page carries zero inline `<script>` tags. */
function metaJson(name: string, value: unknown): string {
  return `<meta name="${name}" content="${escapeAttr(JSON.stringify(value))}">`
}

/** Sorts that never depend on column switches, revenue consent, or view preference. */
const unconditionalSorts = new Set(['-publishedAt', 'publishedAt'])

function positiveIntOf(value: string | null): number | undefined {
  if (!value || !/^[1-9]\d*$/.test(value)) return undefined
  return Number(value)
}

function pageSizeOfParam(value: string | null): PageSize | undefined {
  const parsed = positiveIntOf(value)
  return parsed !== undefined && (pageSizes as readonly number[]).includes(parsed)
    ? (parsed as PageSize)
    : undefined
}

/**
 * The API paths the requested web app screen will fetch immediately on mount, so `<link rel="preload">`
 * lets the browser fetch data in parallel with the JS bundle. Returns an empty list for any route
 * or parameter combination that the client might rewrite before fetching.
 */
export function preloadUrlsFor(
  requestUrl: string,
  channel: ListedChannel,
  saved: Preferences,
  historyEnabled = true,
  dateRangePicker = false,
): string[] {
  const url = new URL(requestUrl)
  const rawPath = url.pathname.startsWith(webAppPath)
    ? url.pathname.slice(webAppPath.length)
    : url.pathname
  const path = rawPath.replace(/\/+$/, '')
  const search = url.searchParams

  const allowedWindows = allowedWindowsOf(videoWindows, dateRangePicker)
  const rawWindow = search.get('window')
  let window: VideoWindow = defaultVideoWindow
  let range: { from: string; to: string } | undefined
  if (rawWindow === 'custom') {
    const parsedRange = customRangeOfDays(
      search.get('from') ?? undefined,
      search.get('to') ?? undefined,
    )
    if (!parsedRange.ok) return []
    window = 'custom'
    range = parsedRange.range
  } else if (rawWindow !== null && isOneOf(allowedWindows, rawWindow)) {
    window = rawWindow
  }

  const rawFormat = search.get('format')
  const format: VideoFormatFilter =
    rawFormat !== null && isOneOf(videoFormatFilters, rawFormat) ? rawFormat : 'all'

  // Channel screen (/app or /app/)
  if (path === '') {
    const rawVisibility = search.get('visibility')
    const visibility: Visibility =
      rawVisibility !== null && isOneOf(visibilities, rawVisibility)
        ? rawVisibility
        : (saved.visibility ?? 'public')
    const pageSize: PageSize = pageSizeOfParam(search.get('pageSize')) ?? saved.pageSize ?? 10
    const page = positiveIntOf(search.get('page')) ?? 1
    const rawSort = search.get('sort')
    const sort = rawSort ?? '-publishedAt'
    const rawTraffic = search.get('trafficSource')
    const trafficSource =
      rawTraffic !== null && isOneOf(reachTrafficSourceTypes, rawTraffic) ? rawTraffic : undefined
    const minImpressions = positiveIntOf(search.get('minImpressions'))

    const isAfterPublish = isOneOf(windowsAfterPublish, window)
    const isRevenueOnly = saved.view === 'revenue'
    const urls: string[] = []

    // Summary URL matches ChannelSummaryFigures -> summaryQueryOf
    if (!isAfterPublish) {
      const summaryQuery = new URLSearchParams({ window, ...range })
      if (format !== 'all') summaryQuery.set('format', format)
      if (visibility !== 'public') summaryQuery.set('visibility', visibility)
      urls.push(`/api/channels/${channel.id}/summary?${summaryQuery.toString()}`)
    }

    // Video list URL matches VideoList -> videoListQueryOf, only when the client won't rewrite sort/window/filters.
    const hasHistoryFilter = trafficSource !== undefined || minImpressions !== undefined
    const safeForList =
      unconditionalSorts.has(sort) &&
      (!hasHistoryFilter || historyEnabled) &&
      (!isRevenueOnly || (!isAfterPublish && !hasHistoryFilter))
    if (safeForList) {
      const listQuery = new URLSearchParams({
        page: String(page),
        window,
        ...range,
        sort,
        format,
        ...(trafficSource ? { trafficSource } : {}),
        ...(minImpressions !== undefined ? { minImpressions: String(minImpressions) } : {}),
        pageSize: String(pageSize),
        visibility,
      })
      urls.push(`/api/channels/${channel.id}/videos?${listQuery.toString()}`)
    }
    return urls
  }

  // Audience screen (/app/audience)
  if (path === '/audience') {
    if (isOneOf(windowsAfterPublish, window) || window === 'lifetime') return []
    const query = new URLSearchParams({ window, ...range })
    if (format !== 'all') query.set('format', format)
    return [`/api/channels/${channel.id}/audience?${query.toString()}`]
  }

  // Video detail screen (/app/videos/:videoId)
  const videoMatch = /^\/videos\/([^/]+)$/.exec(path)
  if (videoMatch?.[1]) {
    let videoId: string
    try {
      videoId = decodeURIComponent(videoMatch[1])
    } catch {
      return []
    }
    const query = new URLSearchParams({ window, ...range })
    return [`/api/channels/${channel.id}/videos/${encodeURIComponent(videoId)}?${query.toString()}`]
  }

  return []
}

type WebEntryDependencies = Pick<
  ApiDependencies,
  | 'database'
  | 'auth'
  | 'accounts'
  | 'gateway'
  | 'support'
  | 'billing'
  | 'clientSettings'
  | 'reporter'
  | 'webRoot'
>

/**
 * Serves `/app/*` entry HTML with embedded `clientSettings`, local-DB-only session bootstrap, and
 * `<link rel="preload" as="fetch">` hints for the active screen's API reads so the browser starts
 * fetching data in parallel with downloading the JS bundle.
 *
 * Bare HTML fixtures without `</head>` (used in API smoke tests) are returned untouched.
 */
export function createWebEntryHandler(deps: WebEntryDependencies) {
  let cachedIndexHtml: Promise<string> | null = null
  const loadIndexHtml = () => {
    cachedIndexHtml ??= readFile(join(deps.webRoot, 'index.html'), 'utf8').catch((error) => {
      cachedIndexHtml = null
      throw error
    })
    return cachedIndexHtml
  }

  return async (c: Context) => {
    const html = await loadIndexHtml()
    c.header('Cache-Control', 'private, no-store')
    c.header('Vary', 'Cookie')

    const headClose = html.indexOf('</head>')
    if (headClose === -1) return c.html(html)

    const tags: string[] = [metaJson('stillstats-client-settings', deps.clientSettings)]

    try {
      const session = await deps.auth.api.getSession({ headers: c.req.raw.headers })
      if (!session) {
        const bootstrap: AppBootstrap = { signedIn: false }
        tags.push(metaJson('stillstats-bootstrap', bootstrap))
      } else {
        const { id: userId, email, name, createdAt } = session.user
        const data = await deps.database.asUser(userId, async (tx) => {
          const held = await deps.accounts.channelsOf(tx)
          const snippets = await deps.gateway.readCached(
            tx,
            held.map((channel) => channel.id),
            'channelSnippet',
            {},
          )
          const channels: ListedChannel[] = held.map((channel) => {
            const snippet = snippets.get(channel.id)
            return {
              ...channel,
              title: snippet?.title ?? null,
              handle: snippet?.handle ?? null,
            }
          })
          const channelsNeedNames = held.some((channel) => !snippets.has(channel.id))
          const preferences = await readPreferences(tx)
          const support = await supportAnswerOf(
            tx,
            userId,
            { support: deps.support, reporter: deps.reporter },
            preferences,
          )
          const entitlements = await entitlementsAnswerOf(tx, deps.billing)
          return { channels, channelsNeedNames, preferences, support, entitlements }
        })

        const bootstrap: AppBootstrap = {
          signedIn: true,
          user: { email, name, createdAt: createdAt.toISOString() },
          ...data,
        }
        tags.push(metaJson('stillstats-bootstrap', bootstrap))

        const requestedChannelId = c.req.query('channel')
        const selected =
          data.channels.find((ch) => ch.id === requestedChannelId) ?? data.channels[0]
        if (selected) {
          const selectedEntitlement = data.entitlements.channels.find(
            (ch) => ch.channelId === selected.id,
          )
          const historyEnabled =
            selectedEntitlement !== undefined && selectedEntitlement.tier !== 'free'
          const dateRangePicker = flagsOf(deps.clientSettings.flags).read(
            'release_date_range_picker',
          )
          for (const preloadUrl of preloadUrlsFor(
            c.req.url,
            selected,
            data.preferences,
            historyEnabled,
            dateRangePicker,
          )) {
            tags.push(
              `<link rel="preload" href="${escapeAttr(preloadUrl)}" as="fetch" crossorigin="use-credentials">`,
            )
          }
        }
      }
    } catch (error) {
      // Never break HTML delivery on a transient DB/session read failure: report it and let the SPA
      // fall back to fetching /api/me and rendering its own error alert.
      deps.reporter.report({ message: 'The web entry bootstrap failed', error })
    }

    const injected = `${html.slice(0, headClose)}${tags.join('\n')}\n${html.slice(headClose)}`
    return c.html(injected)
  }
}
