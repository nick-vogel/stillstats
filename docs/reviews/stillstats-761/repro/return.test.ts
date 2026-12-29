// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
// Limits: the saves cannot show live timing or layout. Check a return to the same page in a
// signed-in browser with a slow flag response and the grid still loading.
import { expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../../../../apps/extension/src/kept.ts'
import {
  giveUpAfterMs,
  passEveryMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadYouTubePage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import {
  eventsIn,
  fakeYouTubeBackground,
  shownOn,
} from '../../../../apps/extension/src/surfaces/testing.ts'
import { youtubeSurfaces } from '../../../../apps/extension/src/surfaces/youtube-surfaces.ts'

test.each([
  ['playlist', 'playlist001'],
  ['hashtag', 'hashtagv001'],
] as const)(
  'return to %s waits for its own release before reporting a missing feed',
  async (page, id) => {
    vi.useFakeTimers()
    const url = loadYouTubePage(page)
    history.replaceState(null, '', url)
    const youtubeChannelId = 'UCaaaaaaaaaaaaaaaaaaaaaa'
    let asks = 0
    const { ask, asked } = fakeYouTubeBackground({
      channels: [
        {
          id: 'channel-1',
          youtubeChannelId,
          title: 'Sample',
          handle: '@sample',
          revenueConsentedAt: null,
        },
      ],
      uploads: { [youtubeChannelId]: [id] },
      morePagePills: () => {
        if (++asks === 1) return true
        return new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), giveUpAfterMs + 500),
        )
      },
    })
    const watch = watchPage({
      document,
      url: () => location.href,
      surfaces: youtubeSurfaces({ ask, origin: '', locale: 'en-US' }),
      report: reportThrough(ask),
    })
    try {
      await vi.advanceTimersByTimeAsync(giveUpAfterMs)
      const initial = [shownOn('feed', { fromCache: false })]
      expect(eventsIn(asked)).toEqual(initial)
      history.pushState(null, '', '/feed/subscriptions')
      document.querySelector('ytd-browse')?.setAttribute('hidden', '')
      watch.navigated(location.href)
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
      expect(eventsIn(asked)).toEqual(initial)

      history.pushState(null, '', url)
      watch.navigated(location.href)
      await vi.advanceTimersByTimeAsync(giveUpAfterMs + 500 + 2 * passEveryMs)
      expect(asks).toBe(2)
      expect(eventsIn(asked)).toEqual(initial)
    } finally {
      watch.stop()
      vi.useRealTimers()
    }
  },
)
