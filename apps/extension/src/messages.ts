import type {
  ExtensionEvent,
  ExtensionSurface,
  ShownExtensionEvent,
} from '@creator-analytics/api-types'
import { browser } from 'wxt/browser'
import type {
  ChannelsRead,
  UploadsRead,
  VideoDaysQuery,
  VideoDaysRead,
  VideosQuery,
  VideosRead,
} from './product-api.ts'

/** The names of the usage events the watch reports, as against a surface's link clicks. */
export const surfaceEventNames = ['extension_surface_shown', 'extension_surface_missing'] as const

/**
 * The usage event the watch reports for a surface, on Studio or a public page: it showed its
 * numbers, with the time they took and whether every answer they were drawn from was from the
 * cache, or its selector found nothing. It goes to the background as a `usage-event`, as a
 * surface's link clicks do.
 */
export type SurfaceEvent =
  | ShownExtensionEvent
  | {
      name: Exclude<(typeof surfaceEventNames)[number], ShownExtensionEvent['name']>
      surface: ExtensionSurface
    }

/** What the popup and the content scripts ask the background script, which alone calls the API. */
export type BackgroundRequest =
  | { type: 'read-channels' }
  | ({ type: 'read-videos' } & VideosQuery)
  /** A public page's read of a held channel's uploads, which it matches its tiles against. */
  | { type: 'read-uploads'; youtubeChannelId: string }
  | { type: 'usage-event'; event: ExtensionEvent }
  | { type: 'youtube-access' }
  | { type: 'more-page-pills' }
  /** The days of one video's engaged views, for the line on Studio's Views chart. */
  | ({ type: 'read-video-days' } & VideoDaysQuery)
  | { type: 'studio-chart-line' }

/** True once a usage event is settled: sent, or not allowed to be sent. */
export type Settled = boolean

export interface BackgroundAnswer {
  'read-channels': ChannelsRead
  'read-videos': VideosRead
  'read-uploads': UploadsRead
  'usage-event': Settled
  /**
   * True while the creator grants YouTube access. A www.youtube.com page restored from the
   * back/forward cache asks it, since it was away when the background told the open tabs of a
   * removal.
   */
  'youtube-access': boolean
  /**
   * Whether the engaged views pill's new places on www.youtube.com are released
   * (`release_more_page_pills`, stillstats#760). False when the flag was not read.
   */
  'more-page-pills': boolean
  'read-video-days': VideoDaysRead
  /**
   * Whether the engaged views line on Studio's Views chart is released
   * (`release_studio_chart_line`, stillstats#866). False when the flag was not read.
   */
  'studio-chart-line': boolean
}

export type AskBackground = <R extends BackgroundRequest>(
  request: R,
) => Promise<BackgroundAnswer[R['type']]>

export const askBackground: AskBackground = (request) => browser.runtime.sendMessage(request)
