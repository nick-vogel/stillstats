// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`). happy-dom lays
// nothing out and evaluates no stylesheet rules, so side-by-side title/figure geometry, stretched
// link hit testing, real Chrome focusout timing on 40rem resize, overflow checks at 375px and
// 320px in light and dark mode, disclosure expansion layout, and unchanged desktop/flag-off table
// boxes are checked in the headless Chrome walk (`pnpm test:browser`), and VoiceOver on iOS is
// Nick's check, along with real phone keyboards and safe areas.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { cardNoteNames, otherSourcesHeading, sectionNoteName } from './card-notes.ts'
import {
  click,
  pickerApi,
  type RenderedApp,
  readerLocale,
  renderApp,
  settle,
  setViewport,
} from './fake-api.ts'
import { historyNewestNoteOf } from './history.ts'
import { revenueText } from './revenue.ts'
import { openToggletips, press, pressEnter, pressOutside } from './toggletip-presses.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function phoneApi(options: { paid?: boolean; revenueConsented?: boolean } = {}) {
  const { paid = true, revenueConsented = true } = options
  const api = pickerApi({
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
  })
  if (revenueConsented) {
    api.channels = api.channels.map((channel) => ({
      ...channel,
      revenueConsentedAt: '2026-01-01T00:00:00.000Z',
    }))
    api.listRevenue = { currency: 'USD', reported: true }
  } else {
    api.channels = api.channels.map((channel) => ({ ...channel, revenueConsentedAt: null }))
  }
  api.pageCount = 3
  if (paid) {
    api.entitlements = {
      ...api.entitlements,
      channels: api.channels.map((channel) => ({
        channelId: channel.id,
        tier: 'paid',
        owner: true,
        picked: true,
        purgeDate: null,
        canSubscribe: false,
        canManage: true,
        leavesAt: null,
      })),
    }
    api.listHistory = { firstDay: '2026-01-01', newestDay: '2026-12-12' }
    api.videos = api.videos.map((video, index) => ({
      ...video,
      impressions: 10_000 + index * 2_500,
      ctr: 0.045 + index * 0.005,
      estimatedRevenue: 45.2 + index * 10,
      estimatedAdRevenue: 30 + index * 5,
      estimatedRedPartnerRevenue: 10.2 + index * 2,
    }))
  }
  return api
}

function videoListSection(): HTMLElement {
  const section = rendered?.container.querySelector<HTMLElement>('section.video-list')
  if (!section) throw new Error('No .video-list section rendered')
  return section
}

function sortBySelectIn(root: ParentNode): HTMLSelectElement | null {
  return (
    [...root.querySelectorAll<HTMLSelectElement>('select')].find(
      (select) =>
        select.labels?.[0]?.textContent?.replace(/\s+/g, ' ').trim().startsWith('Sort by') ?? false,
    ) ?? null
  )
}

function liveSortNoticeIn(root: ParentNode): string {
  return root.querySelector<HTMLElement>('p[aria-live="polite"]')?.textContent?.trim() ?? ''
}

function switchNamed(root: ParentNode, label: string): HTMLInputElement | null {
  return (
    [...root.querySelectorAll<HTMLInputElement>('input[role="switch"]')].find((input) =>
      input.labels?.[0]?.textContent?.includes(label),
    ) ?? null
  )
}

/**
 * Waits for the lazy `PhoneVideoList` chunk to finish loading under slower CI runners.
 */
async function waitForPhoneList(list: HTMLElement): Promise<void> {
  await vi.waitFor(
    async () => {
      await settle()
      expect(sortBySelectIn(list)).not.toBeNull()
      expect(list.querySelector('.video-list-phone-row a.video-list-phone-title')).not.toBeNull()
    },
    { timeout: 5000, interval: 20 },
  )
}

/** The phone's list on `address`, once its rows show. */
async function openPhoneList(address: string): Promise<HTMLElement> {
  readerLocale('en-GB')
  setViewport({ width: 375, height: 812 })
  phoneApi()
  rendered = await renderApp(address)
  const list = videoListSection()
  await waitForPhoneList(list)
  return list
}

function firstDisclosureIn(list: HTMLElement): {
  firstRow: HTMLLIElement
  disclosure: HTMLButtonElement
} {
  const firstRow = list.querySelector<HTMLLIElement>('.video-list-phone-row')
  const disclosure = firstRow?.querySelector<HTMLButtonElement>(
    'button.video-list-phone-disclosure',
  )
  if (!firstRow || !disclosure) throw new Error('Expected phone row and disclosure')
  return { firstRow, disclosure }
}

async function chooseSelect(select: HTMLSelectElement, value: string): Promise<void> {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}

describe('phone video list rows (stillstats#573)', () => {
  test('below 40rem, renders rows with one video link, sorted figure, date and impressions instead of a table', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi()
    rendered = await renderApp('?window=last28')

    const list = videoListSection()
    await waitForPhoneList(list)
    expect(list.querySelector('table')).toBeNull()
    const rows = list.querySelectorAll<HTMLLIElement>('.video-list-phone-row')
    expect(rows.length).toBeGreaterThan(0)

    const first = rows[0]
    expect(first?.querySelectorAll('a')).toHaveLength(1)
    expect(
      first?.querySelector('.video-list-phone-summary a.video-list-phone-title'),
    ).not.toBeNull()
    expect(first?.querySelector('.video-list-phone-sort-figure')?.textContent?.trim()).toBeTruthy()
    expect(first?.querySelector('.video-list-phone-meta')?.textContent).toContain('Impressions')
  })

  test('Sort by changes the sort figure and direction in the address', async () => {
    const list = await openPhoneList('?window=last28')
    const sortSelect = sortBySelectIn(list)
    if (!sortSelect) throw new Error('Expected Sort by select')
    expect(sortSelect.value).toBe('-publishedAt')

    await chooseSelect(sortSelect, '-engagedViews')
    expect(rendered?.address()).toContain('sort=-engagedViews')
    expect(sortBySelectIn(list)?.value).toBe('-engagedViews')

    await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, 'engagedViews')
    expect(rendered?.address()).toContain('sort=engagedViews')
    expect(sortBySelectIn(list)?.value).toBe('engagedViews')
  })

  test('Sort by sends only video_sort_changed for a non-history sort', async () => {
    const list = await openPhoneList('?window=last28')
    vi.mocked(track).mockClear()

    await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, '-engagedViews')
    expect(track).toHaveBeenCalledTimes(1)
    expect(track).toHaveBeenCalledWith({ name: 'video_sort_changed', sort: '-engagedViews' })
  })

  test('returning to a previously phone-picked sort via a table heading announces the sort again', async () => {
    const list = await openPhoneList('?window=last28')
    await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, '-engagedViews')
    expect(liveSortNoticeIn(list)).toBe('')

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    await settle()

    const engagedHeading = () =>
      list.querySelector<HTMLButtonElement>(
        'th[aria-sort="descending"] button.sortable-heading, th[aria-sort="ascending"] button.sortable-heading',
      )
    const firstClick = engagedHeading()
    if (!firstClick) throw new Error('Expected active Engaged views heading')
    await click(firstClick)
    expect(liveSortNoticeIn(list)).toBe('Engaged views, lowest first')

    const secondClick = engagedHeading()
    if (!secondClick) throw new Error('Expected active Engaged views heading after first click')
    await click(secondClick)
    expect(liveSortNoticeIn(list)).toBe('Engaged views, highest first')
  })

  test('a row disclosure is named by the video title, with no em-dash', async () => {
    const list = await openPhoneList('?window=last28&sort=-engagedViews')

    const firstRow = list.querySelector<HTMLLIElement>('.video-list-phone-row')
    const title =
      firstRow?.querySelector<HTMLAnchorElement>('.video-list-phone-title')?.textContent?.trim() ??
      ''
    const disclosure = firstRow?.querySelector<HTMLButtonElement>(
      'button.video-list-phone-disclosure',
    )
    expect(title).toBeTruthy()
    expect(disclosure?.getAttribute('aria-label')).toContain(title)
    expect(disclosure?.getAttribute('aria-label')).not.toContain('\u2014')
  })

  test('a row disclosure expands and collapses the remaining figures, naming them in aria-controls while they show, and sends no event', async () => {
    const list = await openPhoneList('?window=last28&sort=-engagedViews')
    const { firstRow, disclosure } = firstDisclosureIn(list)

    vi.mocked(track).mockClear()

    expect(disclosure.getAttribute('aria-expanded')).toBe('false')
    expect(disclosure.getAttribute('aria-controls')).toBeNull()
    expect(firstRow.querySelector('.video-list-phone-details')).toBeNull()

    await click(disclosure)
    expect(disclosure.getAttribute('aria-expanded')).toBe('true')
    const details = firstRow.querySelector('.video-list-phone-details')
    expect(details?.id).toBeTruthy()
    expect(disclosure.getAttribute('aria-controls')).toBe(details?.id)
    expect(details?.textContent).toContain('CTR')
    expect(details?.textContent).toContain('Subscribers gained')

    await click(disclosure)
    expect(disclosure.getAttribute('aria-expanded')).toBe('false')
    expect(disclosure.getAttribute('aria-controls')).toBeNull()
    expect(firstRow.querySelector('.video-list-phone-details')).toBeNull()
    expect(track).not.toHaveBeenCalled()
  })

  test('Escape on the disclosure of an expanded row collapses it', async () => {
    const list = await openPhoneList('?window=last28&sort=-engagedViews')
    const { firstRow, disclosure } = firstDisclosureIn(list)
    await click(disclosure)
    expect(disclosure.getAttribute('aria-expanded')).toBe('true')

    await act(async () => {
      disclosure.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    expect(disclosure.getAttribute('aria-expanded')).toBe('false')
    expect(firstRow.querySelector('.video-list-phone-details')).toBeNull()
  })

  test('hiding the active sort column returns to newest first with a spoken notice after a Sort by change', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    const api = phoneApi()
    api.preferences = { ...api.preferences, watchTimeColumn: true }
    rendered = await renderApp('?window=last28&page=2')

    const list = videoListSection()
    await waitForPhoneList(list)
    await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, '-estimatedMinutesWatched')
    expect(liveSortNoticeIn(list)).toBe('')

    const watchHoursSwitch = switchNamed(await openSheet('Columns'), 'Watch hours')
    if (!watchHoursSwitch) throw new Error('Expected Watch hours switch')
    await click(watchHoursSwitch)

    expect(rendered.address()).not.toContain('sort=-estimatedMinutesWatched')
    expect(rendered.address()).not.toContain('page=2')
    expect(sortBySelectIn(list)?.value).toBe('-publishedAt')
    expect(liveSortNoticeIn(list)).toBe('Published, newest first')
  })

  test('sort, page and filters survive a resize across 40rem in both directions', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi()
    rendered = await renderApp(
      '?window=last28&sort=-engagedViews&page=2&trafficSource=YT_SEARCH&minImpressions=500&format=video',
    )

    const list = videoListSection()
    await waitForPhoneList(list)

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    await settle()

    expect(list.querySelector('.controls .column-switches')).not.toBeNull()
    expect(list.querySelector('.controls input[inputmode="numeric"]')).not.toBeNull()
    expect(list.querySelector('table')).not.toBeNull()
    expect(sortBySelectIn(list)).toBeNull()
    expect(rendered.address()).toContain('sort=-engagedViews')
    expect(rendered.address()).toContain('page=2')
    expect(rendered.address()).toContain('trafficSource=YT_SEARCH')
    expect(rendered.address()).toContain('minImpressions=500')
    expect(rendered.address()).toContain('format=video')

    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })
    await settle()
    await waitForPhoneList(list)

    expect(list.querySelector('table')).toBeNull()
    expect(sortBySelectIn(list)?.value).toBe('-engagedViews')
    expect(rendered.address()).toContain('sort=-engagedViews')
    expect(rendered.address()).toContain('page=2')
    expect(rendered.address()).toContain('trafficSource=YT_SEARCH')
    expect(rendered.address()).toContain('minImpressions=500')
    expect(rendered.address()).toContain('format=video')
  })

  test('resizing across 40rem carries sort focus even when focusout fires with null relatedTarget during unmount', async () => {
    const list = await openPhoneList('?window=last28&sort=-engagedViews')
    const sortSelect = sortBySelectIn(list)
    if (!sortSelect) throw new Error('Expected Sort by select')

    await act(async () => {
      sortSelect.focus()
    })
    expect(document.activeElement).toBe(sortSelect)

    // Chrome fires focusout synchronously with relatedTarget=null while removing the focused node.
    await act(async () => {
      sortSelect.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
      setViewport({ width: 720, height: 450 })
    })
    await settle()

    const activeHeadingButton = list.querySelector<HTMLButtonElement>(
      'th[aria-sort="descending"] button.sortable-heading',
    )
    expect(activeHeadingButton).not.toBeNull()
    expect(document.activeElement).toBe(activeHeadingButton)

    await act(async () => {
      activeHeadingButton?.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: null }),
      )
      setViewport({ width: 375, height: 812 })
    })
    await settle()
    await waitForPhoneList(list)

    expect(document.activeElement).toBe(sortBySelectIn(list))
  })

  test('the phone rows apply below 40rem alone, and from 40rem up the list keeps its table and its filters and columns in the controls', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi()
    rendered = await renderApp('?window=last28')
    const initialList = videoListSection()
    await waitForPhoneList(initialList)
    expect(initialList.querySelector('[aria-label="Filters"]')).not.toBeNull()
    expect(initialList.querySelector('table')).toBeNull()
    expect(sortBySelectIn(initialList)).not.toBeNull()
    expect(initialList.querySelector('.video-list-phone-rows')).not.toBeNull()
    rendered.unmount()
    rendered = null

    for (const size of [
      { width: 640, height: 900 },
      { width: 1440, height: 900 },
    ]) {
      setViewport(size)
      phoneApi()
      rendered = await renderApp('?window=last28')

      const list = videoListSection()
      expect(list.querySelector('.controls .column-switches')).not.toBeNull()
      expect(list.querySelector('.controls input[inputmode="numeric"]')).not.toBeNull()
      expect(list.querySelector('table')).not.toBeNull()
      expect(sortBySelectIn(list)).toBeNull()
      expect(list.querySelector('.video-list-phone-rows')).toBeNull()

      rendered.unmount()
      rendered = null
    }
  })

  test('a pager link moves focus to the phone rows list with its page caption', async () => {
    const list = await openPhoneList('?window=last28')
    const nextLink = [...list.querySelectorAll<HTMLAnchorElement>('.video-list-pager a')].find(
      (link) => link.textContent?.trim() === 'Next page',
    )
    if (!nextLink) throw new Error('Expected Next page link')
    await click(nextLink)

    expect(rendered?.address()).toContain('page=2')
    const phoneList = list.querySelector<HTMLUListElement>('.video-list-phone-rows')
    expect(phoneList).not.toBeNull()
    expect(phoneList?.getAttribute('aria-label')).toBe('Videos, page 2 of 3')
    expect(document.activeElement).toBe(phoneList)
  })

  test('changing Sort by to Impressions sends video_sort_changed and repackaging_view_opened once, matching desktop', async () => {
    const list = await openPhoneList('?window=last28')
    vi.mocked(track).mockClear()

    await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, '-impressions')

    expect(track).toHaveBeenCalledWith({ name: 'video_sort_changed', sort: '-impressions' })
    expect(track).toHaveBeenCalledWith({ name: 'repackaging_view_opened', sort: '-impressions' })
    expect(track).toHaveBeenCalledTimes(2)
  })

  test('stored history and revenue notes merge into one About these numbers button beside Sort by in column order (stillstats#593)', async () => {
    readerLocale('en-US')
    setViewport({ width: 375, height: 812 })
    const api = phoneApi({ paid: true })
    api.videos = api.videos.map((video, index) =>
      index === 0 ? { ...video, historyPartial: { days: 24, of: 28 } } : video,
    )
    rendered = await renderApp('?window=last28')
    const list = videoListSection()
    await waitForPhoneList(list)

    const expectedHistory = historyNewestNoteOf(
      { firstDay: '2026-01-01', newestDay: '2026-12-12' },
      true,
      'en-US',
    )
    const infoNames = () =>
      [...list.querySelectorAll<HTMLButtonElement>('.video-list-rows button[aria-haspopup]')].map(
        (button) => button.getAttribute('aria-label'),
      )

    for (const sort of ['-publishedAt', '-impressions', '-estimatedRevenue'] as const) {
      if (sort !== '-publishedAt') {
        await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, sort)
        await waitForPhoneList(list)
      }
      for (const button of list.querySelectorAll<HTMLButtonElement>(
        '.video-list-phone-disclosure[aria-expanded="false"]',
      )) {
        await click(button)
      }
      expect(infoNames()).toEqual([sectionNoteName])
      expect(list.querySelectorAll('.video-list-phone-toolbar button[aria-haspopup]')).toHaveLength(
        1,
      )
      expect(list.querySelectorAll('.video-list-phone-rows button[aria-haspopup]')).toHaveLength(0)
      expect(list.querySelectorAll('.video-list-sort button[aria-haspopup]')).toHaveLength(0)
    }

    const infoButton = list.querySelector<HTMLButtonElement>(
      `button[aria-label="${sectionNoteName}"]`,
    )
    if (!infoButton) throw new Error(`Expected ${sectionNoteName} button`)
    await click(infoButton)
    expect(openToggletips()).toEqual([
      { name: sectionNoteName, texts: [expectedHistory, revenueText.otherSourcesNote] },
    ])
    expect(
      document.querySelector('[role="dialog"]')?.classList.contains('video-list-phone-note-popup'),
    ).toBe(true)
  })

  test('with Impressions out of the layout and CTR in it, one About these numbers button holds both notes in column order (stillstats#593)', async () => {
    readerLocale('en-US')
    setViewport({ width: 375, height: 812 })
    const api = phoneApi({ paid: true })
    const { layout } = api.preferences
    if (layout) {
      api.preferences = {
        ...api.preferences,
        layout: {
          ...layout,
          cards: layout.cards.filter(({ type }) => type !== 'impressions'),
        },
      }
    }
    rendered = await renderApp('?window=last28')
    const list = videoListSection()
    await waitForPhoneList(list)

    const expectedHistory = historyNewestNoteOf(
      { firstDay: '2026-01-01', newestDay: '2026-12-12' },
      false,
      'en-US',
    )
    const buttons = [
      ...list.querySelectorAll<HTMLButtonElement>('.video-list-rows button[aria-haspopup]'),
    ]
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([sectionNoteName])

    await click(buttons[0] as HTMLButtonElement)
    expect(openToggletips()).toEqual([
      { name: sectionNoteName, texts: [expectedHistory, revenueText.otherSourcesNote] },
    ])
  })

  test('phone list note shows one button for one note, keeps both with revenue sources shown, and shows no button with no notes (stillstats#593)', async () => {
    readerLocale('en-US')
    setViewport({ width: 375, height: 812 })
    phoneApi({ paid: true })
    rendered = await renderApp('?window=last28')
    const list = videoListSection()
    await waitForPhoneList(list)

    const expectedHistory = historyNewestNoteOf(
      { firstDay: '2026-01-01', newestDay: '2026-12-12' },
      false,
      'en-US',
    )

    // Showing revenue sources keeps one merged button with both notes in column order.
    const columns = await openSheet('Columns')
    const sourcesButton = [...columns.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === 'Show revenue sources',
    )
    if (!sourcesButton) throw new Error('Expected Show revenue sources button')
    await click(sourcesButton)
    await click(required(columns, '.options-sheet-done'))

    const buttonsWithSources = [
      ...list.querySelectorAll<HTMLButtonElement>('.video-list-rows button[aria-haspopup]'),
    ]
    expect(buttonsWithSources.map((button) => button.getAttribute('aria-label'))).toEqual([
      sectionNoteName,
    ])
    await click(buttonsWithSources[0] as HTMLButtonElement)
    expect(openToggletips()).toEqual([
      { name: sectionNoteName, texts: [expectedHistory, revenueText.otherSourcesNote] },
    ])
    await press('Escape')

    rendered.unmount()
    rendered = null

    // History note only (revenue not reported): one button with the history note alone.
    const historyOnlyApi = phoneApi({ paid: true })
    historyOnlyApi.listRevenue = { currency: 'USD', reported: false }
    rendered = await renderApp('?window=last28')
    const historyOnlyList = videoListSection()
    await waitForPhoneList(historyOnlyList)

    const historyOnlyButtons = [
      ...historyOnlyList.querySelectorAll<HTMLButtonElement>(
        '.video-list-rows button[aria-haspopup]',
      ),
    ]
    expect(historyOnlyButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
      sectionNoteName,
    ])
    await click(historyOnlyButtons[0] as HTMLButtonElement)
    expect(openToggletips()).toEqual([{ name: sectionNoteName, texts: [expectedHistory] }])
    await press('Escape')

    rendered.unmount()
    rendered = null

    // Revenue note only (free channel with revenue reported): one button with the revenue note alone.
    phoneApi({ paid: false, revenueConsented: true })
    rendered = await renderApp('?window=last28')
    const revenueOnlyList = videoListSection()
    await waitForPhoneList(revenueOnlyList)

    const revenueOnlyButtons = [
      ...revenueOnlyList.querySelectorAll<HTMLButtonElement>(
        '.video-list-rows button[aria-haspopup]',
      ),
    ]
    expect(revenueOnlyButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
      sectionNoteName,
    ])
    await click(revenueOnlyButtons[0] as HTMLButtonElement)
    expect(openToggletips()).toEqual([
      { name: sectionNoteName, texts: [revenueText.otherSourcesNote] },
    ])
    await press('Escape')

    rendered.unmount()
    rendered = null

    // Neither note (free channel with no revenue consent): no button and no notes wrapper.
    phoneApi({ paid: false, revenueConsented: false })
    rendered = await renderApp('?window=last28')
    const noNotesList = videoListSection()
    await waitForPhoneList(noNotesList)

    expect(noNotesList.querySelectorAll('.video-list-rows button[aria-haspopup]')).toHaveLength(0)
    expect(noNotesList.querySelector('.video-list-phone-notes')).toBeNull()
  })

  test('About these numbers toggletip opens on press or Enter and closes on Escape, press outside or second press with focus restored (stillstats#593)', async () => {
    readerLocale('en-US')
    setViewport({ width: 375, height: 812 })
    phoneApi({ paid: true })
    rendered = await renderApp('?window=last28')
    const list = videoListSection()
    await waitForPhoneList(list)

    const button = list.querySelector<HTMLButtonElement>(`button[aria-label="${sectionNoteName}"]`)
    if (!button) throw new Error(`Expected ${sectionNoteName} button`)

    // Open on press, focus enters dialog, Escape closes and returns focus.
    await click(button)
    expect(openToggletips().map(({ name }) => name)).toEqual([sectionNoteName])
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)

    await press('Escape')
    expect(openToggletips()).toEqual([])
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)

    // Open on Enter, press outside closes and returns focus.
    await act(async () => {
      button.focus()
    })
    await pressEnter()
    expect(openToggletips().map(({ name }) => name)).toEqual([sectionNoteName])
    expect(button.getAttribute('aria-expanded')).toBe('true')

    await pressOutside()
    expect(openToggletips()).toEqual([])
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)

    // Open on press, second press on button closes and returns focus.
    await click(button)
    expect(openToggletips()).toHaveLength(1)
    await click(button)
    expect(openToggletips()).toEqual([])
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  test('from 40rem up the notes stay on the column headings of the video list (stillstats#593)', async () => {
    readerLocale('en-US')
    for (const [size, sources] of [
      [{ width: 640, height: 900 }, false],
      [{ width: 1440, height: 900 }, true],
    ] as const) {
      setViewport(size)
      const api = phoneApi({ paid: true })
      api.preferences = { ...api.preferences, revenueSources: sources }
      rendered = await renderApp('?window=last28')
      const list = videoListSection()
      const headingButtons = [
        ...list.querySelectorAll<HTMLButtonElement>('table thead button[aria-haspopup]'),
      ].map((button) => button.getAttribute('aria-label'))

      expect(headingButtons).toEqual([
        cardNoteNames.history,
        sources ? otherSourcesHeading.note.name : cardNoteNames.revenue,
      ])
      expect(list.querySelector(`button[aria-label="${sectionNoteName}"]`)).toBeNull()

      rendered.unmount()
      rendered = null
    }
  })
})

function required<T extends HTMLElement = HTMLButtonElement>(
  root: ParentNode,
  selector: string,
): T {
  const found = root.querySelector<T>(selector)
  if (!found) throw new Error(`Missing ${selector}`)
  return found
}

async function openSheet(name: 'Filters' | 'Columns') {
  const button = required(videoListSection(), `button[aria-label="${name}"]`)
  await click(button)
  const dialog = await vi.waitFor(async () => {
    await settle()
    return required<HTMLElement>(document, '[role="dialog"]:not([aria-busy="true"])')
  })
  expect(document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
    name,
  )
  return dialog
}

describe('phone video sheets (stillstats#574)', () => {
  test('browsing both sheets keeps the list, address and analytics quiet', async () => {
    setViewport({ width: 375, height: 568 })
    const api = phoneApi()
    rendered = await renderApp(
      '?window=last28&trafficSource=YT_SEARCH&minImpressions=500&visibility=all',
    )
    const list = videoListSection()
    await waitForPhoneList(list)
    const summary = required<HTMLElement>(list, '.video-filter-summary')
    expect(summary.textContent).toContain('YouTube search')
    expect(summary.textContent).toContain('500')
    expect(summary.textContent).toContain('unlisted')
    expect(list.querySelector('.column-switches, input[inputmode="numeric"]')).toBeNull()
    const before = api.requests.length
    vi.mocked(track).mockClear()
    for (const name of ['Filters', 'Columns'] as const) {
      const dialog = await openSheet(name)
      expect(document.activeElement).toBe(
        dialog.querySelector('.options-sheet-body :is(select,input)'),
      )
      await click(required(dialog, '.options-sheet-done'))
      expect(document.activeElement).toBe(list.querySelector(`[aria-label="${name}"]`))
    }
    expect(track).not.toHaveBeenCalled()
    expect(api.requests).toHaveLength(before)
  })

  test('clears source and minimum in one read on page one, preserving visibility, format and sort', async () => {
    setViewport({ width: 320, height: 568 })
    const api = phoneApi()
    rendered = await renderApp(
      '?window=last28&page=2&trafficSource=YT_SEARCH&minImpressions=500&visibility=all&format=video&sort=-engagedViews',
    )
    await waitForPhoneList(videoListSection())
    const dialog = await openSheet('Filters')
    const reads = () => api.requests.filter(({ path }) => path.endsWith('/videos'))
    const before = reads().length
    vi.mocked(track).mockClear()
    await click(required(dialog, '.video-clear-filters'))
    expect(reads()).toHaveLength(before + 1)
    expect(Object.fromEntries(reads().at(-1)?.query ?? [])).toEqual({
      page: '1',
      window: 'last28',
      pageSize: '10',
      visibility: 'all',
      format: 'video',
      sort: '-engagedViews',
    })
    expect(dialog.querySelector('.video-clear-filters')).toBeNull()
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(track).not.toHaveBeenCalled()
  })

  test.each(['source', 'Enter', 'Apply'])(
    'clearing the last history filter with %s keeps focus on visibility when the history controls leave',
    async (via) => {
      setViewport({ width: 375, height: 812 })
      phoneApi({ paid: false })
      rendered = await renderApp(
        via === 'source' ? '?trafficSource=YT_SEARCH' : '?minImpressions=500',
      )
      await waitForPhoneList(videoListSection())
      const dialog = await openSheet('Filters')
      if (via === 'source') {
        await chooseSelect(required<HTMLSelectElement>(dialog, 'select'), 'all')
      } else {
        const input = required<HTMLInputElement>(dialog, 'input[inputmode="numeric"]')
        await act(async () => {
          input.focus()
          input.value = ''
          if (via === 'Enter')
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
          else {
            const apply = required(dialog, '.video-filters button')
            apply.focus()
            apply.click()
          }
        })
        await settle()
      }
      expect(dialog.querySelector('select')).toBeNull()
      expect(document.activeElement).toBe(required(dialog, '[role="switch"]'))
    },
  )

  test('an invalid draft stays associated with its error until dismissal, then a valid commit changes the list once', async () => {
    setViewport({ width: 375, height: 812 })
    const api = phoneApi()
    rendered = await renderApp('?window=last28&minImpressions=500')
    await waitForPhoneList(videoListSection())
    const reads = () => api.requests.filter(({ path }) => path.endsWith('/videos'))
    const before = reads().length
    const dialog = await openSheet('Filters')
    const field = required<HTMLInputElement>(dialog, 'input[inputmode="numeric"]')
    const enter = async (input: HTMLInputElement, value: string) => {
      await act(async () => {
        input.focus()
        input.value = value
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      })
      await settle()
    }
    await act(async () => {
      field.focus()
      field.value = '0'
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(field.getAttribute('aria-invalid')).toBe('true')
    for (const invalid of ['0', '2.5', '1e', '999999999999999999999999']) {
      await enter(field, invalid)
      expect(field.value).toBe(invalid)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(
        document.getElementById(field.getAttribute('aria-describedby') ?? '')?.textContent,
      ).toBeTruthy()
      expect(reads()).toHaveLength(before)
      expect(rendered.address()).toContain('minImpressions=500')
    }
    await click(required(dialog, '.options-sheet-close'))
    const restored = required<HTMLInputElement>(
      await openSheet('Filters'),
      'input[inputmode="numeric"]',
    )
    expect(restored.value).toBe('500')
    expect(restored.hasAttribute('aria-invalid')).toBe(false)
    await enter(restored, '750')
    expect(reads()).toHaveLength(before + 1)
    expect(reads().at(-1)?.query.get('minImpressions')).toBe('750')
    expect(videoListSection().querySelector('.video-filter-summary')?.textContent).toContain('750')
    restored.value = ''
    await click(required(document, '.video-filters button'))
    expect(reads()).toHaveLength(before + 2)
    expect(reads().at(-1)?.query.has('minImpressions')).toBe(false)
  })

  test('an invalid minimum leaves no error on the empty field that comes back after the history controls left', async () => {
    setViewport({ width: 375, height: 812 })
    const api = phoneApi({ paid: false })
    rendered = await renderApp('?trafficSource=YT_SEARCH')
    await waitForPhoneList(videoListSection())
    const dialog = await openSheet('Filters')
    const minimumIn = () => dialog.querySelector<HTMLInputElement>('input[inputmode="numeric"]')
    await act(async () => {
      const field = required<HTMLInputElement>(dialog, 'input[inputmode="numeric"]')
      field.value = '0'
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(minimumIn()?.getAttribute('aria-invalid')).toBe('true')

    await chooseSelect(required<HTMLSelectElement>(dialog, 'select'), 'all')
    expect(minimumIn()).toBeNull()
    api.listHistory = { firstDay: '2026-09-01', newestDay: '2026-10-04' }
    await click(required<HTMLInputElement>(dialog, 'input[role="switch"]'))

    expect(minimumIn()?.value).toBe('')
    expect(minimumIn()?.hasAttribute('aria-invalid')).toBe(false)
    expect(dialog.querySelector('[role="alert"]')).toBeNull()
  })

  test('Enter keeps focus in the minimum change field, on a refused draft and on one that changes the list, which clears the error', async () => {
    setViewport({ width: 375, height: 812 })
    phoneApi()
    rendered = await renderApp('?window=last28&minImpressions=500')
    await waitForPhoneList(videoListSection())
    const dialog = await openSheet('Filters')
    const field = required<HTMLInputElement>(dialog, 'input[inputmode="numeric"]')
    await act(async () => field.focus())
    const enter = async (value: string) => {
      await act(async () => {
        field.value = value
        field.dispatchEvent(new Event('input', { bubbles: true }))
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      })
      await settle()
    }

    await enter('0')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field)

    await enter('0750')
    expect(field.value).toBe('0750')
    expect(field.getAttribute('aria-invalid')).toBe('true')

    await enter('750')
    expect(rendered.address()).toContain('minImpressions=750')
    expect(field.isConnected).toBe(true)
    expect(field.hasAttribute('aria-invalid')).toBe(false)
    expect(dialog.querySelector('[role="alert"]')).toBeNull()
    expect(document.activeElement).toBe(field)
  })

  test('source and visibility survive resizing after the list updates and visibility sends its event', async () => {
    setViewport({ width: 375, height: 812 })
    const api = phoneApi()
    rendered = await renderApp('?window=last28')
    const list = videoListSection()
    await waitForPhoneList(list)
    const dialog = await openSheet('Filters')
    vi.mocked(track).mockClear()
    api.videos = []
    await chooseSelect(required<HTMLSelectElement>(dialog, 'select'), 'YT_SEARCH')
    expect(list.querySelector('.video-list-phone-row')).toBeNull()
    vi.mocked(track).mockClear()
    await click(required<HTMLInputElement>(dialog, 'input[role="switch"]'))
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'visibility_changed', visibility: 'all' }],
    ])
    await act(async () => setViewport({ width: 640, height: 800 }))
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(
      list.querySelector<HTMLSelectElement>('.controls select:has(option[value="YT_SEARCH"])')
        ?.value,
    ).toBe('YT_SEARCH')
    expect(switchNamed(list, 'Show unlisted')?.checked).toBe(true)
  })
})
