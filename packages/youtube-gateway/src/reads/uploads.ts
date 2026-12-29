import type { youtube_v3 } from '@googleapis/youtube'
import { hourMs, type ReadDefinition } from '../read-definition.ts'
import { durationSecondsOf } from '../video-duration.ts'

/** Google's documented `status.privacyStatus` values for a video. */
const uploadPrivacies = ['public', 'unlisted', 'private'] as const
export type UploadPrivacy = (typeof uploadPrivacies)[number]

/** One size of a video's thumbnail: its URL, on one of YouTube's ytimg.com image hosts, and width. */
export interface ThumbnailSize {
  url: string
  /** In pixels. */
  width: number
}

export interface Upload {
  videoId: string
  title: string
  /** The medium thumbnail, 320 by 180 pixels, on one of YouTube's ytimg.com image hosts. */
  thumbnailUrl: string | null
  /**
   * Every size of the thumbnail Google answers, narrowest first. Google answers `standard` (640
   * wide) and `maxres` (1280) only for some videos (developers.google.com/youtube/v3/docs/thumbnails).
   */
  thumbnails: ThumbnailSize[]
  /** ISO 8601, when the video was published. Null for a video not yet published. */
  publishedAt: string | null
  /** ISO 8601, when a scheduled video publishes. Null for every other video. */
  scheduledFor: string | null
  /** The video's length in whole seconds. Null when Google gives none or zero. */
  durationSeconds: number | null
  /**
   * Google's privacy status for the video. `private` when Google answers none, one it has not
   * documented, or no video at all, so an upload of unknown privacy never lists as public.
   */
  privacy: UploadPrivacy
  /** Google's `status.embeddable`: whether the video plays in an embedded player. */
  embeddable: boolean
  /** Google's `status.madeForKids`. */
  madeForKids: boolean
}

export interface ChannelUploads {
  /** ISO 8601, when the channel was created. */
  createdAt: string | null
  /** In the uploads playlist's order, which says nothing about publish dates. */
  uploads: Upload[]
}

// A playlistItems.list page takes a maxResults of "0 to 50, inclusive" (playlistItems.list page,
// checked 2026-10-07). A videos.list call by id documents no maximum, and its maxResults, 1 to 50,
// "is not supported for use in conjunction with the id parameter" (videos.list page, checked
// 2026-10-07), so 50 ids a call is an assumption that page size holds for ids too.
export const maxItemsPerCall = 50

/** Each size in a playlist item's `snippet.thumbnails` with a URL and a positive whole width. */
function thumbnailSizesOf(
  thumbnails: youtube_v3.Schema$ThumbnailDetails | undefined,
): ThumbnailSize[] {
  return Object.values(thumbnails ?? {})
    .flatMap((size: youtube_v3.Schema$Thumbnail | undefined) => {
      const { url, width } = size ?? {}
      return url && typeof width === 'number' && Number.isInteger(width) && width > 0
        ? [{ url, width }]
        : []
    })
    .sort((a, b) => a.width - b.width)
}

/**
 * Whether the video embeds and whether it is made for kids. Google's defaults stand when it leaves
 * either out: a missing `embeddable` is true and a missing `madeForKids` false (videos resource
 * page, developers.google.com/youtube/v3/docs/videos, checked 2026-11-11).
 */
function playabilityOf(status: youtube_v3.Schema$VideoStatus | undefined): {
  embeddable: boolean
  madeForKids: boolean
} {
  return { embeddable: status?.embeddable ?? true, madeForKids: status?.madeForKids ?? false }
}

function isUploadPrivacy(value: string | null | undefined): value is UploadPrivacy {
  return (uploadPrivacies as readonly (string | null | undefined)[]).includes(value)
}

/** Pages in a row with no new upload after which the read gives up on the playlist. */
const maxPagesWithNothingNew = 5

/** Rows a whole list may lack of `totalResults`: a report of this answer had all but one. */
const rowsMissingAtMost = 2

/**
 * Ends the read on a playlist that would never end. It takes the shape of an error Google answers
 * (`answeredByGoogle` in youtube-gateway.ts), so thrown inside a call, the call keeps the unit it
 * spent, the gateway logs this reason, and the read is google_failed and never cached. The status
 * is the page's own 200: the gateway logs no error that has none.
 */
class EndlessPlaylistError extends Error {
  readonly response

  constructor(message: string) {
    super(message)
    const errors = [{ reason: 'endlessUploadsPlaylist' }]
    this.response = { status: 200, data: { error: { message, errors } } }
  }
}

/**
 * Takes each page of the playlist in turn and answers the token of the next one to ask for, or
 * undefined at the end. Google is reported to answer every item of a playlist, then an empty page
 * that names the same token for ever (stillstats#858). That page ends the list when the rows
 * received are about as many as the playlist's `totalResults`. Any other repeated token throws, and
 * so does the 5th page in a row with no new upload, even one that would end the list, so a short
 * list never shows as the whole channel.
 *
 * `totalResults` counts items, so a video at two positions counts twice, while a row answered again
 * counts once: its position tells the two apart. Where Google leaves a video's position out, only
 * its rows on the first page that has it count, since a later one can be the same row over again.
 * A page with no new upload counts no row. When `totalResults` changes between pages, the largest
 * counts. With none on any page, no repeated token ends the list. It sets no limit on pages: one
 * far below the playlist's real size would fail a channel that reads whole.
 */
function playlistWalk(): (page: youtube_v3.Schema$PlaylistItemListResponse) => string | undefined {
  const asked = new Set<string>()
  const positionsCounted = new Set<number>()
  const rowsOf = new Map<string, { atPositions: number; withoutPositions: number }>()
  let pagesWithNothingNew = 0
  let total: number | undefined
  return ({ items, nextPageToken, pageInfo }) => {
    const positionsOf = new Map<string, (number | null | undefined)[]>()
    for (const { contentDetails, snippet } of items ?? []) {
      const videoId = contentDetails?.videoId
      if (!videoId) continue
      positionsOf.set(videoId, [...(positionsOf.get(videoId) ?? []), snippet?.position])
    }
    const somethingNew = [...positionsOf.keys()].some((videoId) => !rowsOf.has(videoId))
    for (const [videoId, positions] of somethingNew ? positionsOf : []) {
      const lacksOne = positions.some((position) => typeof position !== 'number')
      const counted = rowsOf.get(videoId) ?? {
        atPositions: 0,
        withoutPositions: lacksOne ? positions.length : 0,
      }
      for (const position of positions) {
        if (typeof position !== 'number' || positionsCounted.has(position)) continue
        positionsCounted.add(position)
        counted.atPositions += 1
      }
      rowsOf.set(videoId, counted)
    }
    pagesWithNothingNew = somethingNew ? 0 : pagesWithNothingNew + 1
    if (pagesWithNothingNew >= maxPagesWithNothingNew) {
      throw new EndlessPlaylistError('the uploads playlist kept answering pages with no new upload')
    }
    const answeredTotal = pageInfo?.totalResults
    if (typeof answeredTotal === 'number') total = Math.max(total ?? 0, answeredTotal)

    if (!nextPageToken) return undefined
    if (asked.has(nextPageToken)) {
      let rows = 0
      for (const { atPositions, withoutPositions } of rowsOf.values()) {
        rows += Math.max(atPositions, withoutPositions)
      }
      // No row at all is short of any total but 0, however small the channel.
      const whole =
        total !== undefined && rows >= total - rowsMissingAtMost && (rows > 0 || total === 0)
      if (!items?.length && whole) return undefined
      throw new EndlessPlaylistError('the uploads playlist repeated a page token before its end')
    }
    asked.add(nextPageToken)
    return nextPageToken
  }
}

/**
 * Every upload of the channel, with its privacy, its scheduled time when it has one and its
 * duration. One channels.list call, one playlistItems.list call for each 50 playlist items (more
 * items than uploads when the playlist answers a video twice) and one videos.list call for each 50
 * uploads, each 1 unit, from the Data API's method pages, checked 2026-10-07. The videos.list call asks the
 * `status` part for the privacy, the schedule, whether the video embeds and whether it is made for
 * kids, and the `contentDetails` part beside it for the duration, at no extra unit.
 */
export const uploads: ReadDefinition<Record<string, never>, ChannelUploads> = {
  needs: ['youtube.readonly'],
  cacheKey: () => 'uploads:v5',
  cacheWindowMs: 6 * hourMs,
  // Every cold video list, and the cold channel summary of one format, waits on this read, 5.0 s of
  // Google time for a channel of a few hundred uploads (docs/performance/baseline.md, cause 1), so a
  // list past its 6 hours answers at once for up to 23 hours while it refreshes (ADR 0025).
  staleWindowMs: 17 * hourMs,
  async fetch(google) {
    const channel = await google.data(1, async (api) => {
      const response = await api.channels.list({ part: ['snippet', 'contentDetails'], mine: true })
      return response.data.items?.[0]
    })
    const createdAt = channel?.snippet?.publishedAt ?? null
    const playlistId = channel?.contentDetails?.relatedPlaylists?.uploads
    if (!playlistId) return { createdAt, uploads: [] }

    // The uploads playlist can answer one video twice: a live read on 2026-10-08 answered some
    // uploads twice. Only the first item for each video counts, so each upload is listed once.
    // Either item would do: both items for one video carried the same title and publish time in
    // that read, and the first keeps the playlist's own order.
    //
    // A playlist item does not say a video is scheduled. Only the video's status does: private,
    // with a publishAt, which "can only be set if the video's privacy status is private and the
    // video has never been published" (videos resource page, checked 2026-10-07). As each 50
    // unique video IDs arrive from playlistItems.list, start their videos.list batch in parallel
    // with fetching the next playlist page — same exact quota count, overlapped latency.
    const items = new Map<string, youtube_v3.Schema$PlaylistItem>()
    const pendingVideoIds: string[] = []
    type BatchOutcome =
      | { ok: true; videos: youtube_v3.Schema$Video[] }
      | { ok: false; error: unknown }
    const videoFetches: Promise<BatchOutcome>[] = []
    let firstBatchError: unknown = null
    const startVideoBatch = (ids: string[]) => {
      // Attach a settlement handler immediately so a batch rejection while playlistItems.list is
      // still paginating can never surface as an unhandledRejection.
      const batch = google
        .data(1, async (api) => {
          const response = await api.videos.list({
            part: ['status', 'contentDetails'],
            id: ids,
          })
          return response.data.items ?? []
        })
        .then(
          (videos): BatchOutcome => ({ ok: true, videos }),
          (error: unknown): BatchOutcome => {
            if (firstBatchError === null) firstBatchError = error
            return { ok: false, error }
          },
        )
      videoFetches.push(batch)
    }

    const nextTokenAfter = playlistWalk()
    let pageToken: string | undefined
    try {
      do {
        if (firstBatchError !== null) throw firstBatchError
        const { items: pageItems, nextToken } = await google.data(1, async (api) => {
          const response = await api.playlistItems.list({
            part: ['snippet', 'contentDetails'],
            playlistId,
            maxResults: maxItemsPerCall,
            ...(pageToken ? { pageToken } : {}),
          })
          return { items: response.data.items ?? [], nextToken: nextTokenAfter(response.data) }
        })
        for (const item of pageItems) {
          const videoId = item.contentDetails?.videoId
          if (videoId && !items.has(videoId)) {
            items.set(videoId, item)
            pendingVideoIds.push(videoId)
            if (pendingVideoIds.length === maxItemsPerCall) {
              startVideoBatch(pendingVideoIds.splice(0, maxItemsPerCall))
            }
          }
        }
        pageToken = nextToken
      } while (pageToken)
      if (firstBatchError !== null) throw firstBatchError
      if (pendingVideoIds.length > 0) {
        startVideoBatch(pendingVideoIds.splice(0))
      }
    } catch (error) {
      await Promise.all(videoFetches)
      throw error
    }

    const scheduled = new Map<string, string>()
    const privacies = new Map<string, UploadPrivacy>()
    const durations = new Map<string, number | null>()
    const playability = new Map<string, { embeddable: boolean; madeForKids: boolean }>()
    const batchOutcomes = await Promise.all(videoFetches)
    for (const outcome of batchOutcomes) {
      if (!outcome.ok) throw outcome.error
      for (const { id, status, contentDetails } of outcome.videos) {
        if (!id) continue
        const privacy = status?.privacyStatus
        if (isUploadPrivacy(privacy)) privacies.set(id, privacy)
        if (privacy === 'private' && status?.publishAt) {
          scheduled.set(id, status.publishAt)
        }
        durations.set(id, durationSecondsOf(contentDetails?.duration))
        playability.set(id, playabilityOf(status))
      }
    }

    return {
      createdAt,
      uploads: [...items].map(([videoId, { snippet, contentDetails }]) => ({
        videoId,
        title: snippet?.title ?? '',
        thumbnailUrl: snippet?.thumbnails?.medium?.url ?? null,
        thumbnails: thumbnailSizesOf(snippet?.thumbnails),
        publishedAt: contentDetails?.videoPublishedAt ?? null,
        scheduledFor: scheduled.get(videoId) ?? null,
        durationSeconds: durations.get(videoId) ?? null,
        privacy: privacies.get(videoId) ?? 'private',
        ...(playability.get(videoId) ?? playabilityOf(undefined)),
      })),
    }
  },
}
