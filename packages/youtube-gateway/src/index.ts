export type { Reads } from './catalogue.ts'
export type { ReachRow } from './reach-report.ts'
export type { DateRange } from './read-definition.ts'
export type { ChannelDayRevenue } from './reads/channel-daily-revenue.ts'
export type { ChannelDayTotals } from './reads/channel-daily-series.ts'
export type { FilterContentType } from './reads/channel-metrics.ts'
export type { Revenue } from './reads/channel-revenue.ts'
export type { ChannelTotals } from './reads/channel-totals.ts'
export type { OneVideoRequest, OneVideoRevenueRequest } from './reads/one-video.ts'
export type { ChannelUploads, Upload } from './reads/uploads.ts'
export type { ContentTypeByVideo, CreatorContentType } from './reads/video-content-types.ts'
export type { VideoDayRevenue } from './reads/video-daily-revenue.ts'
export {
  maxVideosPerQuery,
  type VideoMetrics,
  type VideoRangeRequest,
} from './reads/video-metrics.ts'
export type { VideoSponsorFigures } from './reads/video-sponsor-figures.ts'
export type { YearFigures } from './reads/year-totals.ts'
export type { ReachReport } from './reporting-job.ts'
export {
  createYouTubeGateway,
  type PendingRead,
  quotaDayOf,
  type RateLimit,
  type ReachDownloadResult,
  type ReachReportsResult,
  type ReadManyOptions,
  type ReadManyResults,
  type ReadRefusal,
  type ReadResult,
  type ReadTiming,
  reportingDayOf,
  type ScopedReadItem,
  sweepExpiredCache,
  type YouTubeApi,
  type YouTubeGateway,
  youtubeRootUrls,
} from './youtube-gateway.ts'
