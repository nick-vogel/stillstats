import { hourMs, type ReadDefinition } from '../read-definition.ts'

export interface ChannelSnippet {
  /** ISO 8601, when the channel was created. */
  createdAt: string | null
  /** The channel's name on YouTube. */
  title: string | null
  /** The channel's handle, such as `@sample_creator`. Null for a channel without one. */
  handle: string | null
  /**
   * The channel's subscriber total, `statistics.subscriberCount`, as YouTube gives it: rounded down
   * to three significant figures above 1,000. Null when Google answers no statistics, never 0 for a
   * missing count.
   */
  subscriberTotal: number | null
}

/** Google's `subscriberCount`, a uint64 sent as a string; null unless it is all digits. */
function subscriberTotalOf(subscriberCount: string | null | undefined): number | null {
  return subscriberCount && /^\d+$/.test(subscriberCount) ? Number(subscriberCount) : null
}

/**
 * The channel's creation date, title, handle and subscriber total, from the `snippet` and
 * `statistics` parts of one channels.list call: 1 unit, from the Data API's quota cost page,
 * whatever the parts since the revision history's entry of July 29, 2020, both checked 2026-12-04.
 * The channels resource page calls the handle's field, `customUrl`, "The channel's custom URL", and
 * says `statistics.subscriberCount` "is rounded down to three significant figures". The key carries
 * a version: a snippet cached before the total was read has none.
 */
export const channelSnippet: ReadDefinition<Record<string, never>, ChannelSnippet> = {
  needs: ['youtube.readonly'],
  cacheKey: () => 'channelSnippet:v2',
  cacheWindowMs: 6 * hourMs,
  async fetch(google) {
    return google.data(1, async (api) => {
      const response = await api.channels.list({ part: ['snippet', 'statistics'], mine: true })
      const channel = response.data.items?.[0]
      const snippet = channel?.snippet
      return {
        createdAt: snippet?.publishedAt ?? null,
        title: snippet?.title ?? null,
        handle: snippet?.customUrl ?? null,
        subscriberTotal: subscriberTotalOf(channel?.statistics?.subscriberCount),
      }
    })
  },
}
