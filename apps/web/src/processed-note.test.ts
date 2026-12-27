// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// say Google has processed the channel's numbers up to 2026-10-04, read in the en-US locale Node
// runs the tests in. happy-dom lays nothing out and evaluates no media or container query, so no
// test here sees that the line fits the controls bar, that its text drops where it cannot, or where
// the toggletip sits; the browser walk checks those at 1440px and 375px in Chrome, and opens the
// toggletip with a real press. The toggletip is the summary cards' (summary-notes.test.ts tests its
// opening and closing), portalled to the document's body, so these tests find it there by its role
// and name.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { click, openToggletips, timesShown } from './toggletip-presses.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const note =
  'YouTube has processed data up to October 4, 2026. New numbers usually take two to three days to appear.'
const line = 'Data through October 4, 2026'
const buttonName = 'About the processed data'

/** The fake API with every flag off, whatever the suite's flags. */
function quietApi() {
  const api = installFakeApi()
  api.clientSettings = { ...api.clientSettings, flags: {} }
  return api
}

/** Each screen whose controls bar holds the note, by its address. */
const screens = [
  ['the summary in a calendar window', '?window=last28'],
  ['the launch chart', '?window=first7'],
  ['"Publish day"', '?window=first1'],
  ["a video's detail screen", 'videos/video-1'],
] as const

/** The controls bar on view; each screen here has one. */
function bar(): HTMLElement {
  const bars = document.querySelectorAll<HTMLElement>('.controls-bar')
  const [only] = bars
  if (bars.length !== 1 || !only) throw new Error(`${bars.length} controls bars show`)
  return only
}

/** Lets the held `reads` answer, and what they start land. */
async function release(reads: { release(): void }[]): Promise<void> {
  await act(async () => {
    for (const read of reads) read.release()
  })
  await settle()
}

/** Moves the app to `address` as Back and Forward do. */
async function moveTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', `/${address}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

/** Leaves every read of the second channel unanswered. */
function hangSecondChannel(): void {
  const inner = globalThis.fetch
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
    new URL(input, 'http://localhost').pathname.startsWith('/api/channels/c-2/')
      ? new Promise<Response>(() => {})
      : inner(input, init),
  )
}

describe('the note on how current the numbers are, in the controls bar (stillstats#385)', () => {
  test.for(screens)(
    'on %s, the note is in the bar, where the day shows once and its toggletip holds the note',
    async ([, address]) => {
      quietApi()
      rendered = await renderApp(address)

      expect(timesShown(line)).toBe(1)
      expect(bar().textContent).toContain(line)
      expect(timesShown(note)).toBe(0)

      const button = bar().querySelector<HTMLButtonElement>(`button[aria-label="${buttonName}"]`)
      if (!button) throw new Error(`No "${buttonName}" button in the bar`)
      await click(button)

      expect(openToggletips()).toEqual([{ name: buttonName, texts: [note] }])
      expect(timesShown(note)).toBe(1)
    },
  )

  test("a video Google has not processed says so, and the note is in the bar's toggletip alone", async () => {
    const api = quietApi()
    api.videos = [{ ...fakeVideo, awaitingProcessing: true }]
    rendered = await renderApp(`videos/${fakeVideo.id}`)

    expect(document.body.textContent).toContain('YouTube has not processed this video yet.')
    expect(bar().textContent).toContain(line)
    expect(timesShown(note)).toBe(0)
  })

  test('the bar shows nothing until an answer gives the processed day', async () => {
    const api = quietApi()
    // App renders under StrictMode, so each screen's answer is read twice and the second read is
    // the one shown.
    const reads = ['summary', 'summary', 'videos', 'videos'].map((path) =>
      api.hold(`GET /api/channels/c-1/${path}`),
    )
    rendered = await renderApp('?window=last28')

    expect(bar().textContent).not.toContain('Data through')
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).toBeNull()

    await release(reads)

    expect(bar().textContent).toContain(line)
  })

  test("the summary's answer gives the bar the processed day while the video list is still read", async () => {
    const api = quietApi()
    const reads = [
      api.hold('GET /api/channels/c-1/videos'),
      api.hold('GET /api/channels/c-1/videos'),
    ]
    rendered = await renderApp('?window=last28')

    expect(document.querySelector('.summary-grid')).not.toBeNull()
    expect(bar().textContent).toContain(line)
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).not.toBeNull()

    await release(reads)

    expect(timesShown(line)).toBe(1)
  })

  test("the summary's answer gives the bar the processed day when the video list fails", async () => {
    const api = quietApi()
    api.failNext('GET /api/channels/c-1/videos')
    api.failNext('GET /api/channels/c-1/videos')
    rendered = await renderApp('?window=last28')

    expect(document.querySelector('.summary-grid')).not.toBeNull()
    expect(bar().textContent).toContain(line)
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).not.toBeNull()
    expect(timesShown(note)).toBe(0)
  })

  test("a channel switch drops the other channel's processed day until the new channel's answer lands", async () => {
    const api = quietApi()
    api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]
    hangSecondChannel()
    rendered = await renderApp('?window=last28')
    expect(bar().textContent).toContain(line)

    await moveTo('?channel=c-2&window=last28')

    expect(rendered.address()).toContain('channel=c-2')
    expect(bar().textContent).not.toContain('Data through')
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).toBeNull()
  })
})

/** Whether the bar holds the line on how current the numbers are, its text and its button alike. */
function barHoldsLine(): boolean {
  const text = bar().textContent?.includes(line) ?? false
  const button = bar().querySelector(`button[aria-label="${buttonName}"]`) !== null
  if (text !== button) throw new Error(`The bar holds the line's ${text ? 'text' : 'button'} alone`)
  return text
}

/** Whether a screen says it is still reading its numbers, as it does while its read is held. */
function stillLoading(): boolean {
  return [...document.querySelectorAll('[role="status"]')].some(({ textContent }) =>
    textContent?.startsWith('Loading'),
  )
}

describe('the line on how current the numbers are shows only on a range that reaches the last processed day (stillstats#398)', () => {
  // The fake's last processed day is 2026-10-04, and `fakeVideo` was published on 2026-10-01, so
  // by that day it has 4 days processed: its "Publish day" ended on 2026-10-01, and its first 7
  // days run past 2026-10-04.
  const ranges = [
    [
      'the summary in a custom range ending before it',
      'holds no line',
      '?window=custom&from=2026-09-01&to=2026-09-30',
    ],
    ['the launch chart, whose newest videos run to it', 'holds the line', '?window=first7'],
    [
      "a video's detail screen in a window after publish it is still in",
      'holds the line',
      'videos/video-1?window=first7',
    ],
    [
      "a video's detail screen on a publish day long past",
      'holds no line',
      'videos/video-1?window=first1',
    ],
    [
      "a video's detail screen in a custom range ending before the last processed day",
      'holds no line',
      'videos/video-1?window=custom&from=2026-09-01&to=2026-10-03',
    ],
  ] as const

  test.for(ranges)('on %s, the bar %s', async ([, holds, address]) => {
    quietApi()
    rendered = await renderApp(address)

    expect(document.querySelector('.controls-bar')).not.toBeNull()
    expect(barHoldsLine()).toBe(holds === 'holds the line')
  })

  test("a video's detail screen opened from the channel screen holds the line while its own answer is read, as it does once that lands", async () => {
    const api = quietApi()
    rendered = await renderApp('?window=last28')
    expect(barHoldsLine()).toBe(true)
    // App renders under StrictMode, so the screen's answer is read twice.
    const reads = [
      api.hold('GET /api/channels/c-1/videos/video-1'),
      api.hold('GET /api/channels/c-1/videos/video-1'),
    ]

    await moveTo('videos/video-1?window=last28')

    expect(document.querySelector('.video-detail')).not.toBeNull()
    expect(stillLoading()).toBe(true)
    expect(barHoldsLine()).toBe(true)

    await release(reads)

    expect(barHoldsLine()).toBe(true)
  })

  async function follow(name: string) {
    const link = [...document.querySelectorAll('a')].find(({ textContent }) =>
      textContent?.includes(name),
    )
    if (!link) throw new Error(`No "${name}" link`)
    await act(async () => link.click())
    await settle()
  }

  test("a video's detail screen opened by its address gives the channel screen its processed day, so Back to videos holds the line while the list is read", async () => {
    const api = quietApi()
    rendered = await renderApp('videos/video-1?window=last28')
    expect(barHoldsLine()).toBe(true)
    const reads = ['summary', 'summary', 'videos', 'videos'].map((path) =>
      api.hold(`GET /api/channels/c-1/${path}`),
    )

    await follow('Back to videos')

    expect(document.querySelector('.video-detail')).toBeNull()
    expect(stillLoading()).toBe(true)
    expect(barHoldsLine()).toBe(true)

    await release(reads)

    expect(barHoldsLine()).toBe(true)
  })

  test("a video's detail screen opened by its address, then its sponsor report, holds the line on Back to video while the video is read again", async () => {
    const api = quietApi()
    rendered = await renderApp('videos/video-1?window=last28')
    expect(barHoldsLine()).toBe(true)
    await follow('Sponsor report')
    const reads = [
      api.hold('GET /api/channels/c-1/videos/video-1'),
      api.hold('GET /api/channels/c-1/videos/video-1'),
    ]

    await follow('Back to video')

    expect(document.querySelector('.video-detail')).not.toBeNull()
    expect(stillLoading()).toBe(true)
    expect(barHoldsLine()).toBe(true)

    await release(reads)

    expect(barHoldsLine()).toBe(true)
  })

  test("a video's detail screen moved to another channel holds no line while that channel is read, so neither the screen nor App keeps the first channel's day for it", async () => {
    const api = quietApi()
    api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]
    rendered = await renderApp('videos/video-1?channel=c-1&window=last28')
    expect(barHoldsLine()).toBe(true)
    hangSecondChannel()

    await moveTo('videos/video-1?channel=c-2&window=last28')
    expect(barHoldsLine()).toBe(false)

    await follow('Back to videos')

    expect(rendered.address()).toContain('channel=c-2')
    expect(barHoldsLine()).toBe(false)
  })

  // App renders under StrictMode, so each screen's answer is read twice and the second read is the
  // one shown.
  for (const [screen, from, to, holds, paths] of [
    [
      'the channel screen',
      '?window=last28',
      '?window=custom&from=2026-09-01&to=2026-09-30',
      false,
      ['summary', 'videos'],
    ],
    [
      'the channel screen',
      '?window=custom&from=2026-09-01&to=2026-09-30',
      '?window=last28',
      true,
      ['summary', 'videos'],
    ],
    [
      "a video's detail screen",
      'videos/video-1?window=last28',
      'videos/video-1?window=first1',
      false,
      ['videos/video-1'],
    ],
    [
      "a video's detail screen",
      'videos/video-1?window=first1',
      'videos/video-1?window=first7',
      true,
      ['videos/video-1'],
    ],
  ] as const) {
    test(`on ${screen}, a change from ${from} to ${to} ${holds ? 'shows the line' : 'shows no line'} while the next answer is read, decided from the address and the kept processed day, and once it lands`, async () => {
      const api = quietApi()
      rendered = await renderApp(from)
      expect(barHoldsLine()).toBe(!holds)
      const reads = paths.flatMap((path) => [
        api.hold(`GET /api/channels/c-1/${path}`),
        api.hold(`GET /api/channels/c-1/${path}`),
      ])

      await moveTo(to)

      expect(stillLoading()).toBe(true)
      expect(barHoldsLine()).toBe(holds)

      await release(reads)

      expect(barHoldsLine()).toBe(holds)
    })
  }
})
