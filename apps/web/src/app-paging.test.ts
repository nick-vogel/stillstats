// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  alertOf,
  buttonNamed,
  choose,
  click,
  comboboxesNamed,
  entitlementsOf,
  holdBoth,
  linkLabelled,
  linkNamed,
  listRoute,
  render,
  rendered,
  selectNamed,
  setAppHooks,
  sidebarLink,
  subscribedToOneBlock,
  switchNamed,
} from './app-test-kit.ts'
import {
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  settle,
} from './fake-api.ts'
import { notProcessedText } from './processing.ts'
import { defaultRoute } from './route.ts'
import { audienceLinkText, videosLinkText } from './sidebar.ts'
import { detailThumbnailSizes, listThumbnailSizes } from './thumbnail.ts'
import { allTrafficSources, trafficSourceLabel } from './traffic-sources.ts'
import { minImpressionsLabel, pageSizeLabel } from './video-list.ts'
import { refusedPageText, retryText, stepLabelOf } from './video-step.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

describe("the steps on a video's detail screen", () => {
  const steppedThrough = [
    fakeVideo,
    { ...fakeVideo, id: 'video-2', title: 'Another video' },
    { ...fakeVideo, id: 'video-3', title: 'A third video' },
  ]

  /** The first stepper's two places, previous then next, by their text: the stepper shows twice. */
  function stepTexts(container: HTMLElement): (string | null)[] {
    return ['previous', 'next'].map(
      (direction) => container.querySelector(`a.video-stepper-${direction}`)?.textContent ?? null,
    )
  }

  test.each([
    ['no sort, so newest first', '', 'Newer video', 'Older video'],
    ['newest first', '?sort=-publishedAt', 'Newer video', 'Older video'],
    ['oldest first', '?sort=publishedAt', 'Older video', 'Newer video'],
    ['a metric sort', '?sort=-engagedViews', 'Previous in list', 'Next in list'],
  ])(
    "read in a list with %s by which way each goes, and are named for that and the neighbour's title",
    async (_, query, previous, next) => {
      const api = installFakeApi()
      api.videos = steppedThrough
      const { container } = await render(`videos/video-2${query}`)

      expect(stepTexts(container)).toEqual([previous, next])
      expect(linkLabelled(container, `${previous}: A video`).className).toBe(
        'video-stepper-previous',
      )
      expect(linkLabelled(container, `${next}: A third video`).className).toBe('video-stepper-next')
      expect(linkNamed(container, previous).getAttribute('aria-label')).toBe(`${previous}: A video`)
    },
  )

  test("send video_stepped with the list's direction, not the words on the button", async () => {
    const api = installFakeApi()
    api.videos = steppedThrough
    const { container, address } = await render('videos/video-2?sort=publishedAt')
    vi.mocked(track).mockClear()

    await click(linkLabelled(container, 'Newer video: A third video'))
    expect(address()).toBe('videos/video-3?sort=publishedAt')
    await click(linkLabelled(container, 'Older video: Another video'))
    expect(address()).toBe('videos/video-2?sort=publishedAt')

    expect(
      vi
        .mocked(track)
        .mock.calls.map(([event]) => event)
        .filter(({ name }) => name === 'video_stepped'),
    ).toEqual([
      { name: 'video_stepped', direction: 'next' },
      { name: 'video_stepped', direction: 'previous' },
    ])
  })
})

describe("a video's thumbnail", () => {
  test.each([
    ['on the list', '', '.video-list-thumbnail', listThumbnailSizes],
    ['on the video page', 'videos/video-1', '.video-detail-thumbnail', detailThumbnailSizes],
  ])('%s offers the browser the sizes of its own place', async (_, address, place, sizes) => {
    const api = installFakeApi()
    const medium = 'https://i.ytimg.com/vi/video-1/mqdefault.jpg'
    api.videos = [{ ...fakeVideo, thumbnailUrl: medium, thumbnails: [{ url: medium, width: 320 }] }]
    const { container } = await render(address)

    expect(container.querySelector(`${place} img`)?.getAttribute('sizes')).toBe(sizes)
  })
})

describe('the placeholder of a video Google has not processed while its detail is read', () => {
  /** The places of the sections a processed video's answer fills, which an awaiting one does not. */
  const sectionPlaces = [
    '.placeholder-card',
    '.placeholder-chart',
    '.placeholder-since-publish-table',
    '.video-detail-breakdowns',
  ]

  // The note on how current the numbers are is the controls bar's (stillstats#385), so the
  // placeholder holds no place for it.
  test('opened from its list row, holds only the awaiting answer, with no place after it for the note on how current the numbers are, and the answer then lands in its place', async () => {
    const api = installFakeApi()
    api.videos = [
      { ...fakeVideo, id: 'video-awaiting', title: 'A new video', awaitingProcessing: true },
    ]
    const { container } = await render()

    // The screen's own read of the list page waits too, so the row the list read is all it knows.
    const steps = holdBoth(api, 'GET /api/channels/c-1/videos')
    const detail = holdBoth(api, 'GET /api/channels/c-1/videos/video-awaiting')
    await click(linkNamed(container, 'A new video'))

    const placeholders = container.querySelector('.placeholders')
    const notProcessed = placeholders?.querySelectorAll('.placeholder-not-processed')
    expect(notProcessed).toHaveLength(1)
    expect(notProcessed?.[0]?.nextElementSibling).toBeNull()
    for (const place of sectionPlaces) expect(placeholders?.querySelector(place)).toBeNull()

    await act(async () => {
      steps.release()
      detail.release()
    })
    await settle()
    expect(container.querySelector('.placeholders')).toBeNull()
    expect(container.textContent).toContain(notProcessedText)
  })

  test('opened cold at its address, which the page knows nothing of beforehand, holds every section', async () => {
    const api = installFakeApi()
    api.videos = [
      { ...fakeVideo, id: 'video-cold', title: 'A cold video', awaitingProcessing: true },
    ]
    const list = holdBoth(api, 'GET /api/channels/c-1/videos')
    const detail = holdBoth(api, 'GET /api/channels/c-1/videos/video-cold')
    const { container } = await render('videos/video-cold')

    const placeholders = container.querySelector('.placeholders')
    expect(placeholders).not.toBeNull()
    expect(placeholders?.querySelector('.placeholder-not-processed')).toBeNull()
    for (const place of sectionPlaces) expect(placeholders?.querySelector(place)).not.toBeNull()

    await act(async () => {
      list.release()
      detail.release()
    })
    await settle()
  })
})

describe("the list pages a video's detail screen reads for its steps", () => {
  test.each([
    ['the default preferences', {}, '10', 'public'],
    ['a saved page size and visibility', { pageSize: 25, visibility: 'all' }, '25', 'all'],
  ] as const)(
    "with %s, are read with the list's own query, apart from the page, so the API answers them from the list's cached read",
    async (_, preferences, pageSize, visibility) => {
      const api = installFakeApi(preferences)
      api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
      api.pageCount = 2
      const { container } = await render('?window=last90&sort=-views')
      const listReads = () => api.requests.filter(({ path }) => path.endsWith('/videos'))
      const listQuery = listReads().at(-1)?.query.toString()
      const before = listReads().length

      await click(linkNamed(container, 'A video'))

      const stepReads = listReads()
        .slice(before)
        .map(({ query }) => new URLSearchParams(query))
      expect(stepReads.map((query) => query.get('page'))).toEqual(['1', '2'])
      for (const query of stepReads) {
        expect([query.get('pageSize'), query.get('visibility')]).toEqual([pageSize, visibility])
        query.set('page', '1')
      }
      expect(stepReads.map(String)).toEqual([listQuery, listQuery])
    },
  )
})

/** The page numbers the app asked the video list for, in order. */
function pagesRead(api: FakeApi): string[] {
  return api.requests
    .filter(({ method, path }) => method === 'GET' && path.endsWith('/videos'))
    .map(({ query }) => query.get('page') ?? '1')
}

/** The first stepper's next place: the stepper shows twice. */
function nextPlace(container: HTMLElement): Element {
  const place = container.querySelector('.video-stepper-next')
  if (!place) throw new Error('No next place')
  return place
}

describe("the pager's landing on the video list", () => {
  /** The list's table, the one node that stays through a page's read. */
  function listTable(container: HTMLElement): HTMLTableElement {
    const table = container.querySelector<HTMLTableElement>('.video-list-scroll table')
    if (!table) throw new Error('No list table')
    return table
  }

  /**
   * Gives the page the sizes happy-dom has no layout for: scrolled 200px, the list's table 900px
   * down the screen and the controls bar 80px tall, so a landing asks for a scroll to 1020px. Spies
   * the scroll the app asks for.
   */
  function laidOut(container: HTMLElement) {
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(200)
    vi.spyOn(listTable(container), 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 900, width: 1000, height: 600 }),
    )
    const bar = container.querySelector('.controls-bar')
    if (!bar) throw new Error('No controls bar')
    vi.spyOn(bar as HTMLElement, 'offsetHeight', 'get').mockReturnValue(80)
    return vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  }
  const landingTop = 1020

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test.each([
    ['Next page', '?page=1', 2],
    ['Previous page', '?page=3', 2],
    ['First page', '?page=4', 1],
    ['Last page', '?page=2', 5],
  ])(
    '%s does not ask for the top of the page, brings the table under the controls bar and moves focus to it, its caption naming the new page',
    async (link, address, page) => {
      const api = installFakeApi()
      api.pageCount = 5
      const { container } = await render(address)
      const scrollTo = laidOut(container)

      await click(linkNamed(container, link))

      expect(scrollTo).not.toHaveBeenCalledWith(0, 0)
      expect(scrollTo).toHaveBeenCalledWith({ top: landingTop })
      const table = listTable(container)
      expect(document.activeElement).toBe(table)
      expect(table.getAttribute('tabindex')).toBe('-1')
      expect(table.querySelector('caption')?.textContent).toBe(`Videos, page ${page} of 5`)
    },
  )

  test.each([
    [
      'First page',
      '?window=last90&sort=-views&format=short&page=4&pageSize=25&visibility=all',
      '?window=last90&sort=-views&format=short&pageSize=25&visibility=all',
      '1',
    ],
    [
      'Last page',
      '?window=last90&sort=-views&format=short&pageSize=25&visibility=all',
      '?window=last90&sort=-views&format=short&page=5&pageSize=25&visibility=all',
      '5',
    ],
  ])(
    "%s opens its page and keeps the list's window, sort, format, page size and visibility",
    async (link, start, end, page) => {
      const api = installFakeApi()
      api.pageCount = 5
      const { container, address } = await render(start)

      await click(linkNamed(container, link))

      expect(address()).toBe(end)
      const lastRead = api.requests.filter(({ path }) => path.endsWith('/videos')).at(-1)?.query
      expect(pagesRead(api).at(-1)).toBe(page)
      expect(lastRead?.get('window')).toBe('last90')
      expect(lastRead?.get('sort')).toBe('-views')
      expect(lastRead?.get('format')).toBe('short')
      expect(lastRead?.get('pageSize')).toBe('25')
      expect(lastRead?.get('visibility')).toBe('all')
    },
  )

  test('under "Publish day", the publish day top above the list stays while the next page reads, so the table it landed on does not ride up', async () => {
    const api = installFakeApi()
    api.pageCount = 5
    api.publishDayTop = [
      { id: 'top-1', title: 'A top video', publishedAt: fakeVideo.publishedAt, engagedViews: 90 },
      {
        id: 'top-2',
        title: 'Another top video',
        publishedAt: fakeVideo.publishedAt,
        engagedViews: 40,
      },
    ]
    const { container } = await render('?window=first1&page=1')
    laidOut(container)
    const nextPage = holdBoth(api, `GET /api/channels/${fakeChannel.id}/videos`)

    await click(linkNamed(container, 'Next page'))

    expect(container.querySelector('.video-list-scroll .placeholder')).not.toBeNull()
    const top = container.querySelector('.publish-day-top')
    expect([...(top?.querySelectorAll('li a') ?? [])].map((link) => link.textContent)).toEqual([
      'A top video',
      'Another top video',
    ])
    nextPage.release()
    await settle()
  })

  test("a video's title link still asks for the top of the screen", async () => {
    const api = installFakeApi()
    api.pageCount = 5
    const { container } = await render()
    const scrollTo = laidOut(container)

    await click(linkNamed(container, 'A video'))

    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(scrollTo).not.toHaveBeenCalledWith({ top: landingTop })
  })

  test("a single-page list's caption names its one page", async () => {
    installFakeApi()
    const { container } = await render()

    expect(listTable(container).querySelector('caption')?.textContent).toBe('Videos, page 1 of 1')
  })

  test('an empty list is still named "Videos" for a screen reader', async () => {
    const api = installFakeApi()
    api.videos = []
    api.pageCount = 0
    const { container } = await render('?format=short')

    expect(container.textContent).toContain('This channel has no public uploads in this format.')
    const list = container.querySelector('section.video-list')
    expect(list?.getAttribute('aria-label')).toBe('Videos')
  })

  test('a list with rows carries the same name, and its caption still names the page', async () => {
    const api = installFakeApi()
    api.pageCount = 5
    const { container } = await render()

    const list = container.querySelector('section.video-list')
    expect(list?.getAttribute('aria-label')).toBe('Videos')
    expect(listTable(container).querySelector('caption')?.textContent).toBe('Videos, page 1 of 5')
  })

  // One case per check in the guard that leaves a click to the browser (creator-analytics#340). A
  // browser sends a middle button as `auxclick`, not `click`, so the Middle case pins the
  // guard against a non-primary `click`, the one happy-dom delivers to React's `onClick`, not a
  // real middle click; the browser walk does not cover a middle click either.
  test.each<{ name: string; init: MouseEventInit }>([
    { name: 'Cmd', init: { metaKey: true } },
    { name: 'Ctrl', init: { ctrlKey: true } },
    { name: 'Shift', init: { shiftKey: true } },
    { name: 'Alt', init: { altKey: true } },
    { name: 'Middle', init: { button: 1 } },
  ])(
    '$name-click on Next page is left to the browser: no scroll and no focus move',
    async ({ init }) => {
      const api = installFakeApi()
      api.pageCount = 5
      const { container, address } = await render('?page=1')
      const scrollTo = laidOut(container)
      const before = address()
      // The test stands in for the browser's new tab, so the page here stays put.
      container.addEventListener('click', (event) => event.preventDefault())

      await act(async () => {
        linkNamed(container, 'Next page').dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, ...init }),
        )
      })
      await settle()

      expect(scrollTo).not.toHaveBeenCalled()
      expect(document.activeElement).not.toBe(listTable(container))
      expect(address()).toBe(before)
    },
  )

  test.each(['status', 'network'] as const)(
    'Next page with the page read refused (%s) leaves keyboard focus on the list, not on the page body',
    async (how) => {
      const api = installFakeApi()
      api.pageCount = 5
      const { container } = await render('?page=1')
      laidOut(container)
      api.failNext(listRoute, how)
      // A keyboard user tabs to the link, then presses Enter on it.
      const next = linkNamed(container, 'Next page')
      next.focus()
      expect(document.activeElement).toBe(next)

      await click(next)

      const alert = container.querySelector('.video-list [role="alert"]')
      expect(alert).not.toBeNull()
      expect(alert?.getAttribute('tabindex')).toBe('-1')
      expect(document.activeElement).toBe(alert)
    },
  )

  test('leaves keyboard focus the creator moved while the next page reads where they put it when the read is refused', async () => {
    const api = installFakeApi()
    api.pageCount = 5
    const { container } = await render('?page=1')
    laidOut(container)
    const nextPage = api.hold(listRoute)
    api.failNext(listRoute)

    await click(linkNamed(container, 'Next page'))
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    act(() => wordmark.focus())
    await act(async () => nextPage.fail())
    await settle()

    expect(container.querySelector('.video-list [role="alert"]')).not.toBeNull()
    expect(document.activeElement).toBe(wordmark)
  })

  test('a refused read no pager link led to takes no focus', async () => {
    const api = installFakeApi()
    api.pageCount = 5
    api.failNext(listRoute)

    const { container } = await render('?page=1')

    const refusal = container.querySelector('.video-list [role="alert"]')
    expect(refusal).not.toBeNull()
    expect(document.activeElement).not.toBe(refusal)
  })

  test('a refused re-read of the first page after Next then Previous keeps focus in the list', async () => {
    const api = installFakeApi()
    api.pageCount = 5
    const { container } = await render('?page=1')
    laidOut(container)
    const page2 = api.hold(listRoute)
    api.failNext(listRoute)

    await click(linkNamed(container, 'Next page'))
    await click(linkNamed(container, 'Previous page'))
    await settle()

    const alert = container.querySelector('.video-list [role="alert"]')
    expect(alert).not.toBeNull()
    expect(document.activeElement).toBe(alert)
    page2.release()
  })

  test.each(['status', 'network'] as const)(
    'a sort heading pressed with its read refused (%s) leaves keyboard focus on the list, not on the page body',
    async (how) => {
      const api = installFakeApi()
      const { container } = await render()
      api.failNext(listRoute, how)
      // A keyboard user tabs to the heading, then presses Enter on it.
      const heading =
        listTable(container).querySelector<HTMLButtonElement>('button.sortable-heading')
      if (!heading) throw new Error('No sortable heading in the list')
      heading.focus()
      expect(document.activeElement).toBe(heading)

      await click(heading)

      const alert = container.querySelector('.video-list [role="alert"]')
      expect(alert).not.toBeNull()
      expect(alert?.getAttribute('tabindex')).toBe('-1')
      expect(document.activeElement).toBe(alert)
    },
  )

  test('leaves keyboard focus the creator moved while a sort reads where they put it when the read is refused', async () => {
    const api = installFakeApi()
    const { container } = await render()
    const sorted = api.hold(listRoute)
    const heading = listTable(container).querySelector<HTMLButtonElement>('button.sortable-heading')
    if (!heading) throw new Error('No sortable heading in the list')
    heading.focus()

    await click(heading)
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    act(() => wordmark.focus())
    expect(container.querySelector('.video-list [role="alert"]')).toBeNull()
    await act(async () => sorted.fail())
    await settle()

    expect(container.querySelector('.video-list [role="alert"]')).not.toBeNull()
    expect(document.activeElement).toBe(wordmark)
  })

  test('after Next page answers, a refused read the visibility switch starts takes no focus', async () => {
    const api = installFakeApi()
    api.pageCount = 5
    const { container } = await render('?page=1')
    laidOut(container)
    await click(linkNamed(container, 'Next page'))
    // Focus on the page, where a refusal that followed a pager link would take it.
    act(() => (document.activeElement as HTMLElement).blur())
    expect(document.activeElement).toBe(document.body)
    api.failNext(listRoute)

    await click(switchNamed(container, 'Show unlisted and private'))

    const alert = container.querySelector('.video-list [role="alert"]')
    expect(alert).not.toBeNull()
    expect(document.activeElement).not.toBe(alert)
  })
})

// creator-analytics#944 review pass 3 F3.1: the traffic source select and the minimum impressions
// field leave the controls row when the list stops offering them, under the creator who has one
// focused; focus then goes to the control before them, not the page.
describe('the history filters leaving the controls row with focus in one', () => {
  function minimumFieldIn(container: HTMLElement): HTMLInputElement | null {
    const label = [...container.querySelectorAll('label')].find((each) =>
      each.textContent?.startsWith(minImpressionsLabel),
    )
    return label?.querySelector('input') ?? null
  }

  /**
   * Renders a paid channel whose list answered with the history earlier on this page load, so its
   * controls hold their place, then mounts the list anew with its next read held, which then
   * answers without the history: the list's memo of its last answer is the page's, not the test's,
   * so a first read of the page load cannot be staged here once another test has answered.
   */
  async function readingAfterAnAnswerWithHistory() {
    const api = installFakeApi()
    api.entitlements = entitlementsOf(subscribedToOneBlock, {
      channelId: fakeChannel.id,
      tier: 'paid',
      canManage: true,
    })
    api.listHistory = { firstDay: '2026-10-03', newestDay: '2026-10-04' }
    await render()
    rendered?.unmount()
    api.listHistory = undefined
    const read = holdBoth(api, listRoute)
    const { container } = await render()
    return { container, read }
  }

  async function renderProWithMinimumField(search?: string) {
    const api = installFakeApi()
    api.entitlements = entitlementsOf(subscribedToOneBlock, {
      channelId: fakeChannel.id,
      tier: 'paid',
      canManage: true,
    })
    api.listHistory = { firstDay: '2026-10-03', newestDay: '2026-10-04' }
    const { container } = await render(search)
    const minimum = minimumFieldIn(container)
    if (!minimum) throw new Error('No minimum impressions field')
    return { container, minimum }
  }

  test('on a Pro channel, a minimum committed with Enter keeps focus in the minimum field', async () => {
    const { container, minimum } = await renderProWithMinimumField()
    act(() => minimum.focus())

    await act(async () => {
      minimum.value = '500'
      minimum.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await settle()

    expect(window.location.search).toContain('minImpressions=500')
    expect(document.activeElement).toBe(minimumFieldIn(container))
  })

  test('a change of the minimum in the address puts the new minimum in the field', async () => {
    const { container } = await renderProWithMinimumField('?minImpressions=500')

    await act(async () => {
      window.history.pushState(null, '', '?minImpressions=100')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()

    expect(minimumFieldIn(container)?.value).toBe('100')
  })

  test('on a free channel, choosing All sources gives focus to Videos per page', async () => {
    installFakeApi()
    const { container } = await render('?trafficSource=YT_SEARCH')
    const source = selectNamed(container, trafficSourceLabel)
    act(() => source.focus())

    await choose(container, trafficSourceLabel, allTrafficSources)

    expect(comboboxesNamed(container, trafficSourceLabel)).toEqual([])
    expect(document.activeElement).toBe(selectNamed(container, pageSizeLabel))
  })

  test('on a free channel, emptying the minimum and pressing Enter gives focus to Videos per page', async () => {
    installFakeApi()
    const { container } = await render('?minImpressions=500')
    const minimum = minimumFieldIn(container)
    if (!minimum) throw new Error('No minimum impressions field')
    act(() => minimum.focus())

    await act(async () => {
      minimum.value = ''
      minimum.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await settle()

    expect(minimumFieldIn(container)).toBeNull()
    expect(document.activeElement).toBe(selectNamed(container, pageSizeLabel))
  })

  test('an answer without the history, landing with the select focused, gives focus to Videos per page', async () => {
    const { container, read } = await readingAfterAnAnswerWithHistory()
    const source = selectNamed(container, trafficSourceLabel)
    act(() => source.focus())

    await act(async () => read.release())
    await settle()

    expect(comboboxesNamed(container, trafficSourceLabel)).toEqual([])
    expect(document.activeElement).toBe(selectNamed(container, pageSizeLabel))
  })

  test('an answer without the history leaves focus the creator moved off the select where they put it', async () => {
    const { container, read } = await readingAfterAnAnswerWithHistory()
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    act(() => selectNamed(container, trafficSourceLabel).focus())
    act(() => wordmark.focus())

    await act(async () => read.release())
    await settle()

    expect(comboboxesNamed(container, trafficSourceLabel)).toEqual([])
    expect(document.activeElement).toBe(wordmark)
  })
})

describe('a CTR or impressions sort the list cannot show', () => {
  test('refused for a channel whose history is not readable, the list runs newest first in place of the address', async () => {
    const api = installFakeApi()
    api.failNext(listRoute, { status: 403, body: { error: 'sort_without_history' } })
    const entries = window.history.length
    const { container, address } = await render('?sort=-ctr')

    expect(address()).toBe('')
    expect(window.history.length).toBe(entries)
    expect(vi.mocked(track).mock.calls.map(([{ name }]) => name)).toEqual(['video_list_viewed'])
    expect(alertOf(container)).toBeNull()
    expect(
      api.requests
        .filter(({ path }) => path.endsWith('/videos'))
        .map(({ query }) => query.get('sort')),
    ).toEqual(['-ctr', '-publishedAt'])
    expect(container.querySelector('.video-list tbody tr')).not.toBeNull()
  })

  test('with a traffic source in the address, the newest first read refused for the filter shows its refusal and the filter to clear', async () => {
    const api = installFakeApi()
    api.failNext(listRoute, { status: 403, body: { error: 'sort_without_history' } })
    api.failNext(listRoute, { status: 403, body: { error: 'filter_without_history' } })
    const { container, address } = await render('?sort=-ctr&trafficSource=YT_SEARCH')

    expect(address()).toBe('?trafficSource=YT_SEARCH')
    expect(alertOf(container)).not.toBeNull()
    expect(comboboxesNamed(container, trafficSourceLabel)).not.toEqual([])
    expect(
      api.requests
        .filter(({ path }) => path.endsWith('/videos'))
        .map(({ query }) => query.get('sort')),
    ).toEqual(['-ctr', '-publishedAt'])
  })
})

describe('a refused list page next to the video on view', () => {
  /** Opens video-1, on page 1 of two pages and at or next to its end, with the read of page 2 refused. */
  async function openedWithPageTwoRefused(api: FakeApi): Promise<RenderedApp> {
    api.pageCount = 2
    const pageOne = api.hold(listRoute)
    api.failNext(listRoute)
    const shown = await render('videos/video-1')
    await act(async () => pageOne.release())
    await settle()
    expect(pagesRead(api)).toEqual(['1', '2'])
    return shown
  }

  test('shows its failure and Try again in the next place, where the end of the list shows neither', async () => {
    installFakeApi()
    const end = await render('videos/video-1')
    expect(nextPlace(end.container).textContent).toBe('')
    expect(nextPlace(end.container).querySelector('button')).toBeNull()
    end.unmount()
    vi.unstubAllGlobals()

    const { container } = await openedWithPageTwoRefused(installFakeApi())

    expect(nextPlace(container).textContent).toContain(refusedPageText)
    expect(nextPlace(container).querySelector('button')?.textContent).toBe(retryText)
  })

  test('is read again by Try again, which holds the empty place while it reads and then shows the step', async () => {
    const api = installFakeApi()
    const { container } = await openedWithPageTwoRefused(api)
    const tracked = vi.mocked(track).mock.calls.length

    const retried = api.hold(listRoute)
    await click(buttonNamed(container, retryText))
    expect(nextPlace(container).textContent).toBe('')
    expect(nextPlace(container).querySelector('button')).toBeNull()
    await act(async () => retried.release())
    await settle()

    expect(pagesRead(api)).toEqual(['1', '2', '2'])
    expect(
      linkLabelled(container, stepLabelOf('next', defaultRoute.sort, fakeVideo.title)),
    ).not.toBeNull()
    // No product event for Try again: the API's logs record each failed list read.
    expect(vi.mocked(track).mock.calls.length).toBe(tracked)
  })

  test('keeps keyboard focus in the stepper while Try again reads, and gives it to the step once it lands', async () => {
    const api = installFakeApi()
    const { container } = await openedWithPageTwoRefused(api)
    const button = buttonNamed(container, retryText)
    const stepper = button.closest('nav')
    act(() => button.focus())

    const retried = api.hold(listRoute)
    await click(button)
    expect(document.activeElement).toBe(stepper)
    await act(async () => retried.release())
    await settle()

    expect(document.activeElement).toBe(
      linkLabelled(container, stepLabelOf('next', defaultRoute.sort, fakeVideo.title)),
    )
  })

  test('gives keyboard focus back to Try again when the page is refused again', async () => {
    const api = installFakeApi()
    const { container } = await openedWithPageTwoRefused(api)
    act(() => buttonNamed(container, retryText).focus())

    api.failNext(listRoute)
    await click(buttonNamed(container, retryText))

    expect(pagesRead(api)).toEqual(['1', '2', '2'])
    expect(document.activeElement).toBe(buttonNamed(container, retryText))
  })

  test('leaves keyboard focus the creator moved out of the stepper while Try again reads where they put it', async () => {
    const api = installFakeApi()
    const { container } = await openedWithPageTwoRefused(api)
    const button = buttonNamed(container, retryText)
    act(() => button.focus())

    const retried = api.hold(listRoute)
    await click(button)
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    act(() => wordmark.focus())
    await act(async () => retried.release())
    await settle()

    expect(
      linkLabelled(container, stepLabelOf('next', defaultRoute.sort, fakeVideo.title)),
    ).not.toBeNull()
    expect(document.activeElement).toBe(wordmark)
  })

  test('is read again, once, by a step to another video that needs it', async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    const { container, address } = await openedWithPageTwoRefused(api)

    await click(linkLabelled(container, stepLabelOf('next', defaultRoute.sort, 'Another video')))

    expect(address()).toBe('videos/video-2')
    expect(pagesRead(api)).toEqual(['1', '2', '2'])
    expect(
      linkLabelled(container, stepLabelOf('next', defaultRoute.sort, fakeVideo.title)),
    ).not.toBeNull()
  })
})

describe('a refused list page holding the video on view', () => {
  const another = stepLabelOf('next', defaultRoute.sort, 'Another video')

  /** Opens video-1, first of two videos on the list's one page, with the read of that page refused. */
  async function openedWithItsPageRefused(api: FakeApi): Promise<RenderedApp> {
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    api.failNext(listRoute)
    const shown = await render('videos/video-1')
    expect(pagesRead(api)).toEqual(['1'])
    return shown
  }

  /** The first stepper: the stepper shows twice. */
  function firstStepper(container: HTMLElement): HTMLElement {
    const stepper = container.querySelector<HTMLElement>('nav.video-stepper')
    if (!stepper) throw new Error('No stepper')
    return stepper
  }

  test("shows the stepper's failure and one Try again, where a page without the video shows no stepper", async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    const page = api.hold(listRoute)
    const elsewhere = await render('videos/video-2')
    api.videos = [fakeVideo]
    await act(async () => page.release())
    await settle()
    expect(elsewhere.container.querySelector('nav.video-stepper')).toBeNull()
    elsewhere.unmount()
    vi.unstubAllGlobals()

    const { container } = await openedWithItsPageRefused(installFakeApi())

    const steppers = [...container.querySelectorAll('nav.video-stepper')]
    expect(steppers).toHaveLength(2)
    for (const stepper of steppers) {
      expect(stepper.textContent).toContain(refusedPageText)
      expect([...stepper.querySelectorAll('button')].map((each) => each.textContent)).toEqual([
        retryText,
      ])
      expect(stepper.querySelector('a')).toBeNull()
    }
  })

  test('is read again by Try again, which holds the empty places while it reads and then shows the steps', async () => {
    const api = installFakeApi()
    const { container } = await openedWithItsPageRefused(api)
    const tracked = vi.mocked(track).mock.calls.length

    const retried = api.hold(listRoute)
    await click(buttonNamed(container, retryText))
    expect(firstStepper(container).textContent).toBe('')
    expect(firstStepper(container).querySelector('a, button')).toBeNull()
    await act(async () => retried.release())
    await settle()

    expect(pagesRead(api)).toEqual(['1', '1'])
    expect(linkLabelled(container, another).className).toBe('video-stepper-next')
    expect(firstStepper(container).textContent).not.toContain(refusedPageText)
    // No product event for Try again: the API's logs record each failed list read.
    expect(vi.mocked(track).mock.calls.length).toBe(tracked)
  })

  test('keeps keyboard focus in the stepper while Try again reads, and gives it to the step once it lands', async () => {
    const api = installFakeApi()
    const { container } = await openedWithItsPageRefused(api)
    const button = buttonNamed(container, retryText)
    const stepper = button.closest('nav')
    act(() => button.focus())

    const retried = api.hold(listRoute)
    await click(button)
    expect(document.activeElement).toBe(stepper)
    await act(async () => retried.release())
    await settle()

    expect(document.activeElement).toBe(linkLabelled(container, another))
  })

  test('keeps keyboard focus in the stepper until the page next to its own lands too', async () => {
    const api = installFakeApi()
    // One video on page 1 of two, so its next video is the first on page 2.
    api.pageCount = 2
    api.failNext(listRoute)
    const { container } = await render('videos/video-1')
    const button = buttonNamed(container, retryText)
    const stepper = button.closest('nav')
    act(() => button.focus())

    const ownPage = api.hold(listRoute)
    const nextPage = api.hold(listRoute)
    await click(button)
    await act(async () => ownPage.release())
    await settle()
    expect(pagesRead(api)).toEqual(['1', '1', '2'])
    expect(document.activeElement).toBe(stepper)
    await act(async () => nextPage.release())
    await settle()

    expect(document.activeElement).toBe(
      linkLabelled(container, stepLabelOf('next', defaultRoute.sort, fakeVideo.title)),
    )
  })

  test('gives keyboard focus back to Try again when the page is refused again', async () => {
    const api = installFakeApi()
    const { container } = await openedWithItsPageRefused(api)
    act(() => buttonNamed(container, retryText).focus())

    api.failNext(listRoute)
    await click(buttonNamed(container, retryText))

    expect(pagesRead(api)).toEqual(['1', '1'])
    expect(document.activeElement).toBe(buttonNamed(container, retryText))
  })

  test('leaves keyboard focus the creator moved out of the stepper while Try again reads where they put it', async () => {
    const api = installFakeApi()
    const { container } = await openedWithItsPageRefused(api)
    const button = buttonNamed(container, retryText)
    act(() => button.focus())

    const retried = api.hold(listRoute)
    await click(button)
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    act(() => wordmark.focus())
    await act(async () => retried.release())
    await settle()

    expect(linkLabelled(container, another)).not.toBeNull()
    expect(document.activeElement).toBe(wordmark)
  })

  test("gives keyboard focus to the video's title when Try again brings the page back without the video", async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    api.failNext(listRoute)
    const { container } = await render('videos/video-2')
    const button = buttonNamed(container, retryText)
    act(() => button.focus())

    // A new upload or a deletion moves the video to another page while the page is refused.
    api.videos = [fakeVideo]
    await click(button)

    expect(container.querySelector('nav.video-stepper')).toBeNull()
    const focused = document.activeElement
    expect(focused?.tagName).toBe('H1')
    expect(focused?.textContent).toBe('Another video')
  })

  test('keeps focus the creator moved while Try again reads when the page lands without the video', async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    api.failNext(listRoute)
    const { container } = await render('videos/video-2')
    const button = buttonNamed(container, retryText)
    act(() => button.focus())

    api.videos = [fakeVideo]
    const page = api.hold(listRoute)
    await click(button)
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    act(() => wordmark.focus())
    await act(async () => page.release())
    await settle()

    expect(container.querySelector('nav.video-stepper')).toBeNull()
    expect(document.activeElement).toBe(wordmark)
  })

  test('leaves focus on the body when a stepper whose Try again was never pressed goes away', async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    const page = api.hold(listRoute)
    const { container } = await render('videos/video-2')
    // The detail landed and focused the title once; the creator then clicks blank page.
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    expect(document.activeElement).toBe(document.body)

    api.videos = [fakeVideo]
    await act(async () => page.release())
    await settle()

    expect(container.querySelector('nav.video-stepper')).toBeNull()
    expect(document.activeElement).toBe(document.body)
  })
})

describe('a refused list page that an arrival by Back or Forward needs', () => {
  const older = (title: string) => stepLabelOf('next', defaultRoute.sort, title)
  const newer = (title: string) => stepLabelOf('previous', defaultRoute.sort, title)

  /**
   * Three videos on page 1 of two, so video-1 needs page 1 alone, while video-2 and video-3, at or
   * next to the page's end, need page 2 too, and video-3's next video is on it. Opens video-1,
   * holds page 2, steps to video-2 then video-3, and returns to video-2 by `back`, with page 2
   * still held, then fails page 2 there.
   */
  async function refusedOnTheWayBack(back: (container: HTMLElement) => Promise<void>) {
    const api = installFakeApi()
    api.videos = [
      fakeVideo,
      { ...fakeVideo, id: 'video-2', title: 'Another video' },
      { ...fakeVideo, id: 'video-3', title: 'A third video' },
    ]
    api.pageCount = 2
    const shown = await render('videos/video-1')
    expect(pagesRead(api)).toEqual(['1'])

    const pageTwo = api.hold(listRoute)
    await click(linkLabelled(shown.container, older('Another video')))
    await click(linkLabelled(shown.container, older('A third video')))
    expect(shown.address()).toBe('videos/video-3')
    await back(shown.container)
    expect(shown.address()).toBe('videos/video-2')
    await act(async () => pageTwo.fail())
    await settle()
    expect(pagesRead(api)).toEqual(['1', '2'])
    return { api, ...shown }
  }

  test('is read again on Back to the video that needs it', async () => {
    const { api, container, address } = await refusedOnTheWayBack((container) =>
      click(linkLabelled(container, newer('Another video'))),
    )

    await act(async () => window.history.back())
    await settle()

    expect(address()).toBe('videos/video-3')
    expect(pagesRead(api)).toEqual(['1', '2', '2'])
    expect(linkLabelled(container, older(fakeVideo.title))).not.toBeNull()
  })

  test('is read again on Forward to the video that needs it', async () => {
    const { api, container, address } = await refusedOnTheWayBack(async () => {
      await act(async () => window.history.back())
      await settle()
    })

    await act(async () => window.history.forward())
    await settle()

    expect(address()).toBe('videos/video-3')
    expect(pagesRead(api)).toEqual(['1', '2', '2'])
    expect(linkLabelled(container, older(fakeVideo.title))).not.toBeNull()
  })
})

describe("a young video's since publish placeholder, while its detail is read", () => {
  // `fakeVideo` was published on 2026-10-01 and the fake's last processed day is 2026-10-04, so the
  // video is 4 days old: its table shows the heading row, Publish day and Lifetime. A video the page
  // has had no answer for holds every stage, 7 rows. The page remembers videos for as long as it
  // lives, which here is the whole file, so each test opens a video of its own id.
  const youngRows = '3'
  const unknownRows = '7'
  const listRead = 'GET /api/channels/c-1/videos'

  function youngVideo(api: FakeApi, id: string) {
    api.videos = [{ ...fakeVideo, id, title: 'A young video' }]
    return `${listRead}/${id}`
  }

  function sincePublishRows(container: HTMLElement): string | undefined {
    return container
      .querySelector<HTMLElement>('.placeholders .placeholder-since-publish-table')
      ?.style.getPropertyValue('--rows')
  }

  test('opened from the list, holds the rows the list answer told of', async () => {
    const api = installFakeApi()
    const detailRead = youngVideo(api, 'young-from-list')
    const { container } = await render()

    // The screen's own reads wait, so the list answer is all it knows.
    const steps = holdBoth(api, listRead)
    const detail = holdBoth(api, detailRead)
    await click(linkNamed(container, 'A young video'))

    expect(sincePublishRows(container)).toBe(youngRows)

    await act(async () => {
      steps.release()
      detail.release()
    })
    await settle()
  })

  test('opened cold at its address, holds every stage, then the rows its list page tells of', async () => {
    const api = installFakeApi()
    const detailRead = youngVideo(api, 'young-cold')
    const list = holdBoth(api, listRead)
    const detail = holdBoth(api, detailRead)
    const { container } = await render('videos/young-cold')
    expect(sincePublishRows(container)).toBe(unknownRows)

    await act(async () => list.release())
    await settle()

    expect(sincePublishRows(container)).toBe(youngRows)

    await act(async () => detail.release())
    await settle()
  })

  test('read again for another window, holds the rows its own answer told of', async () => {
    const api = installFakeApi()
    const detailRead = youngVideo(api, 'young-window')
    // The list pages wait for both windows, so the video's own answer is all the screen knows.
    const lists = [holdBoth(api, listRead), holdBoth(api, listRead)]
    const { container } = await render('videos/young-window')
    expect(container.querySelector('.placeholders')).toBeNull()

    const detail = holdBoth(api, detailRead)
    await choose(container, 'Date range', 'last90')

    expect(sincePublishRows(container)).toBe(youngRows)

    await act(async () => {
      for (const list of lists) list.release()
      detail.release()
    })
    await settle()
  })
})

describe("the launch chart's placeholder while the list is read (creator-analytics#325)", () => {
  // The fake answers its one video on every page, so a page of 1 row, which draws no first-10 note.
  // The page remembers each list answer's rows for as long as it lives, which here is the whole
  // file, so each test reads a route at page size 25 that no other test in the file answers.
  const listRead = 'GET /api/channels/c-1/videos'

  /** Whether the summary's place holds the launch chart's placeholder, and the first-10 note's. */
  function placesHeld(container: HTMLElement) {
    return {
      chart: container.querySelector('.placeholder-chart') !== null,
      firstRowsNote: container.querySelector('.placeholder-first-rows-note') !== null,
    }
  }

  /**
   * Whether `step` draws the first-10 note's place at any commit, even one a later commit in the
   * same step takes back: every node `step` adds or removes is read for it.
   */
  async function drawsFirstRowsNote(container: HTMLElement, step: () => Promise<void>) {
    const touched: Node[] = []
    const record = (records: MutationRecord[]) => {
      for (const each of records) touched.push(...each.addedNodes, ...each.removedNodes)
    }
    const observer = new MutationObserver(record)
    observer.observe(container, { childList: true, subtree: true })
    await step()
    record(observer.takeRecords())
    observer.disconnect()
    const note = '.placeholder-first-rows-note'
    return touched.some(
      (node) =>
        node instanceof Element && (node.matches(note) || node.querySelector(note) !== null),
    )
  }

  test('back from a video opened from a page of 10 rows or fewer, holds no first-10 note place', async () => {
    const api = installFakeApi({ pageSize: 25 })
    const { container } = await render('?window=first28')
    await click(linkNamed(container, fakeVideo.title))

    const list = holdBoth(api, listRead)
    await act(async () => window.history.back())
    expect(placesHeld(container)).toEqual({ chart: true, firstRowsNote: false })

    await act(async () => list.release())
    await settle()
  })

  test('on a page the list has not answered, holds the first-10 note place at page size 25', async () => {
    const api = installFakeApi({ pageSize: 25 })
    api.pageCount = 2
    const list = holdBoth(api, listRead)
    const { container } = await render('?window=first7&page=2')
    expect(placesHeld(container)).toEqual({ chart: true, firstRowsNote: true })

    await act(async () => list.release())
    await settle()
  })

  // creator-analytics#376: the list reads a watch-time sort with Watch hours off newest first, and
  // remembers its answer under that read, so the note place reads its row count there too. Back
  // lands on the sorted address for the one commit before the list's address replace.
  test('back mid read to a sort the list reads newest first, draws no first-10 note place for its 1 row', async () => {
    const api = installFakeApi({ pageSize: 25, watchTimeColumn: false })
    api.pageCount = 2
    const { container } = await render('?window=first365&format=short')
    await click(linkNamed(container, 'Next page'))
    // An entry App has not followed, sorted by watch time, which Back from the next move lands on.
    window.history.pushState(
      null,
      '',
      '?window=first365&format=short&sort=-estimatedMinutesWatched',
    )

    const list = holdBoth(api, listRead)
    await click(linkNamed(container, 'Previous page'))
    const drawn = await drawsFirstRowsNote(container, () => act(async () => window.history.back()))
    expect(drawn).toBe(false)
    expect(placesHeld(container)).toEqual({ chart: true, firstRowsNote: false })

    await act(async () => list.release())
    await settle()
  })
})

describe("the video list's placeholder rows after Back (creator-analytics#344)", () => {
  // The fake answers its one video on every page, so a page of 1 row. The page remembers each list
  // answer's rows for as long as it lives, which here is the whole file, so the test reads a route
  // at page size 25 that no other test in the file answers.
  const listRead = 'GET /api/channels/c-1/videos'

  test('back from a video opened from a page of 1 row, holds 1 placeholder row', async () => {
    const api = installFakeApi({ pageSize: 25 })
    const { container } = await render('?window=first90')
    await click(linkNamed(container, fakeVideo.title))

    const list = holdBoth(api, listRead)
    await act(async () => window.history.back())
    const rows = container.querySelector('.video-list-rows')
    expect(rows?.getAttribute('aria-busy')).toBe('true')
    expect(rows?.querySelectorAll('tbody tr')).toHaveLength(1)

    await act(async () => list.release())
    await settle()
  })
})

describe('the bar places a placeholder holds after the same read answered (creator-analytics#510)', () => {
  // The page remembers each answer's bars for as long as it lives, which here is the whole file, so
  // each test reads an address no other test in the file reads.

  test('the publish day top placeholder holds the bars the read answered, back from a video', async () => {
    const api = installFakeApi()
    api.publishDayTop = [
      {
        id: 'top-1',
        title: 'A first day video',
        publishedAt: '2026-10-01T16:00:00.000Z',
        engagedViews: 90,
      },
      {
        id: 'top-2',
        title: 'A second day video',
        publishedAt: '2026-09-30T16:00:00.000Z',
        engagedViews: 40,
      },
    ]
    const { container } = await render('?window=first1&format=short')
    await click(linkNamed(container, fakeVideo.title))

    const list = holdBoth(api, `GET /api/channels/${fakeChannel.id}/videos`)
    await act(async () => window.history.back())
    const placeholder = container.querySelector('.video-detail-section[aria-busy="true"]')
    expect(placeholder?.querySelectorAll('.placeholder-bar-row')).toHaveLength(2)

    await act(async () => list.release())
    await settle()
  })

  test("the Audience placeholder holds the bars each section of the read answered, and an empty section's text place, on the next visit", async () => {
    const api = installFakeApi()
    api.genders = []
    const { container } = await render('audience?window=last90&format=video')
    await click(sidebarLink(container, videosLinkText))

    const audience = holdBoth(api, `GET /api/channels/${fakeChannel.id}/audience`)
    await click(sidebarLink(container, audienceLinkText))
    const cards = [
      ...container.querySelectorAll('.audience-grid[aria-busy="true"] .video-detail-section'),
    ]
    // The fake answers three rows in each section but the genders, and one subscriber split.
    expect(cards.map((card) => card.querySelectorAll('.placeholder-bar-row').length)).toEqual([
      3, 3, 3, 3, 0, 3, 3, 0,
    ])
    expect(cards[4]?.querySelector('.placeholder-audience-empty-text')).not.toBeNull()

    await act(async () => audience.release())
    await settle()
  })
})
