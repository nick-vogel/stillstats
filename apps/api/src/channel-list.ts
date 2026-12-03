import type { Accounts } from '@creator-analytics/accounts'
import type { ListedChannel } from '@creator-analytics/api-types'
import type { YouTubeGateway } from '@creator-analytics/youtube-gateway'
import type { UserScope } from './freshness.ts'

/**
 * The channels the user holds, each with its name on YouTube. Reads every cached snippet in a
 * single DB query and fetches any missing channel snippets concurrently. A refused name read still
 * lists the channel, with no title and no handle, so the web app can name it by its YouTube
 * channel id.
 */
export async function namedChannelsOf(
  accounts: Accounts,
  gateway: YouTubeGateway,
  runScope: UserScope,
): Promise<ListedChannel[]> {
  const { held, cached } = await runScope(async (tx) => {
    const channels = await accounts.channelsOf(tx)
    const snippets = await gateway.readCached(
      tx,
      channels.map((channel) => channel.id),
      'channelSnippet',
      {},
    )
    return { held: channels, cached: snippets }
  })
  return Promise.all(
    held.map(async (channel) => {
      const hit = cached.get(channel.id)
      if (hit) return { ...channel, title: hit.title, handle: hit.handle }
      const read = await gateway.readScoped(runScope, channel.id, 'channelSnippet', {})
      const snippet = read.ok ? read.value : null
      return { ...channel, title: snippet?.title ?? null, handle: snippet?.handle ?? null }
    }),
  )
}
