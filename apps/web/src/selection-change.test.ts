// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) and read the text
// of each render React commits. A commit is not a paint, so none shows that a browser would have
// drawn it, nor for how long; that no commit holds the old answer is the stronger claim. The sponsor
// report's are in `sponsor-report.test.ts`.

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let api: FakeApi
let rendered: RenderedApp | null = null

beforeEach(() => {
  api = installFakeApi()
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** Follows the browser's Back or Forward to `address`. */
async function goTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', `/${address}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

/**
 * Stands between the app and the fake API for the reads of `path`: each is answered, refused or
 * held as `reads` says when it is sent, however many a screen sends (StrictMode can double them).
 */
function gateOn(path: string) {
  const answer = globalThis.fetch
  const held: (() => void)[] = []
  const gate = {
    reads: 'answered' as 'answered' | 'refused' | 'held',
    /** Answers the last read held, the one on view. */
    async releaseLast() {
      await act(async () => held.at(-1)?.())
      await settle()
    },
  }
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (new URL(input, 'http://localhost').pathname !== path) return answer(input, init)
    if (gate.reads === 'refused') {
      return { ok: false, status: 502, json: async () => ({ error: 'google_failed' }) }
    }
    if (gate.reads === 'held') await new Promise<void>((resolve) => held.push(resolve))
    return answer(input, init)
  })
  return gate
}

const channelPath = `/api/channels/${fakeChannel.id}`

/** Each screen: its first address, the address of another selection on it, its read, and a figure only that read gives. */
const screens = [
  {
    screen: 'the channel summary',
    from: '?window=last28',
    to: '?window=last7',
    path: `${channelPath}/summary`,
    figure: 'Subscribers gained46',
  },
  {
    screen: "a video's detail screen",
    from: 'videos/video-1?window=last28',
    to: 'videos/video-1?window=last7',
    path: `${channelPath}/videos/video-1`,
    figure: '1,200',
  },
  {
    screen: 'the Audience screen',
    from: 'audience?window=last28',
    to: 'audience?window=last7',
    path: `${channelPath}/audience`,
    figure: 'United States',
  },
  {
    screen: 'the upgrade screen',
    from: 'upgrade?window=last28',
    to: 'upgrade?window=last28&format=short',
    path: `${channelPath}/upgrade`,
    figure: 'Ready today: 2 of',
  },
] as const

describe('a screen on a new selection', () => {
  beforeEach(() => {
    api.upgrade = {
      historyStart: '2026-08-09',
      newestDay: '2026-10-03',
      comparisons: [{ window: 'first7', count: 2, availableOn: null }],
      prices: null,
    }
  })

  test.each(screens)(
    '$screen draws no figure of the selection before it, in any render',
    async ({ from, to, path, figure }) => {
      const gate = gateOn(path)
      rendered = await renderApp(from)
      expect(rendered.container.textContent).toContain(figure)
      gate.reads = 'held'
      const draws = rendered.watchDraws()

      await goTo(to)

      expect(draws.length).toBeGreaterThan(0)
      expect(draws.filter((text) => text.includes(figure))).toEqual([])

      await gate.releaseLast()
      expect(rendered.container.textContent).toContain(figure)
    },
  )

  test.each(screens)(
    '$screen draws no refusal of the selection before it, in any render',
    async ({ from, to, path }) => {
      const gate = gateOn(path)
      gate.reads = 'refused'
      rendered = await renderApp(from)
      const alert = rendered.container.querySelector('[role="alert"]')?.textContent
      if (!alert) throw new Error('No refusal on view')
      gate.reads = 'held'
      const draws = rendered.watchDraws()

      await goTo(to)

      expect(draws.length).toBeGreaterThan(0)
      expect(draws.filter((text) => text.includes(alert))).toEqual([])
    },
  )

  // The other selection's read never lands, so nothing took the place of the first one's answer.
  test.each(screens)(
    '$screen left, and returned to before the other selection answers, waits for a new read of its own',
    async ({ from, to, path, figure }) => {
      const gate = gateOn(path)
      rendered = await renderApp(from)
      gate.reads = 'held'
      await goTo(to)
      const draws = rendered.watchDraws()

      await goTo(from)

      expect(draws.length).toBeGreaterThan(0)
      expect(draws.filter((text) => text.includes(figure))).toEqual([])

      await gate.releaseLast()
      expect(rendered.container.textContent).toContain(figure)
    },
  )
})

test("a step to another video draws no figure of the video before it in any render, and shows the new video's title", async () => {
  api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Second video' }]
  const next = gateOn(`${channelPath}/videos/video-2`)
  next.reads = 'held'
  rendered = await renderApp('videos/video-1?window=last28')
  expect(rendered.container.textContent).toContain('Subscribers gained7')
  const draws = rendered.watchDraws()

  await goTo('videos/video-2?window=last28')

  expect(draws.length).toBeGreaterThan(0)
  expect(draws.filter((text) => text.includes('Subscribers gained7'))).toEqual([])
  expect(rendered.container.querySelector('.video-detail h1')?.textContent).toBe('Second video')

  await next.releaseLast()
  expect(rendered.container.textContent).toContain('Subscribers gained7')
})

describe("the summary's refresh for the change, still out when its window was left and returned to", () => {
  const summaryRead = `GET ${channelPath}/summary`
  const earlier: FakeApi['summaryEarlier'] = {
    from: '2026-08-10',
    to: '2026-09-06',
    totals: {
      engagedViews: 1000,
      views: 1200,
      estimatedMinutesWatched: 600,
      subscribersGained: 40,
      averageViewDuration: 200,
      revenue: { estimatedRevenue: 5, currency: 'USD' },
    },
  }

  /** The subscriber totals the summary's cards show, which tell its answers apart. */
  function totalsOnView(app: RenderedApp): string[] {
    return app.container.textContent?.match(/Subscribers45\d/g) ?? []
  }

  function summaryReads(): number {
    return api.requests.filter(({ method, path }) => `${method} ${path}` === summaryRead).length
  }

  async function pressChangeSwitch(app: RenderedApp): Promise<void> {
    const compare = [...app.container.querySelectorAll('label')]
      .find(({ textContent }) => textContent?.startsWith('Compare to the previous'))
      ?.querySelector('input')
    if (!compare) throw new Error('No change switch')
    await act(async () => compare.click())
    await settle()
  }

  /** The Last 28 days on view with 456 subscribers, and its refresh for the change held with them. */
  async function withRefreshOut() {
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    api.summaryEarlier = earlier
    api.summarySubscriberTotal = 456
    const app = await renderApp('?window=last28')
    rendered = app
    expect(totalsOnView(app)).toEqual(['Subscribers456'])
    const refresh = api.hold(summaryRead, { answerAt: 'request' })
    await pressChangeSwitch(app)
    api.summarySubscriberTotal = 457
    return { app, refresh }
  }

  test("leaves the placeholder until the return's own read lands", async () => {
    const { app, refresh } = await withRefreshOut()
    await goTo('?window=last7')
    const returning = api.hold(summaryRead)
    await goTo('?window=last28')
    expect(totalsOnView(app)).toEqual([])

    await act(async () => refresh.release())
    await settle()
    expect(totalsOnView(app)).toEqual([])

    await act(async () => returning.release())
    await settle()
    expect(totalsOnView(app)).toEqual(['Subscribers457'])
  })

  test("leaves the figures of the return's own read on view", async () => {
    const { app, refresh } = await withRefreshOut()
    await goTo('?window=last7')
    await goTo('?window=last28')
    expect(totalsOnView(app)).toEqual(['Subscribers457'])

    await act(async () => refresh.release())
    await settle()

    expect(totalsOnView(app)).toEqual(['Subscribers457'])
  })

  test('neither stands in for the refresh the return owes, nor has it sent twice', async () => {
    const { app, refresh } = await withRefreshOut()
    await goTo('?window=last7')
    await pressChangeSwitch(app)
    await goTo('?window=last28')
    const reads = summaryReads()
    api.summarySubscriberTotal = 458
    const returnRefresh = api.hold(summaryRead, { answerAt: 'request' })
    await pressChangeSwitch(app)
    expect(summaryReads()).toBe(reads + 1)

    await act(async () => refresh.release())
    await settle()
    expect(totalsOnView(app)).toEqual(['Subscribers457'])

    // An off that fails owes the refresh again, which the one still out answers.
    api.failNext('PUT /api/me/preferences')
    await pressChangeSwitch(app)
    expect(summaryReads()).toBe(reads + 1)

    await act(async () => returnRefresh.release())
    await settle()
    expect(totalsOnView(app)).toEqual(['Subscribers458'])
    expect(summaryReads()).toBe(reads + 1)
  })
})
