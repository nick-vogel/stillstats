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
import { fakeVideo, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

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
    'with the flag on, on %s, the bar says the day once, its toggletip holds the note, and nothing else draws it',
    async ([, address]) => {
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

  test.for(screens)(
    "with the flag off, on %s, the note shows in today's place and the bar holds no line",
    async ([, address]) => {
      apiWith(false)
      rendered = await renderApp(address)

      expect(timesShown(note)).toBe(1)
      expect(bar().textContent).not.toContain(note)
      expect(timesShown(line)).toBe(0)
      expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).toBeNull()
    },
  )

  test('with the flag on, the bar shows nothing until an answer gives the processed day', async () => {
    const api = apiWith(true)
    // App renders under StrictMode, so the list is read twice and the second read is the one shown.
    const reads = [
      api.hold('GET /api/channels/c-1/videos'),
      api.hold('GET /api/channels/c-1/videos'),
    ]
    rendered = await renderApp('?window=last28')

    expect(bar().textContent).not.toContain('Data through')
    expect(bar().querySelector(`button[aria-label="${buttonName}"]`)).toBeNull()

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(bar().textContent).toContain(line)
  })
})
