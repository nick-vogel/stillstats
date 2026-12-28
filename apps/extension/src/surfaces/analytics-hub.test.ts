// @vitest-environment jsdom
// Limits: jsdom applies no stylesheet and lays nothing out, so these tests see which period the
// surface reads and where the figure and the line sit in Studio's markup, not how they look. The
// fixtures are five saves of one video's page in US English, one per selected period, cut to the
// Key metrics section, so no test sees how Studio words the periods in another language, what the
// page shows for a video a few days old, or how Studio itself redraws the section when the creator
// picks a period: a test swaps one save's section for another's. Hand check (stillstats#92): in
// Chrome, on a real video, pick each of the three tabs and one period from the More menu; each shows
// the figure under Studio's Views number for that period, or "Lifetime" under it, in the light and
// the dark theme, with a screenshot on stillstats#92.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../messages.ts'
import type { VideosRead } from '../product-api.ts'
import { videoAnalyticsPage } from './analytics.ts'
import { lineClicks } from './line-clicks.ts'
import { giveUpAfterMs, reportThrough, watchPage } from './page-watcher.ts'
import { loadStudioPage, type StudioPage, savedStudioElement } from './saved-pages.ts'
import { answerWith, eventsIn, shownOn, videoOf } from './testing.ts'

const origin = 'https://stillstats.example'
const hubUrl = 'https://studio.youtube.com/video/ownvideo002/analytics/hub_overview'
const pageVideo = videoOf('ownvideo002', 1234)

const sectionSelector =
  '[data-target-id="video_overview_time_period_dependent_section_ownvideo002"]'
const section = () => document.querySelector(sectionSelector)
const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
const chips = () => [...document.querySelectorAll('chip-bar-view-model button')]

function textIn(host: Element | null | undefined): string {
  return [...(host?.shadowRoot?.children ?? [])]
    .filter((node) => node.localName !== 'style')
    .map((node) => node.textContent)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Studio's card whose heading is `heading`, as the creator finds it. */
const studioCard = (heading: string) =>
  [...document.querySelectorAll('yt-card-view-model')].find(
    (card) => card.querySelector('h2')?.textContent === heading,
  )

const figureHost = () => hosts().find((host) => studioCard('Views')?.contains(host))
const lineHost = () => hosts().find((host) => !studioCard('Views')?.contains(host))
const linkedWindow = () => {
  const link = lineHost()?.shadowRoot?.querySelector('a')
  return link && new URL(link.href).searchParams.get('window')
}

let asked: BackgroundRequest[]
let url: string
let watcher: { navigated(to: string): void; stop(): void }

async function showPage(read: () => VideosRead | Promise<VideosRead>, at = hubUrl): Promise<void> {
  asked = []
  url = at
  const ask = (async (request: BackgroundRequest) => {
    asked.push(request)
    return request.type === 'read-videos' ? read() : true
  }) as AskBackground
  watcher = watchPage({
    document,
    url: () => url,
    surfaces: [videoAnalyticsPage({ ask, origin, locale: 'en-GB', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
}

const answered = () => answerWith([pageVideo])
const windowsAsked = () =>
  asked.flatMap((request) => (request.type === 'read-videos' ? [request.window] : []))

/** The creator picks another period: Studio draws the section as the save of that period has it. */
const pick = (page: StudioPage) => section()?.replaceWith(savedStudioElement(page, sectionSelector))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  watcher.stop()
  vi.useRealTimers()
})

describe("a video's new analytics page, against a save of each period", () => {
  test.each([
    ['7 days', 'video-analytics-hub-7-days', 'last7'],
    ['28 days', 'video-analytics-hub-28-days', 'last28'],
    ['90 days, from the More menu', 'video-analytics-hub-90-days', 'last90'],
  ] as const)(
    "%s shows the video's engaged views over that period, and no period of its own",
    async (_, page, window) => {
      loadStudioPage(page)
      await showPage(answered)

      expect(asked.filter(({ type }) => type === 'read-videos')).toEqual([
        {
          type: 'read-videos',
          youtubeChannelId: 'UCsampleOwnChannel00001x',
          ids: ['ownvideo002'],
          window,
        },
      ])
      expect(textIn(figureHost())).toBe('engaged views 1,234')
      expect(linkedWindow()).toBe(window)
      expect(eventsIn(asked)).toEqual([shownOn('analytics', { fromCache: false })])
    },
  )

  test.each([
    ['Since published', 'video-analytics-hub-since-published'],
    ['First 24 hours, from the More menu', 'video-analytics-hub-first-24-hours'],
  ] as const)(
    '%s, which Stillstats has no window for, shows lifetime engaged views and says "Lifetime" under them',
    async (_, page) => {
      loadStudioPage(page)
      await showPage(answered)

      expect(windowsAsked()).toEqual(['lifetime'])
      expect(textIn(figureHost())).toBe('engaged views 1,234 Lifetime')
      expect(linkedWindow()).toBe('lifetime')
    },
  )

  test('the figure sits under the number in the Views card, and the line above the cards', async () => {
    loadStudioPage('video-analytics-hub-28-days')
    await showPage(answered)

    expect(hosts()).toHaveLength(2)
    expect(figureHost()?.previousElementSibling?.textContent).toBe('64')
    expect(textIn(lineHost())).toBe(
      'Data from Stillstats as of 7 Oct. View this video in Stillstats.',
    )
    expect(lineHost()?.nextElementSibling?.contains(studioCard('Views') ?? null)).toBe(true)
    expect(lineHost()?.nextElementSibling?.contains(studioCard('48 hour views') ?? null)).toBe(true)
  })

  // Studio's words for the More menu's periods, where a month's name can be a number.
  test.each([
    ['a year', '2026', 'lifetime'],
    ['July in Japanese', '7月', 'lifetime'],
    ['365 days', '365 days', 'last365'],
    ['90 days in French', '90 jours', 'last90'],
    ['July in Japanese, in full-width digits', '７月', 'lifetime'],
    ['90 days in Bengali', '৯০ দিন', 'last90'],
    ['365 days in Persian', '۳۶۵ روز', 'last365'],
  ])('%s picked from the More menu ("%s") reads %s', async (_, words, window) => {
    loadStudioPage('video-analytics-hub-90-days')
    const chip = document.querySelector('chip-bar-view-model [role="combobox"] .ytChipShapeText')
    if (!chip) throw new Error('the save has no More chip')
    chip.textContent = words
    await showPage(answered)

    expect(windowsAsked()).toEqual([window])
  })
})

test.each([
  ['7 days in Bengali', '৭ দিন', 'last7'],
  ['28 days in Marathi', '२८ दिवस', 'last28'],
  ['28 days in Arabic', '٢٨ يومًا', 'last28'],
])('a tab that says %s ("%s") reads %s', async (_, words, window) => {
  loadStudioPage('video-analytics-hub-28-days')
  const tab = document.querySelector('chip-bar-view-model [aria-selected="true"] .ytChipShapeText')
  if (!tab) throw new Error('the save has no selected tab')
  tab.textContent = words
  await showPage(answered)

  expect(windowsAsked()).toEqual([window])
})

describe('the creator picks another period on the new analytics page, whose URL stays the same', () => {
  test("Studio redrawing the section for the period shows that period's figure alone", async () => {
    loadStudioPage('video-analytics-hub-28-days')
    await showPage(answered)
    pick('video-analytics-hub-since-published')
    await vi.advanceTimersByTimeAsync(1_000)

    expect(windowsAsked()).toEqual(['last28', 'lifetime'])
    expect(hosts()).toHaveLength(2)
    expect(textIn(figureHost())).toBe('engaged views 1,234 Lifetime')
  })

  test('Studio only marking another tab as selected, with no element redrawn, reads that period', async () => {
    loadStudioPage('video-analytics-hub-28-days')
    await showPage(answered)
    const [week, month] = chips()
    month?.setAttribute('aria-selected', 'false')
    week?.setAttribute('aria-selected', 'true')
    await vi.advanceTimersByTimeAsync(1_000)

    expect(windowsAsked()).toEqual(['last28', 'last7'])
    expect(hosts()).toHaveLength(2)
    expect(linkedWindow()).toBe('last7')
  })

  test("Studio only rewriting the More button's words, for a second period picked from its menu, reads that period", async () => {
    loadStudioPage('video-analytics-hub-90-days')
    await showPage(answered)
    const words = document.querySelector('chip-bar-view-model [role="combobox"] .ytChipShapeText')
    if (!(words?.firstChild instanceof Text)) throw new Error('the save has no words on More')
    words.firstChild.data = 'First 24 hours'
    await vi.advanceTimersByTimeAsync(1_000)

    expect(windowsAsked()).toEqual(['last90', 'lifetime'])
    expect(textIn(figureHost())).toBe('engaged views 1,234 Lifetime')
  })

  test("an answer for the period the creator just left is never drawn under the new one's number", async () => {
    loadStudioPage('video-analytics-hub-28-days')
    const answers: ((read: VideosRead) => void)[] = []
    await showPage(() => new Promise((resolve) => answers.push(resolve)))
    const [week, month] = chips()
    month?.setAttribute('aria-selected', 'false')
    week?.setAttribute('aria-selected', 'true')
    answers[0]?.(answerWith([videoOf('ownvideo002', 9999)]))
    await vi.advanceTimersByTimeAsync(1_000)

    expect(windowsAsked()).toEqual(['last28', 'last7'])
    expect(hosts()).toEqual([])
    answers[1]?.(answered())
    await vi.advanceTimersByTimeAsync(1_000)
    expect(textIn(figureHost())).toBe('engaged views 1,234')
  })
})

test.each([
  [
    'marks no period as selected',
    () => {
      for (const chip of chips()) chip.setAttribute('aria-selected', 'false')
    },
  ],
  [
    "gives the section another video's id",
    () =>
      section()?.setAttribute(
        'data-target-id',
        'video_overview_time_period_dependent_section_ownvideo001',
      ),
  ],
])(
  'an answer that lands while Studio %s is not drawn, and does not count as shown',
  async (_, change) => {
    loadStudioPage('video-analytics-hub-28-days')
    const answers: ((read: VideosRead) => void)[] = []
    await showPage(() => new Promise((resolve) => answers.push(resolve)))
    change()
    answers[0]?.(answered())
    await vi.advanceTimersByTimeAsync(0)
    expect(hosts()).toEqual([])
    await vi.advanceTimersByTimeAsync(1_000)

    expect(hosts()).toEqual([])
    expect(eventsIn(asked).map(({ name }) => name)).not.toContain('extension_surface_shown')
  },
)

describe('the new analytics page when Studio has not drawn it as saved', () => {
  test.each([
    [
      'no period is selected',
      () => {
        for (const chip of chips()) chip.removeAttribute('aria-selected')
      },
    ],
    [
      "the section is still another video's",
      () =>
        section()?.setAttribute(
          'data-target-id',
          'video_overview_time_period_dependent_section_ownvideo001',
        ),
    ],
  ])('while %s, it shows nothing, asks no read and is reported missing', async (_, change) => {
    loadStudioPage('video-analytics-hub-28-days')
    change()
    await showPage(answered)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(hosts()).toEqual([])
    expect(windowsAsked()).toEqual([])
    expect(eventsIn(asked)).toEqual([{ name: 'extension_surface_missing', surface: 'analytics' }])
  })

  test('a signed-out creator reads the sign-in line above the cards, with nothing in the Views card', async () => {
    loadStudioPage('video-analytics-hub-28-days')
    await showPage(() => ({ state: 'signed-out' }))

    expect(figureHost()).toBeUndefined()
    expect(hosts()).toHaveLength(1)
    expect(textIn(lineHost())).toBe('Sign in at stillstats.com')
  })
})

test.each(['hub_reach', 'hub_overview/explore'])(
  "a move from the new page's Overview tab to %s takes the figure and the line down",
  async (tab) => {
    loadStudioPage('video-analytics-hub-28-days')
    await showPage(answered)
    expect(hosts()).toHaveLength(2)

    url = hubUrl.replace('hub_overview', tab)
    watcher.navigated(url)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(hosts()).toEqual([])
    expect(windowsAsked()).toEqual(['last28'])
  },
)
