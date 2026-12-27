import type { VideoFormat, VideoFormatFilter } from '@creator-analytics/api-types'
import type { CreatorContentType } from '@creator-analytics/youtube-gateway'

// Any other content type, such as Google's documented `story` and `unspecified`, gives no format,
// so the video lists under `all` only (the epic's story 12).
const formatOfContentType: Partial<Record<CreatorContentType, VideoFormat>> = {
  videoOnDemand: 'video',
  shorts: 'short',
  liveStream: 'live',
}

export function formatOf(contentType: CreatorContentType | undefined): VideoFormat | null {
  return contentType === undefined ? null : (formatOfContentType[contentType] ?? null)
}

/** Whether a video of the format passes the filter: `all` passes every one, none included. */
export function isOfFormat(videoFormat: VideoFormat | null, filter: VideoFormatFilter): boolean {
  return filter === 'all' || videoFormat === filter
}
