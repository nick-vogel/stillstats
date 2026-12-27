// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import type { Layout, Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  accessibleNameOf,
  alertOf,
  applyLayout,
  buttonLabelled,
  buttonNamed,
  chartLabels,
  checkedTheme,
  choose,
  click,
  clickLeftToTheBrowser,
  comboboxesNamed,
  defaultNumbersTo,
  earningDetailApi,
  editBarIn,
  inDocumentOrder,
  layoutButtonNamed,
  layoutChoicesIn,
  layoutDialog,
  layoutDialogOrNull,
  linkLabelled,
  linkNamed,
  menuButtonIn,
  menuClosed,
  menuStateIn,
  openLayoutDialogFrom,
  openMenuPanel,
  pageTheme,
  pointer,
  press,
  pressToActivate,
  radioNamed,
  radiosIn,
  render,
  savePreferences,
  savesOf,
  setAppHooks,
  settingsThemeGroup,
  setViewport,
  sidebarLayoutItemIn,
  startEditMode,
  summaryUploadLinkIn,
  summaryWidthsIn,
  switchNamed,
  toastText,
} from './app-test-kit.ts'
import { chartLabelOf, sliderTextOf } from './chart-slider.ts'
import {
  dateRangeTriggerIn,
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  pickerWindowsIn,
  settle,
} from './fake-api.ts'
import { applyLayoutQuestionOf, layoutDialogCloseText, layoutItemText } from './layout-dialog.ts'
import { everythingSaved, revenueOnlySaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'
import { relativeName } from './retention.ts'
import { revenueText } from './revenue.ts'
import { themeCopyKey } from './theme.ts'
import { playerMoveText } from './video-player.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

describe("a video's detail screen", () => {
  test('"Edit in YouTube Studio" beside "Watch on YouTube" opens the video\'s edit page in Studio in a new tab, and a click sends studio_link_opened from the detail screen, with no video id, and leaves the click to the browser (stillstats#100)', async () => {
    installFakeApi()
    const { container } = await render('videos/video-1')
    const head = container.querySelector<HTMLElement>('.video-detail-links')
    if (!head) throw new Error("No links in the video's head")
    const link = linkLabelled(head, 'Edit in YouTube Studio. Opens in a new tab.')
    vi.mocked(track).mockClear()

    expect({
      text: link.textContent,
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
      name: accessibleNameOf(link, true),
    }).toEqual({
      text: 'Edit in YouTube Studio',
      href: 'https://studio.youtube.com/video/video-1/edit',
      target: '_blank',
      name: 'Edit in YouTube Studio. Opens in a new tab.',
    })
    expect(inDocumentOrder([linkNamed(head, 'Watch on YouTube'), link])).toBe(true)

    const leftToTheBrowser = await clickLeftToTheBrowser(link)

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'edit', place: 'detail', view: 'everything' }],
    ])
    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toContain('video-1')
    expect(leftToTheBrowser).toBe(true)
  })

  test('counts an arrival by Back or Forward after a step as an open, and the step alone as a step', async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    const { container, address } = await render('videos/video-1')

    await click(linkLabelled(container, 'Older video: Another video'))
    expect(address()).toBe('videos/video-2')
    await act(async () => window.history.back())
    await settle()
    expect(address()).toBe('videos/video-1')
    await act(async () => window.history.forward())
    await settle()
    expect(address()).toBe('videos/video-2')

    expect(vi.mocked(track).mock.calls.map(([{ name }]) => name)).toEqual([
      'video_detail_opened',
      'video_stepped',
      'video_detail_opened',
      'video_detail_opened',
    ])
  })

  test("writes each chart's zero in the browser language's digits, as its top", async () => {
    defaultNumbersTo('ar-EG')
    installFakeApi()
    const { container } = await render('videos/video-1')

    const labels = chartLabels(container, '.metric-chart')
    expect(labels.length).toBeGreaterThan(0)
    const tops = labels.filter((_, index) => index % 2 === 0)
    const bottoms = labels.filter((_, index) => index % 2 === 1)
    for (const top of tops) expect(top).not.toMatch(/[0-9]/)
    expect(bottoms).toEqual(bottoms.map(() => '٠'))
  })

  test("writes the retention chart's 100% and 50% in the browser language's digits", async () => {
    defaultNumbersTo('ar-EG')
    const api = installFakeApi()
    api.retention = [
      { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
      { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
    ]
    const { container } = await render('videos/video-1')

    const retention = [...container.querySelectorAll('section.video-detail-section')].find(
      (section) => section.querySelector('h2')?.textContent === 'Audience retention',
    )
    if (!retention) throw new Error('No audience retention section')
    const labels = [...retention.querySelectorAll('.chart > .chart-label')].map(
      (each) => each.textContent,
    )
    // ١٠٠٪ and ٥٠٪, each followed by the Arabic letter mark ar-EG writes after its percent sign.
    expect(labels).toEqual(['\u0661\u0660\u0660\u066a\u061c', '\u0665\u0660\u066a\u061c'])
  })

  test("gives keyboard focus to the next video's title after a step", async () => {
    const api = installFakeApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    const { container } = await render('videos/video-1')
    const step = linkLabelled(container, 'Older video: Another video')

    // happy-dom moves no focus on a click, so focus goes on the link first, as a keyboard user's
    // Enter has it there; without the move to the title, focus would stay on the link.
    await act(async () => step.focus())
    await click(step)

    const focused = document.activeElement
    expect(focused?.tagName).toBe('H1')
    expect(focused?.textContent).toBe('Another video')
  })

  // happy-dom moves no focus with a relatedTarget, so these tests dispatch the focusout a browser
  // would, with its relatedTarget set; React's onBlur listens for focusout.
  // The saved chart choice of engaged views and watch hours stacks those two.
  async function stackedPlots() {
    installFakeApi({ chartChoice: ['engagedViews', 'watchTime'] })
    const { container } = await render('videos/video-1')
    const [first, second] = container.querySelectorAll<HTMLElement>('.metric-chart')
    const firstPlot = first?.querySelector<HTMLElement>('.chart-plot')
    const secondPlot = second?.querySelector<HTMLElement>('.chart-plot')
    if (!first || !firstPlot || !secondPlot) throw new Error('No two metric chart plots')
    const press = async (key: string) => {
      await act(async () => {
        firstPlot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
    }
    const leaveFor = async (relatedTarget: Element) => {
      await act(async () => {
        firstPlot.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }))
      })
    }
    const shown = () =>
      [firstPlot, secondPlot].map((plot) => [
        plot.getAttribute('aria-valuenow'),
        plot.getAttribute('aria-valuetext'),
      ])
    // The app's own live region: the library's tooltip carries one too, off the accessibility tree.
    const liveRegion = () => first.querySelector('p.visually-hidden[aria-live="polite"] > span')
    await act(async () => firstPlot.focus())
    return { firstPlot, secondPlot, press, leaveFor, shown, liveRegion }
  }

  test('keeps the card on every stacked chart when focus moves from one stacked plot to another', async () => {
    const { secondPlot, press, leaveFor, shown } = await stackedPlots()
    await press('ArrowRight')
    const before = shown()
    expect(before[0]?.[1]).not.toBe(sliderTextOf(null))

    await leaveFor(secondPlot)
    expect(shown()).toEqual(before)
  })

  test('keeps the card when focus moves inside a stacked plot, as a click on its chart moves it', async () => {
    const { firstPlot, press, leaveFor, shown } = await stackedPlots()
    await press('ArrowRight')
    const before = shown()
    // The svg the library draws, which a click focuses: an svg element, not an HTML one.
    const inside = firstPlot.querySelector('svg')
    if (!inside) throw new Error('No chart svg inside the stacked plot')

    await leaveFor(inside)
    expect(shown()).toEqual(before)
  })

  test('hides the card on every stacked chart when focus leaves the stack', async () => {
    const { press, leaveFor, shown } = await stackedPlots()
    await press('ArrowRight')

    await leaveFor(document.body)
    expect(shown().map(([, valueText]) => valueText)).toEqual([
      sliderTextOf(null),
      sliderTextOf(null),
    ])
  })

  test('on a stacked plot, Home on the first point announces nothing new, End reads the last point, and Escape hides the card and empties the live region', async () => {
    const { press, shown, liveRegion } = await stackedPlots()
    await press('ArrowRight')
    const announced = liveRegion()
    expect(announced?.textContent).toBe('Engaged views 600, Views 700')

    await press('Home')
    expect(shown()[0]?.[0]).toBe('1')
    // A new announcement is a new node; Home on the first point keeps the one there.
    expect(liveRegion()).toBe(announced)
    expect(liveRegion()?.textContent).toBe('Engaged views 600, Views 700')

    await press('End')
    expect(shown()[0]?.[0]).toBe('2')
    expect(liveRegion()?.textContent).toBe('Engaged views 600, Views 800')

    await press('Escape')
    expect(shown()[0]?.[1]).toBe(sliderTextOf(null))
    expect(liveRegion()?.textContent).toBe('')
  })

  // creator-analytics#374: a pointer empties the live region, so a key step onto the point it
  // holds reads that point, rather than nothing again. The move goes to the library's svg in its
  // own coordinates (viewBox 0 0 640 320), which happy-dom's identity `getScreenCTM` resolves.
  test.for([
    ['Home', 0, '1', 'Engaged views 600, Views 700'],
    ['End', 640, '2', 'Engaged views 600, Views 800'],
  ] as const)(
    'announces the values when %s lands on the day the pointer already holds',
    async ([key, clientX, day, values]) => {
      const { firstPlot, press, liveRegion } = await stackedPlots()
      const svg = firstPlot.querySelector('.cursor-plot-chart svg')
      if (!svg) throw new Error('No library svg in the plot')
      await act(async () => {
        svg.dispatchEvent(
          new PointerEvent('pointermove', {
            bubbles: true,
            pointerType: 'mouse',
            clientX,
            clientY: 0,
          }),
        )
      })
      expect(firstPlot.getAttribute('aria-valuenow')).toBe(day)
      expect(liveRegion()?.textContent).toBe('')

      await press(key)
      expect(firstPlot.getAttribute('aria-valuenow')).toBe(day)
      expect(liveRegion()?.textContent).toBe(values)
    },
  )

  // A new window's read clears the screen behind its placeholder, so the charts mount again on the
  // new days: this pins what a creator sees, the card gone, whichever rule hides it.
  test('hides the card on every stacked chart and empties the live region when a date range brings another day count', async () => {
    const api = installFakeApi({ chartChoice: ['engagedViews', 'watchTime'] })
    const { container } = await render('videos/video-1')
    const plots = () => [...container.querySelectorAll<HTMLElement>('.metric-chart .chart-plot')]
    const [firstPlot] = plots()
    if (!firstPlot) throw new Error('No metric chart plot')
    await act(async () => firstPlot.focus())
    await act(async () => {
      firstPlot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
    expect(plots().map((plot) => plot.getAttribute('aria-valuetext'))).toEqual([
      'Oct 3, 2026',
      'Oct 3, 2026',
    ])
    const liveRegion = () =>
      container.querySelector('.metric-chart p.visually-hidden[aria-live="polite"] > span')
    expect(liveRegion()?.textContent).toBe('Engaged views 600, Views 700')

    api.days = [
      { day: '2026-10-02', engagedViews: 100, views: 200, estimatedMinutesWatched: 60 },
      ...api.days,
    ]
    await choose(container, 'Date range', 'last90')

    expect(plots().map((plot) => plot.getAttribute('aria-valuetext'))).toEqual([
      sliderTextOf(null),
      sliderTextOf(null),
    ])
    expect(liveRegion()?.textContent ?? '').toBe('')
  })

  // The retention section has no class of its own, so each of its two plots is found by its slider
  // role and its approved accessible name, with the app's own live region beside it. fakeVideo has
  // a duration, so its screen holds the video player and the name ends with the sentence on it.
  async function retentionPlots() {
    const api = installFakeApi()
    api.retention = [
      { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1, relativeRetentionPerformance: 0.3 },
      { elapsedVideoTimeRatio: 0.02, audienceWatchRatio: 0.9, relativeRetentionPerformance: 0.5 },
      { elapsedVideoTimeRatio: 0.5, audienceWatchRatio: 0.6, relativeRetentionPerformance: 0.7 },
      { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.6 },
    ]
    const { container } = await render('videos/video-1')
    const plotNamed = (heading: string) => {
      const plot = container.querySelector<HTMLElement>(
        `[role="slider"][aria-label="${chartLabelOf(heading, playerMoveText.moveSentence)}"]`,
      )
      if (!plot) throw new Error(`No plot named for ${heading}`)
      return plot
    }
    const watching = plotNamed('Audience retention')
    const relative = plotNamed(relativeName)
    const press = async (plot: HTMLElement, key: string) => {
      await act(async () => {
        plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
    }
    const leaveFor = async (plot: HTMLElement, relatedTarget: Element) => {
      await act(async () => {
        plot.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }))
      })
    }
    const shown = () =>
      [watching, relative].map((plot) => [
        plot.getAttribute('aria-valuenow'),
        plot.getAttribute('aria-valuetext'),
      ])
    // The app's own live region beside each plot: the library's tooltip carries one too, off the
    // accessibility tree.
    const spoken = () =>
      [watching, relative].map(
        (plot) =>
          plot.parentElement?.querySelector('p.visually-hidden[aria-live="polite"] > span')
            ?.textContent,
      )
    return { watching, relative, press, leaveFor, shown, spoken }
  }

  test('an arrow key on either retention plot moves both to the same point, and only that plot reads it', async () => {
    const { watching, relative, press, shown, spoken } = await retentionPlots()

    await act(async () => watching.focus())
    await press(watching, 'ArrowRight')
    await press(watching, 'ArrowRight')
    expect(shown().map(([valueNow]) => valueNow)).toEqual(['2', '2'])
    expect(shown().every(([, valueText]) => valueText !== sliderTextOf(null))).toBe(true)
    const [watchingSpoke, relativeSpoke] = spoken()
    expect(watchingSpoke).not.toBe('')
    expect(relativeSpoke).toBe('')

    await act(async () => relative.focus())
    await press(relative, 'ArrowRight')
    expect(shown().map(([valueNow]) => valueNow)).toEqual(['3', '3'])
    expect(spoken()[0]).toBe('')
    expect(spoken()[1]).not.toBe('')
    expect(spoken()[1]).not.toBe(watchingSpoke)
  })

  test('keeps the card on both retention charts when focus moves from one retention plot to the other', async () => {
    const { watching, relative, press, leaveFor, shown } = await retentionPlots()
    await act(async () => watching.focus())
    await press(watching, 'ArrowRight')
    const before = shown()
    expect(before[0]?.[1]).not.toBe(sliderTextOf(null))

    await leaveFor(watching, relative)
    expect(shown()).toEqual(before)
  })

  test('hides the card on both retention charts when focus leaves the pair', async () => {
    const { watching, press, leaveFor, shown } = await retentionPlots()
    await act(async () => watching.focus())
    await press(watching, 'ArrowRight')

    await leaveFor(watching, document.body)
    expect(shown().map(([, valueText]) => valueText)).toEqual([
      sliderTextOf(null),
      sliderTextOf(null),
    ])
  })

  test('on a retention plot, Escape hides the card on both and empties the live region', async () => {
    const { relative, press, shown, spoken } = await retentionPlots()
    await act(async () => relative.focus())
    await press(relative, 'End')
    expect(shown().map(([valueNow]) => valueNow)).toEqual(['4', '4'])
    expect(spoken()[1]).not.toBe('')

    await press(relative, 'Escape')
    expect(shown().map(([, valueText]) => valueText)).toEqual([
      sliderTextOf(null),
      sliderTextOf(null),
    ])
    expect(spoken()).toEqual(['', ''])
  })
})

describe("a video's detail screen in Revenue only (stillstats#104)", () => {
  const retentionCurve = [
    { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
    { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
  ]
  /**
   * A video with a retention curve and a traffic source that earned $5.48 over its 1,200 engaged
   * views, on a channel with revenue consent, in Revenue only.
   */
  function revenueOnlyDetailApi(saved: Preferences = {}): FakeApi {
    const api = earningDetailApi({ ...revenueOnlySaved, ...saved })
    api.retention = retentionCurve
    api.trafficSources = [{ type: 'YT_SEARCH', engagedViews: 1000, views: 1200 }]
    return api
  }
  const headLinksIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-detail-links a')].map(({ textContent }) => textContent)
  /** Each card as its label, its number or message, and its smaller line. */
  const cardsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.cards > div')].map((card) => ({
      label: card.querySelector('dt')?.textContent,
      text: card.querySelector('.card-number, .card-message')?.textContent,
      detail: card.querySelector('.card-detail')?.textContent,
    }))
  const chartHeadingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
  const tableHeadingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.numbers-table thead th')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    )
  const sectionHeadingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-detail-sections h2')].map(
      ({ textContent }) => textContent,
    )
  const hiddenSections = [
    'Since publish',
    'Audience retention',
    'Traffic sources (engaged views)',
    'Subscribers and non-subscribers (engaged views)',
  ]

  test('shows the head with "Watch on YouTube" and "Edit in YouTube Studio" and no "Sponsor report", the stepper, the revenue card alone with no RPM line, the currency note, and the revenue chart and its numbers table alone, and its edit link sends the view Revenue only', async () => {
    const api = revenueOnlyDetailApi()
    api.videos = [fakeVideo, { ...fakeVideo, id: 'video-2', title: 'Another video' }]
    const { container } = await render('videos/video-1')

    expect(container.querySelector('h1')?.textContent).toBe(fakeVideo.title)
    expect(headLinksIn(container)).toEqual(['Watch on YouTube', 'Edit in YouTube Studio'])
    expect(container.querySelectorAll('nav.video-stepper')).toHaveLength(2)
    expect(cardsIn(container)).toEqual([
      { label: 'Estimated revenue', text: '$5.48', detail: undefined },
    ])
    expect(
      [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent),
    ).toContain(revenueText.currencyNote)
    expect(container.querySelector('.figures-smaller')).toBeNull()
    expect(chartHeadingsIn(container)).toEqual(['Estimated revenue'])
    expect(tableHeadingsIn(container)).toEqual(['Date', 'Estimated revenue'])
    expect(sectionHeadingsIn(container).filter((h) => hiddenSections.includes(h ?? ''))).toEqual([])
    expect(container.querySelector('.video-player')).toBeNull()
    expect(container.querySelector('.video-detail')?.textContent).not.toContain('Get more views')
    vi.mocked(track).mockClear()
    const leftToTheBrowser = await clickLeftToTheBrowser(
      linkLabelled(container, 'Edit in YouTube Studio. Opens in a new tab.'),
    )

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'edit', place: 'detail', view: 'revenue' }],
    ])
    expect(leftToTheBrowser).toBe(true)
  })

  test('without revenue consent, the card says so with "Give revenue consent", and no chart shows', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.detailRevenue = { refusal: 'consent_missing' }
    const { container } = await render('videos/video-1')

    expect(cardsIn(container)).toEqual([
      { label: 'Estimated revenue', text: 'Revenue needs your consent.', detail: undefined },
    ])
    expect(buttonNamed(container, 'Give revenue consent')).not.toBeNull()
    expect(container.querySelector('.metric-charts')).toBeNull()
  })

  // The saved chart choice of the four charts shows them again.
  test('Everything applied from the layout dialog brings back every card, chart and section, "Sponsor report" included', async () => {
    revenueOnlyDetailApi({ chartChoice: ['engagedViews', 'watchTime', 'revenue', 'rpm'] })
    const { container } = await render('videos/video-1')
    expect(headLinksIn(container)).not.toContain('Sponsor report')

    await applyLayout(container, 'Everything')

    expect(headLinksIn(container)).toEqual([
      'Watch on YouTube',
      'Edit in YouTube Studio',
      'Sponsor report',
    ])
    expect(cardsIn(container).map(({ label }) => label)).toEqual([
      'Engaged views',
      'Watch hours',
      'Estimated revenue',
    ])
    expect(cardsIn(container)[2]?.detail).toBe('RPM: $4.57')
    expect(container.querySelector('.figures-smaller')).not.toBeNull()
    expect(chartHeadingsIn(container)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
    ])
    expect(sectionHeadingsIn(container)).toEqual(expect.arrayContaining(hiddenSections))
    expect(container.querySelector('.video-player')).not.toBeNull()
  })
})

describe('the RPM chart and its chooser (creator-analytics#356)', () => {
  const headingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
  function rpmLineIn(container: HTMLElement): HTMLButtonElement {
    const line = container.querySelector<HTMLButtonElement>('button.card-choose-detail')
    if (!line) throw new Error('No RPM line button')
    return line
  }

  describe('at a 375px viewport', () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test("the revenue card's RPM line is a button that offers the RPM chart", async () => {
      earningDetailApi()
      const { container } = await render('videos/video-1')

      const line = rpmLineIn(container)
      expect(line.textContent).toBe('RPM: $4.57')
      expect(line.getAttribute('aria-pressed')).toBe('false')
      expect(headingsIn(container)).toEqual(['Engaged views and views'])
    })

    test('?card=rpm shows the RPM chart alone', async () => {
      earningDetailApi()
      const { container } = await render('videos/video-1?card=rpm')

      expect(headingsIn(container)).toEqual(['RPM'])
      expect(rpmLineIn(container).getAttribute('aria-pressed')).toBe('true')
    })

    test('?card=rpm on a page without revenue shows engaged views alone', async () => {
      installFakeApi()
      const { container } = await render('videos/video-1?card=rpm')

      expect(headingsIn(container)).toEqual(['Engaged views and views'])
      expect(container.querySelector('button.card-choose-detail')).toBeNull()
    })
  })
})

describe('the Theme control on Settings (creator-analytics#691)', () => {
  const themeGroup = settingsThemeGroup

  test('is a radio group named Theme, with Light, Dark and System, System checked with nothing saved', async () => {
    installFakeApi()
    const { container } = await render('settings')

    expect(radiosIn(themeGroup(container)).map((radio) => accessibleNameOf(radio, true))).toEqual([
      'Light',
      'Dark',
      'System',
    ])
    expect(checkedTheme(container)).toEqual(['System'])
    expect(pageTheme()).toEqual({ attribute: null, copy: null })
  })

  test('checks the saved theme, and the page draws it', async () => {
    installFakeApi({ theme: 'light' })
    const { container } = await render('settings')

    expect(checkedTheme(container)).toEqual(['Light'])
    expect(pageTheme()).toEqual({ attribute: 'light', copy: 'light' })
  })

  test('a press applies the theme at once, before its save lands, then saves it, with no toast and no event', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    const save = api.hold(savePreferences)
    await click(radioNamed(themeGroup(container), 'Dark'))

    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })
    expect(checkedTheme(container)).toEqual(['Dark'])

    await act(async () => save.release())
    await settle()

    expect(savesOf(api)).toEqual([{ theme: 'dark' }])
    expect(api.preferences).toEqual({ ...everythingSaved, theme: 'dark' })
    expect(toastText()).toBeNull()
    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })

  test('System removes the attribute and the copy', async () => {
    const api = installFakeApi({ theme: 'dark' })
    const { container } = await render('settings')
    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })

    await click(radioNamed(themeGroup(container), 'System'))

    expect(pageTheme()).toEqual({ attribute: null, copy: null })
    expect(api.preferences).toEqual({ ...everythingSaved, theme: 'system' })
  })

  test('a failed save puts the attribute, the copy and the checked theme back, and says so', async () => {
    const api = installFakeApi({ theme: 'light' })
    const { container } = await render('settings')

    api.failNext(savePreferences)
    await click(radioNamed(themeGroup(container), 'Dark'))

    expect(pageTheme()).toEqual({ attribute: 'light', copy: 'light' })
    expect(checkedTheme(container)).toEqual(['Light'])
    expect(toastText()).toBe(failedSaveNotice)
  })

  test('a failed save of another preference leaves the theme as it is', async () => {
    const api = installFakeApi({ theme: 'dark' })
    const { container } = await render('settings')

    api.failNext(savePreferences)
    await choose(container, 'Currency', 'EUR')

    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })
    expect(checkedTheme(container)).toEqual(['Dark'])
  })

  test("the read landing sets the server's theme over the copy, and rewrites the copy", async () => {
    localStorage.setItem(themeCopyKey, 'dark')
    const api = installFakeApi({ theme: 'light' })
    const read = api.hold('GET /api/me/preferences')
    const { container } = await render('settings')
    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })

    await act(async () => read.release())
    await settle()

    expect(pageTheme()).toEqual({ attribute: 'light', copy: 'light' })
    expect(checkedTheme(container)).toEqual(['Light'])
  })

  test('the read landing with no theme saved removes the attribute and the copy', async () => {
    localStorage.setItem(themeCopyKey, 'dark')
    const api = installFakeApi()
    const read = api.hold('GET /api/me/preferences')
    const { container } = await render('settings')

    await act(async () => read.release())
    await settle()

    expect(pageTheme()).toEqual({ attribute: null, copy: null })
    expect(checkedTheme(container)).toEqual(['System'])
  })

  test('a change before the read lands wins over the read', async () => {
    localStorage.setItem(themeCopyKey, 'light')
    const api = installFakeApi({ theme: 'light' })
    const read = api.hold('GET /api/me/preferences', { answerAt: 'request' })
    const { container } = await render('settings')

    await click(radioNamed(themeGroup(container), 'Dark'))
    await act(async () => read.release())
    await settle()

    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })
    expect(api.preferences).toEqual({ ...everythingSaved, theme: 'dark' })
  })

  test('a failed read leaves the theme the copy gave, and the control shows it', async () => {
    localStorage.setItem(themeCopyKey, 'dark')
    const api = installFakeApi({ theme: 'light' })
    api.failNext('GET /api/me/preferences')
    const { container } = await render('settings')

    expect(alertOf(container)).toBe('Error: The API answered 500')
    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })
    expect(checkedTheme(container)).toEqual(['Dark'])
  })

  test('"Reset preferences" removes the attribute and the copy, and checks System', async () => {
    const api = installFakeApi({ theme: 'dark' })
    const { container } = await render('settings')
    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })

    await click(buttonNamed(container, 'Reset preferences'))

    expect(api.preferences).toEqual(everythingSaved)
    expect(pageTheme()).toEqual({ attribute: null, copy: null })
    expect(checkedTheme(container)).toEqual(['System'])
  })

  test('"Reset preferences" after a failed read removes the attribute and the copy', async () => {
    localStorage.setItem(themeCopyKey, 'dark')
    const api = installFakeApi({ theme: 'dark' })
    api.failNext('GET /api/me/preferences')
    const { container } = await render('settings')
    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })

    await click(buttonNamed(container, 'Reset preferences'))

    expect(api.preferences).toEqual(everythingSaved)
    expect(pageTheme()).toEqual({ attribute: null, copy: null })
    expect(checkedTheme(container)).toEqual(['System'])
  })
})

describe('the layout dialog (stillstats#128)', () => {
  const revenueOnlyHint = 'Revenue only shows your estimated revenue and hides the other numbers.'
  const layoutEvents = () =>
    vi.mocked(track).mock.calls.filter(([event]) => event.name === 'layout_applied')
  const everythingSave = { ...everythingSaved, view: 'everything' }
  const revenueOnlySave = { ...revenueOnlySaved, view: 'revenue' }

  test('the sidebar\'s "Layout" item opens a dialog named "Layout", which lists Everything then Revenue only, Everything marked with nothing saved, Revenue only described by its line, and focus on the current layout', async () => {
    installFakeApi()
    const { container } = await render()
    expect(layoutDialogOrNull()).toBeNull()

    await click(sidebarLayoutItemIn(container))

    const dialog = layoutDialog()
    expect(layoutChoicesIn(dialog)).toEqual([
      { name: 'Everything', current: true, marked: true, description: '' },
      { name: 'Revenue only', current: false, marked: false, description: revenueOnlyHint },
    ])
    expect(document.activeElement).toBe(layoutButtonNamed(dialog, 'Everything'))
    expect(buttonNamed(dialog, layoutDialogCloseText)).toBeTruthy()
  })

  test('with Revenue only saved, the dialog marks Revenue only, and loading the app sends no layout_applied', async () => {
    installFakeApi(revenueOnlySaved)
    const { container } = await render()

    const dialog = await openLayoutDialogFrom(container)

    expect(
      layoutChoicesIn(dialog).map(({ name, current, marked }) => [name, current, marked]),
    ).toEqual([
      ['Everything', false, false],
      ['Revenue only', true, true],
    ])
    expect(layoutEvents()).toEqual([])
  })

  // The page carries no bootstrap here, as when the server's read of it failed (`web-entry.ts`), so
  // the app reads the preferences itself. The dialog opens during that read (stillstats#129).
  test('before the preferences read lands, the dialog does not mark Everything for a Revenue only creator (stillstats#169)', async () => {
    const api = installFakeApi(revenueOnlySaved)
    const read = api.hold('GET /api/me/preferences')
    const { container } = await render()
    const markedNow = () =>
      layoutChoicesIn(layoutDialog())
        .filter(({ current, marked }) => current || marked)
        .map(({ name }) => name)

    await openLayoutDialogFrom(container)
    const before = markedNow()
    await act(async () => read.release())
    await settle()

    expect(markedNow()).toEqual(['Revenue only'])
    expect(before).not.toContain('Everything')
  })

  test('a click on Revenue only asks first, then saves its layout with the view in one save, closes the dialog with focus back on the item, and sends layout_applied with revenue_only', async () => {
    const api = installFakeApi()
    const { container } = await render()
    const asked: string[] = []
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return true
    })
    vi.mocked(track).mockClear()

    await applyLayout(container, 'Revenue only')

    expect(asked).toEqual([applyLayoutQuestionOf('Revenue only')])
    expect(savesOf(api)).toEqual([revenueOnlySave])
    expect(layoutDialogOrNull()).toBeNull()
    expect(document.activeElement).toBe(sidebarLayoutItemIn(container))
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'layout_applied', layout: 'revenue_only' }],
    ])
    expect(
      [...container.querySelectorAll('.summary-grid .card dt')].map((each) => each.textContent),
    ).toEqual(['Estimated revenue'])
  })

  test('a cancelled confirmation saves nothing, sends nothing, and leaves the dialog open with Everything marked', async () => {
    const api = installFakeApi()
    const { container } = await render()
    vi.stubGlobal('confirm', () => false)
    vi.mocked(track).mockClear()

    await applyLayout(container, 'Revenue only')

    expect(savesOf(api)).toEqual([])
    expect(vi.mocked(track)).not.toHaveBeenCalled()
    expect(layoutChoicesIn(layoutDialog()).map(({ current }) => current)).toEqual([true, false])
  })

  test('a click on the current layout asks nothing, saves nothing and sends nothing', async () => {
    const api = installFakeApi()
    const { container } = await render()
    const confirm = vi.fn(() => true)
    vi.stubGlobal('confirm', confirm)
    vi.mocked(track).mockClear()

    await applyLayout(container, 'Everything')

    expect(confirm).not.toHaveBeenCalled()
    expect(savesOf(api)).toEqual([])
    expect(vi.mocked(track)).not.toHaveBeenCalled()
    expect(layoutDialogOrNull()).not.toBeNull()
  })

  test('a click on the current layout once it was edited asks first, then applies its own cards again (stillstats#196)', async () => {
    const api = installFakeApi(everythingSaved)
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    await click(buttonNamed(editBarIn(container), 'Done'))
    const asked: string[] = []
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return true
    })

    await applyLayout(container, 'Everything')

    expect(asked).toEqual([applyLayoutQuestionOf('Everything')])
    expect(api.preferences.layout).toEqual(everythingSaved.layout)
    expect(summaryWidthsIn(container).map(([type]) => type)).toContain('watchTime')
    expect(layoutDialogOrNull()).toBeNull()
  })

  test('the saved columns, chart card, chart mode and revenue sources stay through Revenue only and back, and each apply sends layout_applied with its key', async () => {
    const others = {
      viewsColumn: true,
      revenueColumn: false,
      chartCard: 'rpm',
      chartMode: 'aggregate',
      revenueSources: true,
    } as const
    const api = installFakeApi(others)
    const { container } = await render()
    vi.mocked(track).mockClear()

    await applyLayout(container, 'Revenue only')

    expect(savesOf(api)).toEqual([revenueOnlySave])
    expect(api.preferences).toEqual({ ...others, ...revenueOnlySave })

    await applyLayout(container, 'Everything')

    expect(savesOf(api)).toEqual([revenueOnlySave, everythingSave])
    expect(api.preferences).toEqual({ ...others, ...everythingSave })
    expect(layoutEvents()).toEqual([
      [{ name: 'layout_applied', layout: 'revenue_only' }],
      [{ name: 'layout_applied', layout: 'everything' }],
    ])
  })

  test('a failed save shows the failed save notice, and the dialog, opened again, marks Everything', async () => {
    const api = installFakeApi()
    const { container } = await render()

    api.failNext(savePreferences)
    await applyLayout(container, 'Revenue only')

    expect(toastText()).toBe(failedSaveNotice)
    const dialog = await openLayoutDialogFrom(container)
    expect(layoutChoicesIn(dialog).map(({ current }) => current)).toEqual([true, false])
  })

  test('Escape closes the dialog, changes nothing, and gives focus back to the "Layout" item', async () => {
    const api = installFakeApi()
    const { container } = await render()
    await openLayoutDialogFrom(container)
    vi.mocked(track).mockClear()

    await press('Escape')

    expect(layoutDialogOrNull()).toBeNull()
    expect(savesOf(api)).toEqual([])
    expect(vi.mocked(track)).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(sidebarLayoutItemIn(container))
  })

  test('the close button closes the dialog and changes nothing', async () => {
    const api = installFakeApi()
    const { container } = await render()
    const dialog = await openLayoutDialogFrom(container)

    await click(buttonNamed(dialog, layoutDialogCloseText))

    expect(layoutDialogOrNull()).toBeNull()
    expect(savesOf(api)).toEqual([])
  })

  test('"Reset preferences" marks Everything again and sends preferences_reset alone', async () => {
    const api = installFakeApi(revenueOnlySaved)
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, 'Reset preferences'))

    expect(api.preferences).toEqual(everythingSaved)
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'preferences_reset' }]])
    const dialog = await openLayoutDialogFrom(container)
    expect(layoutChoicesIn(dialog).map(({ current }) => current)).toEqual([true, false])
  })

  test('Settings holds no "View" select and no Revenue only switch', async () => {
    installFakeApi(revenueOnlySaved)
    const { container } = await render('settings')

    expect(comboboxesNamed(container, 'View')).toEqual([])
    expect(container.querySelector('.settings')?.textContent).not.toContain('Revenue only')
  })

  describe('below 48rem', () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test('the header\'s Menu holds "Layout", and a click on it closes the panel and opens the same dialog; Escape gives focus to the Menu button', async () => {
      installFakeApi()
      const { container } = await render()
      const panel = await openMenuPanel(container)

      await click(buttonNamed(panel, layoutItemText))

      expect(menuStateIn(container)).toEqual(menuClosed)
      expect(layoutChoicesIn(layoutDialog()).map(({ name, current }) => [name, current])).toEqual([
        ['Everything', true],
        ['Revenue only', false],
      ])

      await press('Escape')

      expect(layoutDialogOrNull()).toBeNull()
      expect(document.activeElement).toBe(menuButtonIn(container))
    })

    test('an apply from the Menu saves the layout and sends layout_applied', async () => {
      const api = installFakeApi()
      const { container } = await render()
      vi.mocked(track).mockClear()

      await applyLayout(container, 'Revenue only')

      expect(savesOf(api)).toEqual([revenueOnlySave])
      expect(layoutEvents()).toEqual([[{ name: 'layout_applied', layout: 'revenue_only' }]])
      expect(layoutDialogOrNull()).toBeNull()
    })
  })
})

describe('the channel summary and its charts in Revenue only (stillstats#102)', () => {
  /**
   * A channel with revenue consent that earned $5.48 over its 1,200 engaged views, on both days,
   * with one upload on the first, and the preferences `saved` over the view Revenue only.
   */
  function revenueOnlyApi(saved: Preferences = {}): FakeApi {
    const api = earningDetailApi({ ...revenueOnlySaved, ...saved })
    api.summaryRevenue = {
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 2.74,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0.5,
      everyFormatRevenue: 5.48,
    }
    api.summaryDays = api.days
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]
    return api
  }

  /** Each summary card as its label, its number or message, and its smaller line. */
  const cardsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.summary-grid .card')].map((card) => ({
      label: card.querySelector('dt')?.textContent,
      text: card.querySelector('.card-number, .card-message')?.textContent,
      detail: card.querySelector('.card-detail')?.textContent,
    }))
  const headingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
  const notesIn = (container: HTMLElement) =>
    [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent)
  const windowsIn = (container: HTMLElement) => pickerWindowsIn(container)
  const pressedModeIn = (container: HTMLElement) =>
    container.querySelector('.metric-charts-modes [aria-pressed="true"]')?.textContent

  test('the channel screen shows the estimated revenue card alone, with no RPM line, then "Get more views" as its own card, and the revenue chart alone', async () => {
    revenueOnlyApi()
    const { container } = await render()
    const card = container.querySelector('.summary-grid .card')
    const link = summaryUploadLinkIn(container)
    if (!card) throw new Error('No revenue card')

    expect(cardsIn(container)).toEqual([
      { label: 'Estimated revenue', text: '$5.48', detail: undefined },
    ])
    expect(card.contains(link)).toBe(false)
    expect(inDocumentOrder([card, link])).toBe(true)
    expect(headingsIn(container)).toEqual(['Estimated revenue'])
    expect(pressedModeIn(container)).toBe('Daily')
  })

  test('without revenue consent, the card says so with "Give revenue consent" alone, "Get more views" follows it as its own card, and no chart shows', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = api.days
    const { container } = await render()
    const card = container.querySelector('.summary-grid .card')
    if (!card) throw new Error('No revenue card')

    expect(cardsIn(container)).toEqual([
      { label: 'Estimated revenue', text: 'Revenue needs your consent.', detail: undefined },
    ])
    expect([...card.querySelectorAll('button, a')].map(({ textContent }) => textContent)).toEqual([
      'Give revenue consent',
    ])
    expect(inDocumentOrder([card, summaryUploadLinkIn(container)])).toBe(true)
    expect(container.querySelector('.metric-charts')).toBeNull()
  })

  test.for([
    ['outside the YouTube Partner Program', { refusal: 'not_monetized' }, revenueText.notMonetized],
    [
      'with no revenue reported',
      {
        estimatedRevenue: 0,
        estimatedAdRevenue: 0,
        estimatedRedPartnerRevenue: 0,
        currency: 'USD',
        noFormatRevenue: 0,
        everyFormatRevenue: 0,
      },
      revenueText.noRevenue,
    ],
  ] as const)(
    'a channel %s shows its message on the revenue card, and no chart, numbers table or note under the charts',
    async ([, revenue, message]) => {
      const api = installFakeApi(revenueOnlySaved)
      api.summaryRevenue = revenue
      api.summaryDays = api.days
      const { container } = await render()

      expect(cardsIn(container).map(({ text }) => text)).toEqual([message])
      expect(container.querySelector('.metric-charts')).toBeNull()
      expect(container.querySelector('.numbers-table')).toBeNull()
      // The summary's notes only: the video list says the same of revenue in a note of its own.
      expect(
        [...container.querySelectorAll('.summary-grid p.note, .summary-grid ~ p.note')].map(
          ({ textContent }) => textContent,
        ),
      ).toEqual([])
    },
  )

  test('a click on "Get more views" under the revenue card sends studio_link_opened from the summary card in the view Revenue only (stillstats#123)', async () => {
    revenueOnlyApi()
    const { container } = await render()
    vi.mocked(track).mockClear()

    await clickLeftToTheBrowser(summaryUploadLinkIn(container))

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'upload', place: 'summary_card', view: 'revenue' }],
    ])
  })

  test("a Pro channel shows no impressions or CTR card and no note on its history, and an ended channel's note on its purge date stays", async () => {
    const api = revenueOnlyApi()
    api.summaryDays = api.days.map((day) => ({ ...day, impressions: 100, ctr: 0.05 }))
    api.summaryHistory = {
      impressions: 200,
      ctr: 0.05,
      firstDay: '2026-10-03',
      newestDay: '2026-10-04',
      purgeDate: '2026-12-17',
    }
    const historyNote = 'In this range, impressions and click-through rate run to October 4, 2026.'
    const { container } = await render()

    expect(cardsIn(container).map(({ label }) => label)).toEqual(['Estimated revenue'])
    expect(notesIn(container)).not.toContain(historyNote)
    expect(
      notesIn(container).some((note) => note?.startsWith('This channel is no longer on Pro.')),
    ).toBe(true)
    expect(headingsIn(container)).toEqual(['Estimated revenue'])
  })

  test('the numbers table shows the date and the revenue, and its revenue sources while they show', async () => {
    revenueOnlyApi({ revenueSources: true })
    const { container } = await render()
    const headings = [...container.querySelectorAll('.numbers-table thead th')].map(
      ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
    )

    // The last heading, on other sources, reads "Other" and holds its note in a toggletip
    // (stillstats#383), which heading-notes.test.ts holds.
    expect(headings.slice(0, -1)).toEqual([
      'Date',
      'Estimated revenue',
      'Revenue sources',
      'Ads',
      'YouTube Premium',
    ])
    expect(headings).toHaveLength(6)
    expect(buttonNamed(container, 'Hide revenue sources')).toBeTruthy()
  })

  test('the date range offers the calendar month windows and no window after publish (stillstats#496)', async () => {
    revenueOnlyApi()
    const { container } = await render()

    expect(await pickerWindowsIn(container)).toEqual([
      'last7',
      'last28',
      'last90',
      'last12months',
      'last24months',
      'lifetime',
      'custom',
    ])
  })

  test.for([
    ['first7', 'First 7 days after publish'],
    ['first1', 'Publish day'],
  ] as const)(
    'an address with %s still opens, naming it in the date range, with no launch chart, no "Publish day" list and no summary in its place',
    async ([window, label]) => {
      revenueOnlyApi()
      const { container } = await render(`?window=${window}`)

      expect(dateRangeTriggerIn(container)?.textContent?.trim()).toBe(label)
      expect(container.querySelector('.video-list')).not.toBeNull()
      expect(container.querySelector('.launch-chart, .publish-day-top')).toBeNull()
      expect(
        container.querySelector('.summary-grid, .cards, .metric-charts, .placeholders'),
      ).toBeNull()
    },
  )

  // The saved chart choice of the four charts shows them in the layout's card order, and the
  // engaged views chart keeps its views line and heading (stillstats#481). The RPM chart's heading
  // in running total mode says it reads by day (stillstats#382).
  test('Everything applied from the layout dialog brings back every metric card, every chart of the saved chart choice in the saved mode and the windows after publish, with no reload', async () => {
    revenueOnlyApi({
      chartMode: 'aggregate',
      chartChoice: ['engagedViews', 'watchTime', 'revenue', 'rpm'],
    })
    const { container } = await render()
    expect(cardsIn(container)).toHaveLength(1)

    await applyLayout(container, 'Everything')

    expect(cardsIn(container).map(({ label, detail }) => ({ label, detail }))).toEqual([
      { label: 'Engaged views', detail: '1,500 views' },
      { label: 'Watch hours', detail: undefined },
      { label: 'Estimated revenue', detail: 'RPM: $4.57' },
      { label: 'Views', detail: undefined },
      { label: 'Subscribers gained', detail: undefined },
      { label: 'Average view duration', detail: undefined },
      { label: 'Average viewed', detail: undefined },
      { label: 'Impressions', detail: undefined },
      { label: 'Impressions click-through rate', detail: undefined },
      { label: 'Subscribers', detail: undefined },
    ])
    expect(headingsIn(container)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'RPM by day',
    ])
    expect(pressedModeIn(container)).toBe('Running total')
    expect(container.querySelector('.upload-markers')).not.toBeNull()
    expect(await windowsIn(container)).toContain('first7')
  })

  test('at a narrow width, Everything applied from the layout dialog in the Menu shows the saved chart card again, which its card chooses', async () => {
    setViewport({ width: 375, height: 812 })
    try {
      revenueOnlyApi({ chartCard: 'rpm' })
      const { container } = await render()
      expect(headingsIn(container)).toEqual(['Estimated revenue'])

      await applyLayout(container, 'Everything')

      expect(headingsIn(container)).toEqual(['RPM'])
      expect(
        container.querySelector('button.card-choose-detail')?.getAttribute('aria-pressed'),
      ).toBe('true')
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })
})

describe('the revenue notes follow the revenue card, not the revenue answer (stillstats#122)', () => {
  const withRevenueCard: Layout['cards'] = [
    { type: 'engagedViews', width: 6 },
    { type: 'revenue', width: 6 },
    { type: 'numbersTable', width: 12 },
  ]
  const withoutRevenueCard: Layout['cards'] = [
    { type: 'engagedViews', width: 6 },
    { type: 'watchTime', width: 6 },
    { type: 'numbersTable', width: 12 },
  ]
  const noFormatNote = "YouTube ties $0.50 of this channel's revenue to no video or format."

  function consentedApi(cards: Layout['cards']): FakeApi {
    const api = earningDetailApi({ layout: { version: 1, cards, audience: true, retention: true } })
    api.summaryRevenue = {
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 2.74,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0.5,
      everyFormatRevenue: 5.48,
    }
    api.summaryDays = api.days
    return api
  }
  const notesIn = (container: HTMLElement) =>
    [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent)
  /** The names of the info buttons that hold the revenue notes in their toggletips (stillstats#255, #383). */
  const revenueInfoButtonsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('button.card-info')]
      .map((button) => button.getAttribute('aria-label'))
      .filter((name) => name === 'About this revenue' || name === 'About other sources')

  test.for([
    ['with', withRevenueCard, true],
    ['without', withoutRevenueCard, false],
  ] as const)(
    'the summary %s the revenue card holds the notes on the currency, on revenue tied to no format and on other revenue sources only with it',
    async ([, cards, shown]) => {
      consentedApi(cards)
      const { container } = await render()

      expect(container.querySelector('.summary-grid table')).not.toBeNull()
      // The revenue card's, and a revenue heading's of the numbers table.
      expect(container.querySelector('[data-card-type="revenue"] button.card-info') !== null).toBe(
        shown,
      )
      expect(
        container.querySelector('[data-card-type="numbersTable"] button.card-info') !== null,
      ).toBe(shown)
      expect(revenueInfoButtonsIn(container).length > 0).toBe(shown)
      expect(notesIn(container)).not.toContain(noFormatNote)
    },
  )

  test.for([
    ['with', withRevenueCard, true],
    ['without', withoutRevenueCard, false],
  ] as const)(
    "a video's detail screen %s the revenue card shows the note on the currency, and a revenue heading holds the note on other revenue sources, only with it",
    async ([, cards, shown]) => {
      consentedApi(cards)
      const { container } = await render('videos/video-1')
      const notes = notesIn(container)

      expect(container.querySelector('.numbers-table')).not.toBeNull()
      expect(notes.includes(revenueText.currencyNote)).toBe(shown)
      expect(revenueInfoButtonsIn(container).length > 0).toBe(shown)
      expect(notes).not.toContain(revenueText.otherSourcesNote)
    },
  )
})

describe('the RPM switch on Settings (creator-analytics#357)', () => {
  const label = 'Count only ads and YouTube Premium in RPM'
  const hint = 'RPM then leaves out memberships and Supers.'
  const savesOf = (api: FakeApi) =>
    api.requests
      .filter(({ method, path }) => `${method} ${path}` === savePreferences)
      .map(({ body }) => body)
  /** The revenue card's RPM line. */
  const rpmLineOf = (container: HTMLElement) =>
    [...container.querySelectorAll('.card')]
      .map(({ textContent }) => textContent ?? '')
      .find((text) => text.startsWith('Estimated revenue'))
      ?.match(/RPM: \$[\d.,]+/)?.[0]
  /** The text of the element that describes the input, through its `aria-describedby`. */
  const descriptionOf = (input: HTMLElement) =>
    (input.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')

  test('is a switch named by its approved label, described by its approved hint, off by default', async () => {
    installFakeApi()
    const { container } = await render('settings')

    const input = switchNamed(container, label)
    expect(input.getAttribute('role')).toBe('switch')
    expect(input.checked).toBe(false)
    expect(descriptionOf(input)).toBe(hint)
  })

  test('a change saves the preference and sends rpm_sources_toggled with the new state, on and then off', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await click(switchNamed(container, label))

    expect(switchNamed(container, label).checked).toBe(true)
    expect(savesOf(api).at(-1)).toEqual({ rpmAdsAndPremiumOnly: true })
    expect(api.preferences.rpmAdsAndPremiumOnly).toBe(true)

    await click(switchNamed(container, label))

    expect(switchNamed(container, label).checked).toBe(false)
    expect(savesOf(api).at(-1)).toEqual({ rpmAdsAndPremiumOnly: false })
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'rpm_sources_toggled', state: 'on' }],
      [{ name: 'rpm_sources_toggled', state: 'off' }],
    ])
  })

  test('"Reset preferences" turns a saved switch off', async () => {
    const api = installFakeApi({ rpmAdsAndPremiumOnly: true })
    const { container } = await render('settings')
    expect(switchNamed(container, label).checked).toBe(true)

    await click(buttonNamed(container, 'Reset preferences'))

    expect(switchNamed(container, label).checked).toBe(false)
    expect(api.preferences).toEqual(everythingSaved)
  })

  describe("on a video's page, ads are half the revenue", () => {
    /** The video's page with the switch saved `on`, and the RPM chart as the saved chart choice. */
    function rpmPageApi(on: boolean): FakeApi {
      return earningDetailApi({ rpmAdsAndPremiumOnly: on, chartChoice: ['rpm'] })
    }
    /** The numbers table's RPM cells, by row, then its total row's. */
    function numbersTableRpmOf(container: HTMLElement) {
      const table = container.querySelector('.numbers-table table')
      if (!table) throw new Error('No numbers table')
      const headings = [...table.querySelectorAll('thead tr:first-child th')].map(
        ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
      )
      const column = headings.indexOf('RPM')
      if (column === -1) throw new Error('No RPM heading in the numbers table')
      const cellsAt = (rows: Iterable<Element>) =>
        [...rows].map((row) => row.children[column]?.textContent)
      return {
        rows: cellsAt(table.querySelectorAll('tbody tr')),
        total: cellsAt(table.querySelectorAll('tfoot tr')),
      }
    }
    const rpmChartIn = (container: HTMLElement) =>
      [...container.querySelectorAll('.metric-chart')].find(
        (each) => each.querySelector('h2')?.textContent === 'RPM',
      )
    /** The RPM chart's card at its last day, as the chart's live region reads it out. */
    async function rpmChartCardOf(container: HTMLElement) {
      const chart = rpmChartIn(container)
      const plot = chart?.querySelector<HTMLElement>('.chart-plot')
      if (!plot) throw new Error('No RPM chart plot')
      await act(async () => plot.focus())
      await act(async () => {
        plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
      })
      // The app's own live region: the library's tooltip carries one too, off the accessibility tree.
      return chart?.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent
    }
    /**
     * The RPM chart's scale labels, its top then its bottom, and the height its line draws each day
     * at, as a share of the plot from its bottom, to two places.
     */
    function rpmScaleAndLineOf(container: HTMLElement) {
      const chart = rpmChartIn(container)
      const plotHeight = Number(chart?.querySelector('svg')?.getAttribute('viewBox')?.split(' ')[3])
      const path = chart?.querySelector('.ts-chart__line path')?.getAttribute('d') ?? ''
      return {
        labels: [...(chart?.querySelectorAll('.chart > .chart-label') ?? [])].map(
          ({ textContent }) => textContent,
        ),
        heights: [...path.matchAll(/[ML][\d.-]+,([\d.-]+)/g)].map(
          ([, y]) => Math.round((1 - Number(y) / plotHeight) * 100) / 100,
        ),
      }
    }

    // $2.74 of ads over 1,200 engaged views, against $5.48 in all. By day, $1.50 and $1.24 of ads
    // over 600 each, against $3.00 and $2.48.
    test('with the switch on, the revenue card, the numbers table and the RPM chart count only ads and YouTube Premium', async () => {
      rpmPageApi(true)
      const { container } = await render('videos/video-1')

      expect(rpmLineOf(container)).toBe('RPM: $2.28')
      expect(numbersTableRpmOf(container)).toEqual({ rows: ['$2.07', '$2.50'], total: ['$2.28'] })
      expect(await rpmChartCardOf(container)).toBe('RPM $2.07')
    })

    test('with the switch off, each RPM counts the whole revenue, as before', async () => {
      rpmPageApi(false)
      const { container } = await render('videos/video-1')

      expect(rpmLineOf(container)).toBe('RPM: $4.57')
      expect(numbersTableRpmOf(container)).toEqual({ rows: ['$4.13', '$5.00'], total: ['$4.57'] })
      expect(await rpmChartCardOf(container)).toBe('RPM $4.13')
    })

    // With the switch on, $1.50 and $1.24 of ads over 600 engaged views each: an RPM of $2.50, the
    // scale's top, then $2.07, 0.83 of it. With it off, $5.00 and $4.13 against a top of $5.
    test.each([
      [true, '$2.5'],
      [false, '$5'],
    ])(
      "with the switch saved %s, the RPM chart's scale tops at %s and its line draws each day's RPM against it",
      async (on, top) => {
        rpmPageApi(on)
        const { container } = await render('videos/video-1')

        expect(rpmScaleAndLineOf(container)).toEqual({ labels: [top, '0'], heights: [1, 0.83] })
      },
    )

    test('every RPM label stays RPM with the switch on', async () => {
      rpmPageApi(true)
      const { container } = await render('videos/video-1')

      expect(rpmLineOf(container)?.startsWith('RPM: ')).toBe(true)
      expect(
        [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent),
      ).toContain('RPM')
      expect(
        [...container.querySelectorAll('.numbers-table thead th')].some(
          ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, '') === 'RPM',
        ),
      ).toBe(true)
    })
  })

  // The channel earned $5.48 over its 1,200 engaged views, $2.74 of it from ads, on both days.
  test.each([
    [true, 'RPM: $2.28'],
    [false, 'RPM: $4.57'],
  ])("with the switch saved %s, the channel summary's revenue card reads %s", async (on, line) => {
    const api = earningDetailApi({ rpmAdsAndPremiumOnly: on })
    api.summaryRevenue = {
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 2.74,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0,
      everyFormatRevenue: 5.48,
    }
    api.summaryDays = api.days
    const { container } = await render()

    expect(rpmLineOf(container)).toBe(line)
  })

  describe('in the video list', () => {
    /** A channel with revenue consent whose one video earned $6, $3 of it from ads and Premium. */
    function earningListApi(saved: Preferences) {
      const api = installFakeApi(saved)
      api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
      api.listRevenue = { currency: 'USD', reported: true }
      api.videos = [
        {
          ...fakeVideo,
          engagedViews: 1200,
          estimatedRevenue: 6,
          estimatedAdRevenue: 2.4,
          estimatedRedPartnerRevenue: 0.6,
        },
      ]
      return api
    }
    function rpmCellOf(container: HTMLElement): string | null | undefined {
      const headings = [...container.querySelectorAll('.video-list thead th')].map(
        ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
      )
      const column = headings.indexOf('RPM')
      if (column === -1) throw new Error('No RPM heading')
      return container.querySelector('.video-list tbody tr')?.children[column]?.textContent
    }

    test.each([
      [true, '$2.50'],
      [false, '$5.00'],
    ])('with the switch saved %s, the RPM column reads %s', async (on, text) => {
      earningListApi({ rpmAdsAndPremiumOnly: on })
      const { container } = await render()

      expect(rpmCellOf(container)).toBe(text)
    })
  })
})

describe("the channel summary's upload markers", () => {
  // The fake summary's days run 2026-10-03 and 2026-10-04: one video on the first, a Short and a
  // live stream on the second, newest first as the API answers them.
  function markedApi(): FakeApi {
    const api = installFakeApi()
    api.summaryDays = api.days
    api.summaryUploads = [
      { id: 'video-3', title: 'A Short', publishDay: '2026-10-04', format: 'short' },
      { id: 'video-2', title: 'A stream', publishDay: '2026-10-04', format: 'live' },
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]
    return api
  }

  /**
   * The markers of the row under the axis, the fieldset "Uploads", and not the pointer-only row
   * under the first plot, which holds the same markers again where more than one chart shows.
   */
  function markersIn(container: HTMLElement): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>('fieldset.upload-markers .upload-marker')]
  }

  /** The rows of the open tile card, which Base UI portals to the document's body. */
  function cardRows(): HTMLAnchorElement[] {
    return [...document.querySelectorAll<HTMLAnchorElement>('.upload-marker-row')]
  }

  /**
   * A mouse moving onto `element` from the page, as Base UI's hover reads it: React's pointer enter,
   * which sets the pointer type, from a dispatched `pointerover`, then the `mouseenter` Base UI
   * listens for on the trigger itself.
   */
  async function hover(element: HTMLElement): Promise<void> {
    await pointer(element, 'pointerover', document.body)
    await act(async () => {
      element.dispatchEvent(new MouseEvent('mouseenter', { relatedTarget: document.body }))
    })
    await settle()
  }

  /** The mouse leaving `element` for the page, far from the card, as Base UI's hover reads it. */
  async function unhover(element: HTMLElement): Promise<void> {
    await pointer(element, 'pointerout', document.body)
    await act(async () => {
      element.dispatchEvent(
        new MouseEvent('mouseleave', { relatedTarget: document.body, clientX: 900, clientY: 700 }),
      )
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 900, clientY: 700 }))
    })
    await settle()
  }

  test('a mouse on a tile opens its card with every upload on it, and leaving closes it (creator-analytics#763)', async () => {
    markedApi()
    const { container } = await render()
    const tile = markersIn(container).find((marker) => marker.tagName === 'BUTTON')
    if (!tile) throw new Error('No tile')

    await hover(tile)
    expect(cardRows().map((row) => row.textContent)).toEqual([
      'Short: A ShortOct 4, 2026',
      'Live: A streamOct 4, 2026',
    ])

    await unhover(tile)
    expect(cardRows()).toEqual([])
  })

  test('a pinned upload card keeps the other row from opening a second card on hover', async () => {
    markedApi()
    const { container } = await render('?card=engagedViews,watchTime')
    const [mirror, tile] = container.querySelectorAll<HTMLButtonElement>('.upload-marker-tile')
    if (!tile || !mirror) throw new Error('Missing upload tile')

    await hover(tile)
    await click(tile)
    await unhover(tile)
    await hover(mirror)
    expect(cardRows()).toHaveLength(2)
    expect(tile.getAttribute('aria-expanded')).toBe('true')
    await press('Escape')
    expect(cardRows()).toHaveLength(0)
    await unhover(mirror)
    await hover(mirror)
    expect(mirror.getAttribute('aria-expanded')).toBe('true')
    await click(mirror)
    await unhover(mirror)
    await pointer(document.body, 'pointerdown')
    await pointer(document.body, 'pointerup')
    await click(document.body)
    expect(cardRows()).toHaveLength(0)
  })

  test("a click on a hovered tile keeps its card open after the mouse leaves, Escape closes it, and a row opens its video's page (creator-analytics#763)", async () => {
    markedApi()
    const { container, address } = await render()
    const tile = markersIn(container).find((marker) => marker.tagName === 'BUTTON')
    if (!tile) throw new Error('No tile')

    await hover(tile)
    await click(tile)
    await unhover(tile)
    expect(cardRows()).toHaveLength(2)

    await press('Escape')
    expect(cardRows()).toEqual([])

    await hover(tile)
    await click(tile)
    const [short] = cardRows()
    if (!short) throw new Error('No row')
    await click(short)
    expect(address()).toBe('videos/video-3')
  })

  test('a click on a tile whose card has been open on hover for a while keeps it open after the mouse leaves, and once Escape closes it a hover opens it again only while the mouse stays (creator-analytics#763)', async () => {
    markedApi()
    const { container } = await render()
    const tile = markersIn(container).find((marker) => marker.tagName === 'BUTTON')
    if (!tile) throw new Error('No tile')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    await hover(tile)
    // Past Base UI's 500ms patient-click threshold, after which its own click closes a hover card.
    await act(async () => vi.advanceTimersByTime(600))
    await click(tile)
    expect(cardRows()).toHaveLength(2)
    await unhover(tile)
    expect(cardRows()).toHaveLength(2)

    await press('Escape')
    expect(cardRows()).toEqual([])

    await hover(tile)
    expect(cardRows()).toHaveLength(2)
    await unhover(tile)
    expect(cardRows()).toEqual([])
  })

  test("a click on a single upload's marker opens its video's page", async () => {
    markedApi()
    const { container, address } = await render()
    const [marker] = markersIn(container)
    if (!marker) throw new Error('No upload marker')

    expect(marker.getAttribute('aria-label')).toBe('Video: A video')
    await click(marker)

    expect(address()).toBe('videos/video-1')
  })

  test('the summary reads the uploads of the visibility switch, and reads again when it changes', async () => {
    const api = markedApi()
    const { container } = await render()
    const summaryReads = () => api.requests.filter(({ path }) => path.endsWith('/summary'))

    expect(summaryReads().at(-1)?.query.get('visibility')).toBeNull()
    await click(switchNamed(container, 'Show unlisted and private'))

    expect(summaryReads().at(-1)?.query.get('visibility')).toBe('all')
  })

  test('the right and left arrows move focus between the markers, which stop at either end', async () => {
    markedApi()
    const { container } = await render()
    const [first, tile] = markersIn(container)
    if (!first || !tile) throw new Error('No upload markers')

    await act(async () => first.focus())
    await press('ArrowRight')
    expect(document.activeElement).toBe(tile)
    expect(tile.getAttribute('tabindex')).toBe('0')
    expect(first.getAttribute('tabindex')).toBe('-1')

    await press('ArrowRight')
    expect(document.activeElement).toBe(tile)

    await press('ArrowLeft')
    expect(document.activeElement).toBe(first)
  })

  test("Enter on a tile opens its card, which lists both uploads newest first, each a link to its video's page", async () => {
    markedApi()
    const { container, address } = await render()
    const tile = markersIn(container).find((marker) => marker.tagName === 'BUTTON')
    if (!tile) throw new Error('No tile')
    expect(tile.getAttribute('aria-label')).toBe('2 uploads')

    await act(async () => tile.focus())
    await pressToActivate('Enter')
    const rows = [...document.querySelectorAll<HTMLAnchorElement>('.upload-marker-row')]

    expect(rows.map((row) => row.textContent)).toEqual([
      'Short: A ShortOct 4, 2026',
      'Live: A streamOct 4, 2026',
    ])
    const [short] = rows
    if (!short) throw new Error('No row')
    await click(short)
    expect(address()).toBe('videos/video-3')
  })

  describe('at a narrow width, where the two days would overlap', () => {
    /**
     * Gives the marker track the width happy-dom has no layout for: 10px, where the two days'
     * centres sit closer than one marker's 1.5rem. Every other element reads as happy-dom has it.
     */
    function narrowTrack() {
      const read = HTMLElement.prototype.getBoundingClientRect
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('upload-markers-track')
          ? DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 20 })
          : read.call(this)
      })
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    test("the row holds one tile of every upload, whose card lists them newest first, each with its own date, and a row opens its video's page", async () => {
      markedApi()
      narrowTrack()
      const { container, address } = await render()
      const markers = markersIn(container)

      expect(markers.map((marker) => marker.getAttribute('aria-label'))).toEqual(['3 uploads'])
      const [tile] = markers
      if (!tile) throw new Error('No tile')
      await act(async () => tile.focus())
      await pressToActivate('Enter')
      const rows = [...document.querySelectorAll<HTMLAnchorElement>('.upload-marker-row')]

      expect(rows.map((row) => row.textContent)).toEqual([
        'Short: A ShortOct 4, 2026',
        'Live: A streamOct 4, 2026',
        'Video: A videoOct 3, 2026',
      ])
      const video = rows.at(-1)
      if (!video) throw new Error('No row')
      await click(video)
      expect(address()).toBe('videos/video-1')
    })
  })
})

describe("a chart plot's keys", () => {
  const videoA = { ...fakeVideo, id: 'video-a', title: 'Video A', engagedViewsByDay: [10, 20, 30] }
  const videoB = { ...fakeVideo, id: 'video-b', title: 'Video B', engagedViewsByDay: [90, 5, 60] }
  // With no retention points, no retention chart draws.
  const retentionPoints = [
    { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
    { elapsedVideoTimeRatio: 0.5, audienceWatchRatio: 0.6, relativeRetentionPerformance: 0.5 },
    { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
  ]

  /** Whether a keydown on the plot was prevented. Only a cancelable event can be. */
  async function prevented(plot: HTMLElement, key: string): Promise<boolean> {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    await act(async () => {
      plot.dispatchEvent(event)
    })
    return event.defaultPrevented
  }

  // The plot is found by its slider role, which the chart ports keep, not by its markup. Each
  // handled key is pressed where it steps the card, so none falls back to the page.
  test.each([
    {
      chart: 'stacked metric plot',
      address: 'videos/video-1',
      videos: null,
      retention: null,
      plotSelector: '.metric-chart [role="slider"]',
      handled: ['ArrowRight', 'ArrowLeft', 'Home', 'End'],
    },
    {
      chart: 'launch chart',
      address: '?window=first7',
      videos: [videoA, videoB],
      retention: null,
      plotSelector: '.launch-chart [role="slider"]',
      handled: ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'ArrowDown', 'ArrowUp'],
    },
    // The retention section has no class of its own, so each of its plots is found by its slider
    // role and its approved accessible name, which ends with the sentence on the video player.
    {
      chart: 'audience retention plot',
      address: 'videos/video-1',
      videos: null,
      retention: retentionPoints,
      plotSelector: `[role="slider"][aria-label="${chartLabelOf('Audience retention', playerMoveText.moveSentence)}"]`,
      handled: ['ArrowRight', 'ArrowLeft', 'Home', 'End'],
    },
    {
      chart: 'relative retention plot',
      address: 'videos/video-1',
      videos: null,
      retention: retentionPoints,
      plotSelector: `[role="slider"][aria-label="${chartLabelOf(relativeName, playerMoveText.moveSentence)}"]`,
      handled: ['ArrowRight', 'ArrowLeft', 'Home', 'End'],
    },
  ])(
    'on the $chart, a handled key keeps the page from scrolling, and Tab stays with the page',
    async ({ address, videos, retention, plotSelector, handled }) => {
      const api = installFakeApi()
      if (videos) api.videos = videos
      if (retention) api.retention = retention
      const { container } = await render(address)
      const plot = container.querySelector<HTMLElement>(plotSelector)
      if (!plot) throw new Error(`No plot at ${plotSelector}`)
      await act(async () => plot.focus())

      for (const key of handled) {
        expect(await prevented(plot, key), key).toBe(true)
      }
      expect(await prevented(plot, 'Tab')).toBe(false)
    },
  )
})
