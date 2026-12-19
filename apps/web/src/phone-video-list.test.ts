// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`). happy-dom lays
// nothing out and evaluates no stylesheet rules, so side-by-side title/figure geometry, overflow
// checks at 375px and 320px, light and dark styling, disclosure expansion layout, and unchanged
// desktop/flag-off table boxes are checked in the headless Chrome walk (`pnpm test:browser`), and
// VoiceOver on iOS is Nick's check.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { pickerApi, type RenderedApp, readerLocale, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

function setViewport(size: { width: number; height: number }): void {
  const happyWindow = window as unknown as {
    happyDOM?: { setViewport: (next: { width: number; height: number }) => void }
  }
  happyWindow.happyDOM?.setViewport(size)
}

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function phoneApi(
  phoneControls: boolean,
  options: { paid?: boolean; revenueConsented?: boolean } = {},
) {
  const { paid = true, revenueConsented = true } = options
  const api = pickerApi(true, {
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
  })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: phoneControls },
  }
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

async function chooseSelect(select: HTMLSelectElement, value: string): Promise<void> {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click()
  })
  await settle()
}

describe('phone video list rows behind release_phone_controls (stillstats#573)', () => {
  test.each([
    [375, 812],
    [320, 568],
  ])(
    'at %d x %d with release_phone_controls on, renders rows with title, sorted figure, date and impressions, and Sort by changes sort and direction with existing events only',
    async (width, height) => {
      readerLocale('en-GB')
      setViewport({ width, height })
      phoneApi(true)
      rendered = await renderApp('?window=last28')

      const list = videoListSection()
      expect(list.querySelector('table')).toBeNull()
      const rows = list.querySelectorAll<HTMLLIElement>('.video-list-phone-row')
      expect(rows.length).toBeGreaterThan(0)

      const sortSelect = sortBySelectIn(list)
      expect(sortSelect).not.toBeNull()
      expect(sortSelect?.value).toBe('-publishedAt')
      expect(sortSelect?.selectedOptions[0]?.text).toBe('Published, newest first')

      const firstTitle = rows[0]
        ?.querySelector<HTMLAnchorElement>('.video-list-phone-title')
        ?.textContent?.trim()
      expect(firstTitle).toBeTruthy()
      expect(
        rows[0]?.querySelector('.video-list-phone-sort-figure')?.textContent?.trim(),
      ).toBeTruthy()
      expect(rows[0]?.querySelector('.video-list-phone-meta')?.textContent).toContain('Impressions')

      vi.mocked(track).mockClear()
      if (!sortSelect) throw new Error('Expected Sort by select')
      await chooseSelect(sortSelect, '-engagedViews')

      expect(rendered.address()).toContain('sort=-engagedViews')
      expect(sortBySelectIn(list)?.value).toBe('-engagedViews')
      expect(liveSortNoticeIn(list)).toBe('Engaged views, highest first')
      expect(track).toHaveBeenCalledTimes(1)
      expect(track).toHaveBeenCalledWith({ name: 'video_sort_changed', sort: '-engagedViews' })

      vi.mocked(track).mockClear()
      await chooseSelect(sortBySelectIn(list) as HTMLSelectElement, 'engagedViews')

      expect(rendered.address()).toContain('sort=engagedViews')
      expect(liveSortNoticeIn(list)).toBe('Engaged views, lowest first')
      expect(track).toHaveBeenCalledTimes(1)
      expect(track).toHaveBeenCalledWith({ name: 'video_sort_changed', sort: 'engagedViews' })
    },
  )

  test('a row disclosure is named by the video title, expands and collapses remaining figures without sending events, and Escape returns focus to the disclosure', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28&sort=-engagedViews')
    vi.mocked(track).mockClear()

    const list = videoListSection()
    const firstRow = list.querySelector<HTMLLIElement>('.video-list-phone-row')
    if (!firstRow) throw new Error('Expected phone video row')
    const title =
      firstRow.querySelector<HTMLAnchorElement>('.video-list-phone-title')?.textContent?.trim() ??
      ''
    const disclosure = firstRow.querySelector<HTMLButtonElement>(
      'button.video-list-phone-disclosure',
    )
    if (!disclosure) throw new Error('Expected disclosure button')

    expect(disclosure.getAttribute('aria-label')).toBe(`More figures for ${title}`)
    expect(disclosure.getAttribute('aria-expanded')).toBe('false')
    expect(firstRow.querySelector('.video-list-phone-details')).toBeNull()

    await act(async () => {
      disclosure.focus()
    })
    await click(disclosure)

    expect(disclosure.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(disclosure)
    const detailsId = disclosure.getAttribute('aria-controls')
    expect(detailsId).toBeTruthy()
    const details = detailsId ? document.getElementById(detailsId) : null
    expect(details).not.toBeNull()
    expect(details?.textContent).toContain('CTR')
    expect(details?.textContent).toContain('Subscribers gained')
    expect(track).not.toHaveBeenCalled()

    // Pressing Escape inside the expanded details collapses and returns focus to the disclosure.
    const infoInside = details?.querySelector<HTMLButtonElement>('button')
    await act(async () => {
      ;(infoInside ?? disclosure).focus()
      ;(details as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      )
    })

    expect(disclosure.getAttribute('aria-expanded')).toBe('false')
    expect(firstRow.querySelector('.video-list-phone-details')).toBeNull()
    expect(document.activeElement).toBe(disclosure)
    expect(track).not.toHaveBeenCalled()
  })

  test('hiding the active sort column returns to newest first with a spoken notice, as today', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    const api = phoneApi(true)
    api.preferences = { ...api.preferences, watchTimeColumn: true }
    rendered = await renderApp('?window=last28&sort=-estimatedMinutesWatched&page=2')

    const list = videoListSection()
    expect(sortBySelectIn(list)?.value).toBe('-estimatedMinutesWatched')

    const watchHoursSwitch = switchNamed(list, 'Watch hours')
    if (!watchHoursSwitch) throw new Error('Expected Watch hours switch')
    await click(watchHoursSwitch)

    expect(rendered.address()).not.toContain('sort=-estimatedMinutesWatched')
    expect(rendered.address()).not.toContain('page=2')
    expect(sortBySelectIn(list)?.value).toBe('-publishedAt')
    expect(liveSortNoticeIn(list)).toBe('Published, newest first')
  })

  test('sort, page and filters survive a resize across 40rem in both directions, and sort focus transfers cleanly', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp(
      '?window=last28&sort=-engagedViews&page=2&trafficSource=YT_SEARCH&minImpressions=500&format=video',
    )

    const list = videoListSection()
    const sortSelect = sortBySelectIn(list)
    if (!sortSelect) throw new Error('Expected Sort by select at 375px')
    expect(sortSelect.value).toBe('-engagedViews')

    await act(async () => {
      sortSelect.focus()
    })
    expect(document.activeElement).toBe(sortSelect)

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    await settle()

    expect(list.querySelector('table')).not.toBeNull()
    expect(sortBySelectIn(list)).toBeNull()
    expect(rendered.address()).toContain('sort=-engagedViews')
    expect(rendered.address()).toContain('page=2')
    expect(rendered.address()).toContain('trafficSource=YT_SEARCH')
    expect(rendered.address()).toContain('minImpressions=500')
    expect(rendered.address()).toContain('format=video')

    const activeHeadingButton = list.querySelector<HTMLButtonElement>(
      'th[aria-sort="descending"] button.sortable-heading',
    )
    expect(activeHeadingButton).not.toBeNull()
    expect(document.activeElement).toBe(activeHeadingButton)

    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })
    await settle()

    expect(list.querySelector('table')).toBeNull()
    const restoredSelect = sortBySelectIn(list)
    expect(restoredSelect?.value).toBe('-engagedViews')
    expect(document.activeElement).toBe(restoredSelect)
    expect(rendered.address()).toContain('sort=-engagedViews')
    expect(rendered.address()).toContain('page=2')
    expect(rendered.address()).toContain('trafficSource=YT_SEARCH')
    expect(rendered.address()).toContain('minImpressions=500')
    expect(rendered.address()).toContain('format=video')
  })

  test('release_phone_controls applies below 40rem alone and leaves 40rem up and flag-off unchanged', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')
    expect(videoListSection().querySelector('table')).toBeNull()
    expect(sortBySelectIn(videoListSection())).not.toBeNull()
    expect(videoListSection().querySelector('.video-list-phone-rows')).not.toBeNull()
    rendered.unmount()
    rendered = null

    for (const [flagOn, size] of [
      [true, { width: 640, height: 900 }],
      [true, { width: 720, height: 450 }],
      [true, { width: 1440, height: 900 }],
      [false, { width: 320, height: 568 }],
      [false, { width: 375, height: 812 }],
      [false, { width: 1440, height: 900 }],
    ] as const) {
      setViewport(size)
      phoneApi(flagOn)
      rendered = await renderApp('?window=last28')

      const list = videoListSection()
      expect(list.querySelector('table')).not.toBeNull()
      expect(sortBySelectIn(list)).toBeNull()
      expect(list.querySelector('.video-list-phone-rows')).toBeNull()

      rendered.unmount()
      rendered = null
    }
  })

  test('a pager link moves focus to the phone rows list with its page caption', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')

    const list = videoListSection()
    const nextLink = [...list.querySelectorAll<HTMLAnchorElement>('.video-list-pager a')].find(
      (link) => link.textContent?.trim() === 'Next page',
    )
    if (!nextLink) throw new Error('Expected Next page link')
    await click(nextLink)

    expect(rendered.address()).toContain('page=2')
    const phoneList = list.querySelector<HTMLUListElement>('.video-list-phone-rows')
    expect(phoneList).not.toBeNull()
    expect(phoneList?.getAttribute('aria-label')).toBe('Videos, page 2 of 3')
    expect(document.activeElement).toBe(phoneList)
  })

  test('changing Sort by to Impressions sends video_sort_changed and repackaging_view_opened once, matching desktop', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true, { paid: true })
    rendered = await renderApp('?window=last28')
    vi.mocked(track).mockClear()

    const sortSelect = sortBySelectIn(videoListSection())
    if (!sortSelect) throw new Error('Expected Sort by select')
    await chooseSelect(sortSelect, '-impressions')

    expect(track).toHaveBeenCalledWith({ name: 'video_sort_changed', sort: '-impressions' })
    expect(track).toHaveBeenCalledWith({ name: 'repackaging_view_opened', sort: '-impressions' })
    expect(track).toHaveBeenCalledTimes(2)
  })
})
