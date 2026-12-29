import type { StartedApi } from './start-api.ts'

/** How long the held query waits for another. Only a run with no overlap waits it out. */
const overlapWaitMs = 2_000

/**
 * Whether the Analytics queries `work` makes after its first overlap. The first is
 * `lastProcessedDay` on a cold cache, which the others need the answer of. The second is held until
 * a third arrives, which it never does when the third waits for the second's answer.
 */
export async function laterAnalyticsQueriesOverlap(
  api: StartedApi,
  work: () => Promise<unknown>,
): Promise<boolean> {
  const third = Promise.withResolvers<void>()
  let arrived = 0
  let overlapped = false
  api.google.onYouTubeApiRequest(async (url) => {
    if (url.pathname !== '/v2/reports') return
    arrived += 1
    if (arrived === 3) third.resolve()
    if (arrived !== 2) return
    const timer = setTimeout(third.reject, overlapWaitMs)
    overlapped = await third.promise.then(
      () => true,
      () => false,
    )
    clearTimeout(timer)
  })
  try {
    await work()
  } finally {
    api.google.onYouTubeApiRequest(null)
  }
  return overlapped
}
