// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against the fake API (`fake-api.ts`), with the fake
// player (`fake-youtube-player.ts`) in place of the one module that talks to YouTube, so none loads
// YouTube's player: they observe what the app asks of the player boundary. happy-dom answers
// matchMedia from the viewport a test sets, and evaluates no stylesheet and lays nothing out, so
// these tests read the order of the picks and the candidate list in the document, not where Chrome
// draws them, and none sees a tap land on the Remove or "Go to" button. The browser walk
// (`pnpm test:browser`) measures both at 375 and 320 pixels in Chrome, and Nick checks VoiceOver on
// iOS on staging before the flag's flip (stillstats#568).

import type { StoredRetentionCurve, VideoRow } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { chartLabelOf } from './chart-slider.ts'
import {
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { livePlayers, resetFakePlayers } from './fake-youtube-player.ts'
import { relativeName } from './retention.ts'
import { comparisonText } from './retention-comparison.ts'
import { playerMoveText } from './video-player.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

let rendered: RenderedApp | null = null

async function render(address: string): Promise<RenderedApp> {
  rendered = await renderApp(address)
  return rendered
}

/** happy-dom's own window API, which sets the viewport its media queries read. */
function setViewport(width: number): void {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width, height: 812 })
}

/** The fake API with `release_phone_retention` set, whatever the suite's flags say. */
function apiWithFlag(on: boolean): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_retention: on },
  }
  return api
}

async function click(element: Element | null | undefined): Promise<void> {
  if (!(element instanceof HTMLElement)) throw new Error('Nothing to click')
  await act(async () => element.click())
  await settle()
}

beforeEach(() => {
  resetFakePlayers()
  vi.mocked(track).mockClear()
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport(1024)
})

/** A stored curve of a video in the list, read on 2026-11-18 at noon UTC. */
function storedCurveOf(video: VideoRow): StoredRetentionCurve {
  return {
    video: {
      id: video.id,
      title: video.title,
      durationSeconds: video.durationSeconds,
      publishedAt: video.publishedAt,
    },
    readAt: '2026-11-18T12:00:00.000Z',
    points: [
      { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1 },
      { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4 },
    ],
  }
}

/** `count` videos in the list, each with a stored curve, titled "Video 1" onwards. */
function comparedApi(on: boolean, count = 3): FakeApi {
  const api = apiWithFlag(on)
  api.videos = Array.from({ length: count }, (_, index) => ({
    ...fakeVideo,
    id: `video-${index + 1}`,
    title: `Video ${index + 1}`,
  }))
  api.retentionCurves = api.videos.map(storedCurveOf)
  return api
}

/** Each Remove button's text, its accessible name in the document's order. */
function removeButtons(container: HTMLElement): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('.comparison-chart-section button')]
}

function removeNames(container: HTMLElement): string[] {
  return removeButtons(container).map((button) => button.textContent ?? '')
}

function removeButtonOf(container: HTMLElement, title: string): HTMLButtonElement {
  const button = removeButtons(container).find((each) => each.textContent === `Remove ${title}`)
  if (!button) throw new Error(`No Remove button for ${title}`)
  return button
}

/** The legend's entries, each its text, the Remove button's included. */
function legendIn(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.comparison-legend li')].map(
    (each) => each.textContent ?? '',
  )
}

/** The live regions that say how many are picked. */
function pickedCounts(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[role="status"]')]
    .map((each) => each.textContent ?? '')
    .filter((text) => text.includes('picked'))
}

function pickBoxOf(container: HTMLElement, title: string): HTMLElement {
  const box = [
    ...container.querySelectorAll<HTMLElement>('.comparison-videos [role="checkbox"]'),
  ].find(
    (each) =>
      (each as HTMLButtonElement).labels?.[0]?.querySelector('.comparison-video-title')
        ?.textContent === title,
  )
  if (!box) throw new Error(`No pick box for ${title}`)
  return box
}

function curvesReads(api: FakeApi): (string | null)[] {
  return api.requests
    .filter(({ path }) => path === `/api/channels/${fakeChannel.id}/retention-curves`)
    .map(({ query }) => query.get('ids'))
}

function comparedEvents() {
  return vi
    .mocked(track)
    .mock.calls.map(([event]) => event)
    .filter(({ name }) => name === 'retention_curves_compared')
}

describe('Retention below 40rem with release_phone_retention on (stillstats#576)', () => {
  test.for([375, 320])(
    'at %i wide the curve, then the picks with their read dates and Remove buttons, come before the candidates',
    async (width) => {
      setViewport(width)
      comparedApi(true)
      const { container } = await render('retention?window=lifetime&curves=video-2,video-1')

      expect(legendIn(container)).toEqual([
        expect.stringMatching(/^Video 2 Read Nov 18, 2026 ?Remove Video 2$/),
        expect.stringMatching(/^Video 1 Read Nov 18, 2026 ?Remove Video 1$/),
      ])
      expect(removeNames(container)).toEqual(['Remove Video 2', 'Remove Video 1'])
      expect(pickedCounts(container)).toEqual(['2 of 5 picked'])
      const chart = container.querySelector('.comparison-chart')
      const picks = container.querySelector('.comparison-legend')
      const candidates = container.querySelector('.comparison-videos')
      if (!chart || !picks || !candidates) throw new Error('No chart, picks or candidates')
      expect(chart.compareDocumentPosition(picks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(
        picks.compareDocumentPosition(candidates) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      // Format and Sort stay with the candidate list, after the picks.
      const controls = container.querySelector('.comparison-picker .comparison-controls')
      expect(controls?.querySelector('[role="radiogroup"]')).not.toBeNull()
      expect(controls?.querySelector('select')).not.toBeNull()
    },
  )

  test('a Remove button removes its pick from the address and the picks at once, reads the rest, says the new count, and moves focus to the next pick', async () => {
    setViewport(375)
    const api = comparedApi(true)
    const shown = await render('retention?window=lifetime&curves=video-3,video-2,video-1')
    const read = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)

    await click(removeButtonOf(shown.container, 'Video 2'))

    // Before the read lands, the pick is gone from the picks, and the count says so.
    expect(shown.address()).toBe('retention?window=lifetime&curves=video-3,video-1')
    expect(removeNames(shown.container)).toEqual(['Remove Video 3', 'Remove Video 1'])
    expect(pickedCounts(shown.container)).toEqual(['2 of 5 picked'])
    expect(document.activeElement?.textContent).toBe('Remove Video 1')
    await act(async () => read.release())
    await settle()

    expect(curvesReads(api).at(-1)).toBe('video-3,video-1')
    expect(pickBoxOf(shown.container, 'Video 2').getAttribute('aria-checked')).toBe('false')
    expect(pickedCounts(shown.container)).toEqual(['2 of 5 picked'])
  })

  test('while the read after a Remove is held, the chart draws only the picks left, and reads only them at a point', async () => {
    setViewport(375)
    const api = comparedApi(true)
    const shown = await render('retention?window=lifetime&curves=video-3,video-2,video-1')
    const read = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)
    const chartReading = async () => {
      const plot = shown.container.querySelector<HTMLElement>('.comparison-chart [role="slider"]')
      if (!plot) throw new Error('No comparison plot')
      await act(async () => plot.focus())
      await act(async () => {
        plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
      })
      return (
        shown.container.querySelector(
          '.comparison-chart p.visually-hidden[aria-live="polite"] > span',
        )?.textContent ?? ''
      )
    }

    await click(removeButtonOf(shown.container, 'Video 2'))

    expect(await chartReading()).toBe('Video 3 40%, Video 1 40%')
    await act(async () => read.release())
    await settle()
    expect(await chartReading()).toBe('Video 3 40%, Video 1 40%')
  })

  test('while the read after removing the only pick is held, the chart asks for a pick, with no plot left', async () => {
    setViewport(375)
    const api = comparedApi(true)
    const shown = await render('retention?window=lifetime&curves=video-1')
    api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)

    await click(removeButtonOf(shown.container, 'Video 1'))

    expect(shown.container.querySelector('.comparison-chart [role="slider"]')).toBeNull()
    expect(shown.container.querySelector('.comparison-chart-empty')?.textContent).toBe(
      comparisonText.empty,
    )
  })

  test('while the read of a first pick is held, the chart no longer asks for a pick', async () => {
    setViewport(375)
    const api = comparedApi(true)
    const shown = await render('retention?window=lifetime')
    api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)

    await click(pickBoxOf(shown.container, 'Video 1'))

    expect(pickedCounts(shown.container)).toEqual(['1 of 5 picked'])
    expect(shown.container.querySelector('.comparison-chart [role="slider"]')).toBeNull()
    expect(shown.container.querySelector('.comparison-chart-section')?.textContent).not.toContain(
      comparisonText.empty,
    )
  })

  test('removing the last pick in the list moves focus to the pick before it, and removing the only pick to the candidate list', async () => {
    setViewport(375)
    comparedApi(true)
    const shown = await render('retention?window=lifetime&curves=video-1,video-2')

    await click(removeButtonOf(shown.container, 'Video 2'))
    expect(document.activeElement?.textContent).toBe('Remove Video 1')
    await click(removeButtonOf(shown.container, 'Video 1'))

    expect(shown.address()).toBe('retention?window=lifetime')
    expect(removeNames(shown.container)).toEqual([])
    expect(pickedCounts(shown.container)).toEqual(['0 of 5 picked'])
    expect(document.activeElement?.textContent).toBe(comparisonText.pick)
  })

  test('a Remove sends what clearing the pick box sends, and nothing more', async () => {
    setViewport(375)
    comparedApi(true)
    const shown = await render('retention?window=lifetime&curves=video-1,video-2,video-3')

    await click(removeButtonOf(shown.container, 'Video 3'))
    const byRemove = vi.mocked(track).mock.calls.map(([event]) => event)
    vi.mocked(track).mockClear()
    await click(pickBoxOf(shown.container, 'Video 3'))
    await click(pickBoxOf(shown.container, 'Video 3'))

    expect(byRemove).toEqual([{ name: 'retention_curves_compared', count: 2 }])
    expect(comparedEvents()).toEqual([
      { name: 'retention_curves_compared', count: 3 },
      { name: 'retention_curves_compared', count: 2 },
    ])
  })

  test('the picks survive a format, sort and page change of the candidate list', async () => {
    setViewport(375)
    const api = comparedApi(true)
    api.pageCount = 2
    const shown = await render('retention?window=lifetime&curves=video-1,video-2')
    const shorts = [
      ...shown.container.querySelectorAll<HTMLElement>('.comparison-controls [role="radio"]'),
    ].find((each) => each.textContent === 'Shorts')
    await click(shorts)
    const sort = shown.container.querySelector<HTMLSelectElement>('.comparison-controls select')
    if (!sort) throw new Error('No Sort select')
    await act(async () => {
      sort.value = 'averageViewPercentage'
      sort.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
    await click(
      [...shown.container.querySelectorAll('.comparison-picker a')].find(
        (each) => each.textContent === 'Next page',
      ),
    )

    expect(shown.address()).toBe(
      'retention?window=lifetime&sort=averageViewPercentage&format=short&page=2&curves=video-1,video-2',
    )
    expect(removeNames(shown.container)).toEqual(['Remove Video 1', 'Remove Video 2'])
    expect(pickedCounts(shown.container)).toEqual(['2 of 5 picked'])
  })

  test.for([
    { width: 375, on: false },
    { width: 640, on: true },
    { width: 1024, on: true },
  ])(
    'the picks show at 375 wide with the flag on, and at $width wide with the flag on: $on the legend is as before, with no Remove and no count',
    async ({ width, on }) => {
      const address = 'retention?window=lifetime&curves=video-2,video-1'
      // The phone with the flag on shows the picks, so the case below differs from it by the gate.
      setViewport(375)
      comparedApi(true)
      const phone = await render(address)
      expect(removeNames(phone.container)).toEqual(['Remove Video 2', 'Remove Video 1'])
      phone.unmount()
      rendered = null

      setViewport(width)
      comparedApi(on)
      const { container } = await render(address)

      expect(legendIn(container)).toEqual([
        expect.stringMatching(/^Video 2 Read Nov 18, 2026$/),
        expect.stringMatching(/^Video 1 Read Nov 18, 2026$/),
      ])
      expect(removeNames(container)).toEqual([])
      expect(pickedCounts(container)).toEqual([])
    },
  )

  // happy-dom's media query list tells its listeners of a change on the window's resize event,
  // and misses the first change to not matching, so the walk starts narrow.
  test('a resize across 40rem swaps the picks and the legend, keeping the picks', async () => {
    const resize = async (width: number) => {
      await act(async () => {
        setViewport(width)
        window.dispatchEvent(new Event('resize'))
      })
    }
    setViewport(375)
    comparedApi(true)
    const shown = await render('retention?window=lifetime&curves=video-2,video-1')
    expect(removeNames(shown.container)).toEqual(['Remove Video 2', 'Remove Video 1'])

    await resize(1024)
    expect(removeNames(shown.container)).toEqual([])
    await resize(375)

    expect(removeNames(shown.container)).toEqual(['Remove Video 2', 'Remove Video 1'])
    expect(shown.address()).toBe('retention?window=lifetime&curves=video-2,video-1')
  })
})

/** fakeVideo's duration is 754 seconds: the second point's slice starts at 0:37. */
const moveCurve = [
  { elapsedVideoTimeRatio: 0.05, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
  { elapsedVideoTimeRatio: 0.11, audienceWatchRatio: 0.8, relativeRetentionPerformance: 0.6 },
  { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
]

/** A video's screen over `moveCurve`, its player ready when it has one. */
async function videoScreen(
  on: boolean,
  playability: { embeddable?: boolean; madeForKids?: boolean } = {},
) {
  const api = apiWithFlag(on)
  api.videos = [fakeVideo]
  api.retention = moveCurve
  api.playability = { [fakeVideo.id]: playability }
  const { container } = await render(`videos/${fakeVideo.id}`)
  const [player] = livePlayers()
  if (player) {
    await act(async () => {
      player.ready()
      player.changeState(5)
    })
  }
  vi.mocked(track).mockClear()
  return { container, player }
}

function watchingPlot(container: HTMLElement): HTMLElement {
  const plot =
    container.querySelector<HTMLElement>(
      `[role="slider"][aria-label="${chartLabelOf('Audience retention', playerMoveText.moveSentence)}"]`,
    ) ??
    container.querySelector<HTMLElement>(
      `[role="slider"][aria-label="${chartLabelOf('Audience retention')}"]`,
    )
  if (!plot) throw new Error('No audience retention plot')
  return plot
}

function relativePlot(container: HTMLElement): HTMLElement {
  const plot = container.querySelector<HTMLElement>(
    `[role="slider"][aria-label^="${relativeName}."]`,
  )
  if (!plot) throw new Error('No relative retention plot')
  return plot
}

async function keyOn(plot: HTMLElement, key: string): Promise<void> {
  await act(async () => plot.focus())
  await act(async () => {
    plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
  await settle()
}

/** The point's value beside the seek action, as shown, or null where the screen shows none. */
function pointRow(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('.retention-point-shown')
}

function goTo(container: HTMLElement): HTMLButtonElement | null {
  return pointRow(container)?.querySelector('button') ?? null
}

function seekedEvents() {
  return vi
    .mocked(track)
    .mock.calls.map(([event]) => event)
    .filter(({ name }) => name === 'video_player_seeked')
}

describe("one video's retention chart below 40rem with release_phone_retention on (stillstats#576)", () => {
  beforeEach(() => setViewport(375))

  test('a point shows its value beside "Go to" and the time, which moves the player there, as a pick on the plot does', async () => {
    const { container, player } = await videoScreen(true)
    expect(pointRow(container)?.textContent).toBe('')

    await keyOn(watchingPlot(container), 'ArrowRight')
    await keyOn(watchingPlot(container), 'ArrowRight')
    expect(pointRow(container)?.textContent).toBe(
      '1:23 Watching 80% Relative retention 0.60 (0.5 is the median)Go to 0:37',
    )
    // Enter or Space on a button: a click with no pointer type and no press count.
    await act(async () => {
      goTo(container)?.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 0 }))
    })

    expect(player?.seeks).toEqual([37])
    expect(seekedEvents()).toEqual([
      { name: 'video_player_seeked', plot: 'absolute', input: 'keyboard' },
    ])
  })

  test('a point picked on the relative plot shows the same value and action', async () => {
    const { container } = await videoScreen(true)

    await keyOn(relativePlot(container), 'End')

    expect(goTo(container)?.textContent).toBe('Go to 1:22')
  })

  test('a press of "Go to" by a finger sends touch, and by a mouse sends pointer', async () => {
    const { container } = await videoScreen(true)
    await keyOn(watchingPlot(container), 'End')
    const button = goTo(container)
    if (!button) throw new Error('No Go to button')
    await act(async () => {
      button.dispatchEvent(
        new PointerEvent('click', { bubbles: true, detail: 1, pointerType: 'touch' }),
      )
    })
    await act(async () => {
      button.dispatchEvent(
        new PointerEvent('click', { bubbles: true, detail: 1, pointerType: 'mouse' }),
      )
    })

    expect(seekedEvents().map((event) => 'input' in event && event.input)).toEqual([
      'touch',
      'pointer',
    ])
  })

  test('focus moving from the plot to "Go to" keeps the point, and focus leaving "Go to" hides it', async () => {
    const { container } = await videoScreen(true)
    const plot = watchingPlot(container)
    await keyOn(plot, 'End')
    const button = goTo(container)
    if (!button) throw new Error('No Go to button')

    await act(async () => {
      plot.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: button }))
      button.focus()
    })
    expect(goTo(container)).toBe(button)
    await act(async () => {
      button.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }),
      )
    })

    expect(pointRow(container)?.textContent).toBe('')
  })

  test('a video made for kids moves the player from "Go to" and sends no event', async () => {
    const { container, player } = await videoScreen(true, { madeForKids: true })
    await keyOn(watchingPlot(container), 'End')
    await click(goTo(container))

    expect([player?.seeks, vi.mocked(track).mock.calls]).toEqual([[82], []])
  })

  test('a video that cannot play shows the value with no "Go to" and asks nothing of the player', async () => {
    const { container, player } = await videoScreen(true, { embeddable: false })
    await keyOn(watchingPlot(container), 'End')

    expect(player).toBeUndefined()
    expect(pointRow(container)?.textContent).toBe(
      '12:34 Watching 40% Relative retention 0.50 (0.5 is the median)',
    )
    expect(goTo(container)).toBeNull()
  })

  test.for([
    { width: 375, on: false },
    { width: 640, on: true },
    { width: 1024, on: true },
  ])(
    'the point row shows at 375 wide with the flag on, and at $width wide with the flag on: $on none shows',
    async ({ width, on }) => {
      // The phone with the flag on shows the row, so the case below differs from it by the gate.
      const phone = await videoScreen(true)
      await keyOn(watchingPlot(phone.container), 'End')
      expect(goTo(phone.container)?.textContent).toBe('Go to 1:22')
      rendered?.unmount()
      rendered = null

      setViewport(width)
      const { container } = await videoScreen(on)
      await keyOn(watchingPlot(container), 'End')

      expect(pointRow(container)).toBeNull()
    },
  )

  // WebKit focuses no button on a press, so the press would move focus off the plot to nothing,
  // whose blur hides the point and takes "Go to" away before its click. The press keeps its
  // default from the browser and focuses "Go to" itself, as a press on a plot focuses the plot.
  test('a press on "Go to" focuses it itself and keeps the point, so its click lands', async () => {
    const { container, player } = await videoScreen(true)
    await keyOn(watchingPlot(container), 'End')
    const button = goTo(container)
    if (!button) throw new Error('No Go to button')
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })

    await act(async () => {
      button.dispatchEvent(press)
    })
    expect([press.defaultPrevented, document.activeElement]).toEqual([true, button])
    expect(goTo(container)).toBe(button)
    await act(async () => button.click())

    expect(player?.seeks).toEqual([82])
  })

  /** The point row's own live region's text, and the node that holds it. */
  function spokenInRow(container: HTMLElement): { text: string; node: Element | null } {
    const node =
      container.querySelector('.retention-point > p.visually-hidden[aria-live="polite"] > span') ??
      null
    return { text: node?.textContent ?? '', node }
  }

  test('"Go to" says where the player is, a move of the point empties it, and a return to the point says nothing until "Go to" again', async () => {
    const { container } = await videoScreen(true)
    const plot = watchingPlot(container)
    await keyOn(plot, 'End')
    await act(async () => goTo(container)?.click())
    expect(spokenInRow(container).text).toBe('Video player at 1:22.')

    await keyOn(plot, 'ArrowLeft')
    expect(spokenInRow(container).text).toBe('')
    await keyOn(plot, 'ArrowRight')

    expect(spokenInRow(container).text).toBe('')
  })

  test('a second "Go to" at the same point writes a new node, so it is said again', async () => {
    const { container } = await videoScreen(true)
    await keyOn(watchingPlot(container), 'End')
    await act(async () => goTo(container)?.click())
    const first = spokenInRow(container)
    await act(async () => goTo(container)?.click())
    const second = spokenInRow(container)

    expect([first.text, second.text]).toEqual(['Video player at 1:22.', 'Video player at 1:22.'])
    expect(second.node).not.toBe(first.node)
  })
})
