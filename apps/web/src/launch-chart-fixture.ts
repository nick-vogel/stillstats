// Test only: the video rows the launch chart's tests draw. No production file imports it.
import type { VideoRow } from '@creator-analytics/api-types'

/** A video of the list with these engaged views by day after publish. */
export function row(
  id: string,
  engagedViewsByDay: number[] | undefined,
  partial?: VideoRow['partial'],
): VideoRow {
  return {
    id,
    title: `Title ${id}`,
    thumbnailUrl: null,
    thumbnails: [],
    durationSeconds: null,
    publishedAt: '2026-09-01T15:00:00Z',
    scheduled: false,
    privacy: 'public',
    format: 'video',
    engagedViews: 0,
    views: 0,
    subscribersGained: 0,
    estimatedMinutesWatched: 0,
    awaitingProcessing: false,
    ...(engagedViewsByDay ? { engagedViewsByDay } : {}),
    ...(partial ? { partial } : {}),
  }
}

/** Twenty-eight days of `value`, with `overrides` at their day (1 the publish day). */
export function days28(value: number, overrides: Record<number, number> = {}): number[] {
  return Array.from({ length: 28 }, (_, i) => overrides[i + 1] ?? value)
}

export const complete = row('a', days28(0, { 1: 40, 2: 10, 28: 20 }))
export const partial = row('b', [10, 0, 0, 0, 0, 0, 0, 0, 0, 5], { days: 10, of: 28 })
export const unprocessed = row('c', [], { days: 0, of: 28 })
