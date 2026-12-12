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

/** The fake API with `release_summary_rhythm` on or off. */
function apiWith(flag: boolean) {
  const api = installFakeApi()
  api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: flag } }
  return api
}

/** Each screen the note is drawn on today, by its address. */
const screens = [
  ['the summary in a calendar window', '?window=last28'],
  ['the launch chart', '?window=first7'],
  ['"Publish day"', '?window=first1'],
  ["a video's detail screen", 'videos/video-1'],
] as const

/** How many times `text` shows in the document. */
function timesShown(text: string): number {
  return (document.body.textContent ?? '').split(text).length - 1
}

/** The controls bar on view; each screen here has one. */
function bar(): HTMLElement {
  const bars = document.querySelectorAll<HTMLElement>('.controls-bar')
  const [only] = bars
  if (bars.length !== 1 || !only) throw new Error(`${bars.length} controls bars show`)
  return only
}

/** The open toggletips, found by their role in the document's body, as their name and texts. */
function openToggletips(): { name: string | null; texts: (string | null)[] }[] {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].map((dialog) => ({
    name: dialog.getAttribute('aria-label'),
    texts: [...dialog.querySelectorAll('p')].map(({ textContent }) => textContent),
  }))
}

describe('the note on how current the numbers are, in the controls bar (stillstats#385)', () => {
  test.for(screens)(
    "on %s, the flag moves the note from today's place into the bar, where the day shows once and its toggletip holds the note",
    async ([, address]) => {
      apiWith(false)
      rendered = await renderApp(address)

      expect(timesShown(note)).toBe(1)
      expect(bar().textContent).not.toContain(note)
      expect(timesShown(line)).toBe(0)
      expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).toBeNull()

      rendered.unmount()
      apiWith(true)
      rendered = await renderApp(address)

      expect(timesShown(line)).toBe(1)
      expect(bar().textContent).toContain(line)
      expect(timesShown(note)).toBe(0)

      const button = bar().querySelector<HTMLButtonElement>(`button[aria-label="${buttonName}"]`)
      if (!button) throw new Error(`No "${buttonName}" button in the bar`)
      await act(async () => button.click())
      await settle()

      expect(openToggletips()).toEqual([{ name: buttonName, texts: [note] }])
      expect(timesShown(note)).toBe(1)
    },
  )

  test("with the flag on, a video Google has not processed says so, and the note is in the bar's toggletip alone", async () => {
    const api = apiWith(true)
    api.videos = [{ ...fakeVideo, awaitingProcessing: true }]
    rendered = await renderApp(`videos/${fakeVideo.id}`)

    expect(document.body.textContent).toContain('YouTube has not processed this video yet.')
    expect(bar().textContent).toContain(line)
    expect(timesShown(note)).toBe(0)
  })

  test('with the flag on, the bar shows nothing until an answer gives the processed day', async () => {
    const api = apiWith(true)
    // App renders under StrictMode, so each screen's answer is read twice and the second read is
    // the one shown.
    const reads = ['summary', 'summary', 'videos', 'videos'].map((path) =>
      api.hold(`GET /api/channels/c-1/${path}`),
    )
    rendered = await renderApp('?window=last28')

    expect(bar().textContent).not.toContain('Data through')
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).toBeNull()

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(bar().textContent).toContain(line)
  })

  test("with the flag on, the summary's answer gives the bar the processed day while the video list is still read", async () => {
    const api = apiWith(true)
    const reads = [
      api.hold('GET /api/channels/c-1/videos'),
      api.hold('GET /api/channels/c-1/videos'),
    ]
    rendered = await renderApp('?window=last28')

    expect(document.querySelector('.summary-grid')).not.toBeNull()
    expect(bar().textContent).toContain(line)
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).not.toBeNull()

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(timesShown(line)).toBe(1)
  })

  test("with the flag on, the summary's answer gives the bar the processed day when the video list fails", async () => {
    const api = apiWith(true)
    api.failNext('GET /api/channels/c-1/videos')
    api.failNext('GET /api/channels/c-1/videos')
    rendered = await renderApp('?window=last28')

    expect(document.querySelector('.summary-grid')).not.toBeNull()
    expect(bar().textContent).toContain(line)
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).not.toBeNull()
    expect(timesShown(note)).toBe(0)
  })

  test("with the flag on, a channel switch drops the other channel's processed day until the new channel's answer lands", async () => {
    const api = apiWith(true)
    api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      new URL(input, 'http://localhost').pathname.startsWith('/api/channels/c-2/')
        ? new Promise<Response>(() => {})
        : inner(input, init),
    )
    rendered = await renderApp('?window=last28')
    expect(bar().textContent).toContain(line)

    await act(async () => window.history.pushState(null, '', '/?channel=c-2&window=last28'))
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    await settle()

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
    apiWith(true)
    rendered = await renderApp(address)

    expect(document.querySelector('.controls-bar')).not.toBeNull()
    expect(barHoldsLine()).toBe(holds === 'holds the line')
  })

  test("a video's detail screen opened from the channel screen holds the line while its own answer is read, as it does once that lands", async () => {
    const api = apiWith(true)
    rendered = await renderApp('?window=last28')
    expect(barHoldsLine()).toBe(true)
    // App renders under StrictMode, so the screen's answer is read twice.
    const reads = [
      api.hold('GET /api/channels/c-1/videos/video-1'),
      api.hold('GET /api/channels/c-1/videos/video-1'),
    ]

    await act(async () => {
      window.history.pushState(null, '', '/videos/video-1?window=last28')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()

    expect(document.querySelector('.video-detail')).not.toBeNull()
    expect(stillLoading()).toBe(true)
    expect(barHoldsLine()).toBe(true)

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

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
    const api = apiWith(true)
    rendered = await renderApp('videos/video-1?window=last28')
    expect(barHoldsLine()).toBe(true)
    const reads = ['summary', 'summary', 'videos', 'videos'].map((path) =>
      api.hold(`GET /api/channels/c-1/${path}`),
    )

    await follow('Back to videos')

    expect(document.querySelector('.video-detail')).toBeNull()
    expect(stillLoading()).toBe(true)
    expect(barHoldsLine()).toBe(true)

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(barHoldsLine()).toBe(true)
  })

  test("a video's detail screen opened by its address, then its sponsor report, holds the line on Back to video while the video is read again", async () => {
    const api = apiWith(true)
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

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(barHoldsLine()).toBe(true)
  })

  test("a video's detail screen moved to another channel holds no line while that channel is read, so neither the screen nor App keeps the first channel's day for it", async () => {
    const api = apiWith(true)
    api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]
    rendered = await renderApp('videos/video-1?channel=c-1&window=last28')
    expect(barHoldsLine()).toBe(true)
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      new URL(input, 'http://localhost').pathname.startsWith('/api/channels/c-2/')
        ? new Promise<Response>(() => {})
        : inner(input, init),
    )

    await act(async () => {
      window.history.pushState(null, '', '/videos/video-1?channel=c-2&window=last28')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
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
      const api = apiWith(true)
      rendered = await renderApp(from)
      expect(barHoldsLine()).toBe(!holds)
      const reads = paths.flatMap((path) => [
        api.hold(`GET /api/channels/c-1/${path}`),
        api.hold(`GET /api/channels/c-1/${path}`),
      ])

      await act(async () => {
        window.history.pushState(null, '', `/${to}`)
        window.dispatchEvent(new PopStateEvent('popstate'))
      })
      await settle()

      expect(stillLoading()).toBe(true)
      expect(barHoldsLine()).toBe(holds)

      await act(async () => {
        for (const read of reads) read.release()
      })
      await settle()

      expect(barHoldsLine()).toBe(holds)
    })
  }
})
