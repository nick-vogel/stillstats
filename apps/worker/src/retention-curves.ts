import { createHash } from 'node:crypto'
import {
  connectionRoster,
  type JobData,
  jobDataOf,
  retentionCurveReads,
  retentionCurves,
  type Scoped,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { entitlementOf } from '@creator-analytics/entitlements'
import type { Reporter } from '@creator-analytics/reporter'
import { reportingDayOf, type YouTubeGateway } from '@creator-analytics/youtube-gateway'
import { and, eq } from 'drizzle-orm'

export interface RetentionCurveOptions {
  gateway: Pick<YouTubeGateway, 'read'>
  reporter: Reporter
}

const daySeconds = 24 * 60 * 60
const dayMs = daySeconds * 1000

/** A video younger than this is read again each UTC day, an older one monthly. */
const dailyAgeMs = 28 * dayMs
/** How old an older video's last read is when it is read again. */
const monthlyReadAgeMs = 30 * dayMs
/**
 * The fewest curves one run may read, one Analytics query each, so a channel's backfill spreads
 * across days: a channel of 390 uploads fills in 4.
 */
export const curveReadsPerRun = 100

/**
 * How many reads in a row Google may fail before the run gives up on a group of videos, the recent
 * ones or the older ones. A few bad videos in one run's order stay under it, and a Google outage
 * reaches it at once: every read then fails, and each one Google answers with an error still spends
 * its Analytics query, so a channel loses 5 of them a group to an outage, 10% of the smallest run.
 * A curve read in between starts the count again.
 */
const failuresInARow = 5

export function retentionCurveRefreshData(data: JobData) {
  return jobDataOf('retentionCurveRefresh', data, 'channelId')
}

/**
 * The daily retentionCurveRoster job: enqueues a retentionCurveRefresh job for each active
 * connection. Each channel's job is throttled to one per UTC day, so a roster job that runs again
 * that day sends none twice.
 */
export async function enqueueRetentionCurveRefreshes(tx: Scoped<'system'>): Promise<void> {
  for (const { channelId } of await connectionRoster(tx)) {
    await tx.enqueue(
      'retentionCurveRefresh',
      { channelId },
      { throttle: { key: channelId, seconds: daySeconds } },
    )
  }
}

interface Candidate {
  videoId: string
  publishedAt: Date
  lastReadAt: Date | null
}

function utcDayOf(time: Date): string {
  return time.toISOString().slice(0, 10)
}

function isYoung(candidate: Candidate, now: Date): boolean {
  return now.getTime() - candidate.publishedAt.getTime() < dailyAgeMs
}

/**
 * The videos due a read, the first in line first: a video under 28 days old last read on an earlier
 * UTC day, oldest read first; then each video never read, newest publish first, the backfill; then
 * an older video last read 30 days ago or more, oldest read first.
 */
function dueVideos(candidates: Candidate[], now: Date): Candidate[] {
  const byLastRead = (a: Candidate, b: Candidate) =>
    (a.lastReadAt?.getTime() ?? 0) - (b.lastReadAt?.getTime() ?? 0)
  const young = (c: Candidate) => isYoung(c, now)
  const daily = candidates
    .filter((c) => c.lastReadAt && young(c) && utcDayOf(c.lastReadAt) < utcDayOf(now))
    .sort(byLastRead)
  const neverRead = candidates
    .filter((c) => !c.lastReadAt)
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
  const monthly = candidates
    .filter(
      (c) =>
        c.lastReadAt && !young(c) && now.getTime() - c.lastReadAt.getTime() >= monthlyReadAgeMs,
    )
    .sort(byLastRead)
  return [...daily, ...neverRead, ...monthly]
}

/**
 * The curves one run reads: one for each video under 28 days, and a 30th of the older ones, so each
 * older video is read again within its month however many the channel holds. Never fewer than
 * `curveReadsPerRun`.
 */
function readsPerRun(candidates: Candidate[], now: Date): number {
  const young = candidates.filter((c) => isYoung(c, now)).length
  const older = candidates.length - young
  return Math.max(curveReadsPerRun, young + Math.ceil(older / (monthlyReadAgeMs / dayMs)))
}

/**
 * The videos due a read that this run reads, the first `readsPerRun` in line, in the order it reads
 * them: those under 28 days old, then the older ones, as two groups, so older videos Google fails
 * on every day cost no recent one its daily read, nor the other way round. Nothing stored tells
 * such a video from one no run has reached, so each group follows an order of the day's own, or a
 * few of them would come before the same videos in every run. Of the recent videos, those the last
 * run to read anything passed over, whether Google failed on them or the run never reached them,
 * take turns with the others, so failing ones among them seldom come in a row.
 */
function videosOfRun(
  candidates: Candidate[],
  now: Date,
): { recent: Candidate[]; older: Candidate[] } {
  const dayRank = ({ videoId }: Candidate) =>
    createHash('sha256')
      .update(`${utcDayOf(now)} ${videoId}`)
      .digest('hex')
  const videos = dueVideos(candidates, now)
    .slice(0, readsPerRun(candidates, now))
    .map((video) => ({ video, rank: dayRank(video) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : 1))
    .map(({ video }) => video)
  const lastRunDay = candidates
    .flatMap(({ lastReadAt }) => (lastReadAt ? [utcDayOf(lastReadAt)] : []))
    .sort()
    .at(-1)
  const passedOver = ({ lastReadAt, publishedAt }: Candidate) =>
    lastRunDay !== undefined && utcDayOf(lastReadAt ?? publishedAt) < lastRunDay
  const recent = videos.filter((video) => isYoung(video, now))
  const behind = recent.filter(passedOver)
  const others = recent.filter((video) => !passedOver(video))
  const turns = Math.max(behind.length, others.length)
  return {
    recent: Array.from({ length: turns }, (_, turn) => [others[turn], behind[turn]])
      .flat()
      .filter((video) => video !== undefined),
    older: videos.filter((video) => !isYoung(video, now)),
  }
}

/**
 * The retentionCurveRefresh job: a paid channel reads the audience retention curve of each video
 * that is due, up to `readsPerRun`, over the video's lifetime, and stores it in place of the
 * one it held. A video Google answers no curve for is recorded as read, with no points. A free
 * channel reads nothing, an ended one in its purge window included, and keeps what it holds. The
 * run is planned in one scope, then each video's read and what it stores commit in a scope of their
 * own, so the run holds the quota row every channel shares for one read at a time. A video Google
 * fails on is skipped and stays due, and `failuresInARow` of them end the run's reads of the recent
 * videos, or of the older ones; any other refusal ends the run at once. Every video read before the end stays stored. A run Google failed is reported
 * once, naming only the channel; a reserved quota and a refused connection are not, since the next
 * day runs again and a revoked channel is being deleted.
 */
export function refreshRetentionCurves({ gateway, reporter }: RetentionCurveOptions) {
  return async (worker: WorkerDatabase, { channelId }: { channelId: string }): Promise<void> => {
    const reportFailure = () => {
      reporter.report({
        message: "A channel's retention curve refresh failed",
        context: { channelId },
      })
    }

    const plan = await worker.forChannel(
      channelId,
      async (tx): Promise<{ due: Candidate[][] } | { refusal: string }> => {
        if ((await entitlementOf(tx, channelId)).tier !== 'paid') return { due: [] }
        const channel = await gateway.read(tx, channelId, 'uploads', {})
        if (!channel.ok) return { refusal: channel.refusal }
        const lastReads = new Map(
          (
            await tx.sql
              .select({ videoId: retentionCurveReads.videoId, readAt: retentionCurveReads.readAt })
              .from(retentionCurveReads)
              .where(eq(retentionCurveReads.channelId, channelId))
          ).map(({ videoId, readAt }) => [videoId, readAt]),
        )
        // A scheduled or unpublished video has no publish time, and no curve yet.
        const candidates = channel.value.uploads.flatMap(({ videoId, publishedAt }) =>
          publishedAt === null
            ? []
            : [
                {
                  videoId,
                  publishedAt: new Date(publishedAt),
                  lastReadAt: lastReads.get(videoId) ?? null,
                },
              ],
        )
        const { recent, older } = videosOfRun(candidates, tx.now)
        return { due: [recent, older] }
      },
    )
    if ('refusal' in plan) {
      if (plan.refusal === 'google_failed') reportFailure()
      return
    }

    const readCurve = ({ videoId, publishedAt }: Candidate) =>
      worker.forChannel(channelId, async (tx) => {
        const read = await gateway.read(tx, channelId, 'audienceRetention', {
          videoId,
          startDate: reportingDayOf(publishedAt),
          endDate: reportingDayOf(tx.now),
        })
        if (!read.ok) return read.refusal
        const readAt = read.fetchedAt
        await tx.sql
          .delete(retentionCurves)
          .where(
            and(eq(retentionCurves.channelId, channelId), eq(retentionCurves.videoId, videoId)),
          )
        if (read.value.length > 0) {
          await tx.sql.insert(retentionCurves).values(
            read.value.map(({ elapsedVideoTimeRatio, audienceWatchRatio }) => ({
              channelId,
              videoId,
              elapsedVideoTimeRatio,
              audienceWatchRatio,
              readAt,
            })),
          )
        }
        await tx.sql
          .insert(retentionCurveReads)
          .values({ channelId, videoId, readAt })
          .onConflictDoUpdate({
            target: [retentionCurveReads.channelId, retentionCurveReads.videoId],
            set: { readAt },
          })
        return null
      })

    let failed = false
    let refused = false
    for (const videos of plan.due) {
      let inARow = 0
      for (const video of videos) {
        const refusal = await readCurve(video)
        refused = refusal !== null && refusal !== 'google_failed'
        if (refused) break
        inARow = refusal === null ? 0 : inARow + 1
        failed ||= refusal !== null
        if (inARow === failuresInARow) break
      }
      if (refused) break
    }
    if (failed) reportFailure()
  }
}
