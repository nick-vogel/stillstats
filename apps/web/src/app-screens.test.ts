// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import type { ListedChannel, Preferences, VideoRow } from '@creator-analytics/api-types'
import { act } from 'react'
import { describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  accessibleNameOf,
  alertOf,
  anotherChannel,
  bannerIn,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  choose,
  chooseFormat,
  click,
  clickLeftToTheBrowser,
  comboboxesNamed,
  comparedVideos,
  currentSidebarLinks,
  entitlementsOf,
  forgetRendered,
  formatGroup,
  holdBoth,
  linkLabelled,
  linkNamed,
  menuItemNamed,
  menuNavIn,
  modifiedClick,
  navNamesIn,
  openMenuFrom,
  openMenuPanel,
  pickBoxOf,
  pickInSidebar,
  pressToActivate,
  radioNamed,
  radiosIn,
  render,
  savePreferences,
  savesSince,
  selectNamed,
  setAppHooks,
  setViewport,
  sidebarIn,
  sidebarLink,
  sidebarNavIn,
  sidebarPickersIn,
  storedCurveOf,
  subscribedToOneBlock,
  toastText,
  topHeadingIn,
} from './app-test-kit.ts'
import { audienceHeading, noNumbersText } from './audience.ts'
import {
  blocksChangedText,
  changeOpenText,
  keepBeforeAddText,
  lastBlockRefusedText,
  lastBlockText,
  lastPaidBlockText,
  paymentDeclinedText,
  previewExpiredText,
  removalRefusalTexts,
  subscriptionEndedText,
  subscriptionInactiveText,
} from './block-refusals.ts'
import {
  cancelRemovalText,
  confirmRemovalText,
  keepBlockText,
  losesProTextOf,
  pendingRemovalTextOf,
  removeBlockText,
} from './block-removal.ts'
import { formatFilterOptions } from './controls-bar.ts'
import {
  dateRangeTriggerIn,
  type FakeApi,
  fakeBlockPreviewOf,
  fakeChannel,
  fakeCheckoutUrl,
  fakePeriodEnd,
  fakePurgeDate,
  fakeVideo,
  installFakeApi,
  pickerWindowsIn,
  settle,
} from './fake-api.ts'
import { failedSaveNotice } from './preferences.ts'
import {
  addBlockQuestionOf,
  grantedBlocksTextOf,
  pickChannelText,
  proPurgeTextOf,
  proSlotsTextOf,
  slotsFullText,
  unpickChannelText,
} from './pro-section.ts'
import { notProcessedText } from './processing.ts'
import { comparisonText, pickerText } from './retention-comparison.ts'
import {
  channelTierTexts,
  currencySavedNotice,
  noFreeSlotText,
  proHeading,
  unpickWarning,
} from './settings.ts'
import {
  audienceLinkText,
  retentionLinkText,
  videosLinkText,
  whatsNewLinkText,
  yearReportLinkText,
} from './sidebar.ts'
import {
  addBlockText,
  blockAddedTextOf,
  blockKeptText,
  blockRemovedTextOf,
  manageSubscriptionText,
  subscribeTexts,
} from './subscribe.ts'
import { supportHeading, supportLinkText, supportThanksText } from './support.ts'
import { averageViewedColumn } from './video-list.ts'
import {
  bannerCloseLabel,
  bannerLinkText,
  bannerText,
  screenLinkText,
  whatsNewHeading,
} from './whats-new.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

describe('the sidebar', () => {
  const query = `?channel=${fakeChannel.id}&window=last90&sort=views&format=short&page=2`

  test("each link keeps the address's query, followed from the channel screen and back", async () => {
    const api = installFakeApi()
    api.pageCount = 3
    const shown = await render(query)
    const { container } = shown

    expect(sidebarLink(container, videosLinkText).getAttribute('href')).toBe(`/${query}`)
    expect(sidebarLink(container, audienceLinkText).getAttribute('href')).toBe(`/audience${query}`)

    await click(sidebarLink(container, audienceLinkText))
    expect(shown.address()).toBe(`audience${query}`)

    await click(sidebarLink(container, videosLinkText))
    expect(shown.address()).toBe(query)
  })

  // creator-analytics#452 added the video's page, whose two steppers are navs of their own.
  test.each<{
    screen: string
    address: string
    setUp: (api: FakeApi) => void
    stepperNames: string[]
  }>([
    {
      screen: 'the channel screen',
      address: query,
      setUp: (api) => {
        api.pageCount = 3
      },
      stepperNames: [],
    },
    {
      screen: "a video's page",
      address: 'videos/video-2',
      // video-2 in the middle of the list's one page, so both steppers show with both links.
      setUp: (api) => {
        api.videos = [
          fakeVideo,
          { ...fakeVideo, id: 'video-2', title: 'Another video' },
          { ...fakeVideo, id: 'video-3', title: 'A third video' },
        ]
      },
      stepperNames: ['Videos, top of page', 'Videos, bottom of page'],
    },
  ])(
    'on $screen, beside another nav, every nav has a name of its own',
    async ({ address, setUp, stepperNames }) => {
      setUp(installFakeApi())
      const { container } = await render(address)
      const names = navNamesIn(container)
      const steppers = [...container.querySelectorAll('nav.video-stepper')]

      expect(sidebarIn(container)).not.toBeNull()
      expect(steppers.map((nav) => nav.getAttribute('aria-label'))).toEqual(stepperNames)
      expect(names.length).toBeGreaterThan(1)
      expect(names.filter((name) => name === '')).toEqual([])
      expect(new Set(names).size).toBe(names.length)
    },
  )

  test.each(['first7', 'lifetime'])(
    'from the window %o, "Audience" opens the last 28 days, and "Videos" returns to the window (creator-analytics#1049)',
    async (window) => {
      installFakeApi()
      const shown = await render(`?window=${window}`)

      await click(sidebarLink(shown.container, audienceLinkText))

      expect(shown.address()).toBe(`audience?listWindow=${window}`)

      await click(sidebarLink(shown.container, videosLinkText))

      expect(shown.address()).toBe(`?window=${window}`)
    },
  )

  test('is hidden behind a consent screen, with the rest of the signed-in view', async () => {
    installFakeApi()
    const { container } = await render('settings')

    await click(buttonNamed(container, 'Connect a channel'))

    expect(sidebarIn(container)?.closest('[hidden]')).toBeTruthy()
  })

  test('does not show on the signed-out screen', async () => {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)

    await click(menuItemNamed('Sign out'))

    expect(sidebarIn(container)).toBeNull()
  })
})

/**
 * Each highlight on the "What's new" screen as its title, its description's HTML, and each link
 * in it as its text and its href, in the order the screen lists them.
 */
function highlightsIn(container: HTMLElement) {
  return [...container.querySelectorAll('.whats-new-item')].map((item) => ({
    title: item.querySelector('h2')?.textContent,
    description: item.querySelector('.whats-new-description')?.innerHTML.trim(),
    links: [...item.querySelectorAll('a')].map((link) => [
      link.textContent,
      link.getAttribute('href'),
    ]),
  }))
}

// The highlights are the web app's fixtures (apps/web/test/fixtures/), which the root
// vitest.config.ts builds into `virtual:highlights` and `virtual:newest-highlight`: 2026.11.9 lists
// one with a screen, and 2026.11.2 one with none.
describe('the "What\'s new" screen (creator-analytics#577)', () => {
  test("from 48rem, the sidebar's link after Audience, Retention and the Year report opens it, keeping the query", async () => {
    installFakeApi()
    const shown = await render('?window=last90')
    const { container } = shown

    expect(
      [...(sidebarNavIn(container)?.querySelectorAll('a') ?? [])].map((each) => each.textContent),
    ).toEqual([
      videosLinkText,
      audienceLinkText,
      retentionLinkText,
      yearReportLinkText,
      whatsNewLinkText,
      'Thumbnail preview',
      'Get more views',
    ])
    expect(sidebarLink(container, whatsNewLinkText).getAttribute('href')).toBe(
      '/whats-new?window=last90',
    )

    await click(sidebarLink(container, whatsNewLinkText))

    expect(shown.address()).toBe('whats-new?window=last90')
    expect(topHeadingIn(container)).toBe(whatsNewHeading)
    expect(currentSidebarLinks(container)).toEqual([whatsNewLinkText])
  })

  test("below 48rem, the header's Menu holds it after Audience, Retention and the Year report, and it opens the screen (creator-analytics#891)", async () => {
    setViewport({ width: 375, height: 812 })
    try {
      installFakeApi()
      const shown = await render()
      const nav = menuNavIn(await openMenuPanel(shown.container))

      expect([...nav.querySelectorAll('a')].map((each) => each.textContent).slice(0, 5)).toEqual([
        videosLinkText,
        audienceLinkText,
        retentionLinkText,
        yearReportLinkText,
        whatsNewLinkText,
      ])

      await click(linkNamed(nav, whatsNewLinkText))

      expect(shown.address()).toBe('whats-new')
      expect(topHeadingIn(shown.container)).toBe(whatsNewHeading)
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test('lists every highlight in the build newest first, each with its title, its description, a link to its release page, and a link to its screen only when it has one', async () => {
    installFakeApi()
    const { container } = await render('whats-new')

    expect(highlightsIn(container)).toEqual([
      {
        title: 'Audience in the sidebar',
        description:
          '<p>Open the <strong>Audience</strong> screen from the sidebar on any channel screen.</p>',
        links: [
          ['Stillstats 2026.11.9', '/releases/2026.11.9'],
          [screenLinkText, '/audience'],
        ],
      },
      {
        title: 'A page for every release',
        description: '<p>Read what changed in each release on its own page.</p>',
        links: [['Stillstats 2026.11.2', '/releases/2026.11.2']],
      },
    ])
  })

  test("a highlight's screen link opens that screen in place, on the channel on view", async () => {
    installFakeApi()
    const shown = await render(`whats-new?channel=${fakeChannel.id}&window=last90`)
    const [item] = shown.container.querySelectorAll<HTMLElement>('.whats-new-item')
    if (!item) throw new Error('No highlight')
    const link = linkNamed(item, screenLinkText)

    expect(link.getAttribute('href')).toBe(`/audience?channel=${fakeChannel.id}`)

    await click(link)

    expect(shown.address()).toBe(`audience?channel=${fakeChannel.id}`)
    expect(topHeadingIn(shown.container)).toBe(audienceHeading)
  })

  test("a click on the sidebar's link sends whats_new_opened once, from the sidebar, with no account ID", async () => {
    installFakeApi()
    const { container } = await render()
    vi.mocked(track).mockClear()

    await click(sidebarLink(container, whatsNewLinkText))

    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'whats_new_opened', from: 'sidebar' }]])
  })

  test("below 48rem, a click on the header's Menu link sends whats_new_opened once, from the sidebar, with no account ID (creator-analytics#891)", async () => {
    setViewport({ width: 375, height: 812 })
    try {
      installFakeApi()
      const { container } = await render()
      const panel = await openMenuPanel(container)
      vi.mocked(track).mockClear()

      await click(linkNamed(panel, whatsNewLinkText))

      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'whats_new_opened', from: 'sidebar' }]])
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test("a click on the sidebar's link while the screen is on view sends nothing", async () => {
    installFakeApi()
    const { container } = await render('whats-new')
    vi.mocked(track).mockClear()

    await click(sidebarLink(container, whatsNewLinkText))

    expect(vi.mocked(track).mock.calls).toEqual([])
  })
})

function shownBannerIn(container: HTMLElement): HTMLElement {
  const banner = bannerIn(container)
  if (!banner) throw new Error('No banner on view')
  return banner
}

/**
 * A creator whose account is older than every fixture release, with the marker saved, or none.
 * The fixtures' newest highlighted release is 2026.11.9; 2026.11.9.1 comes after it that day and
 * lists no highlight.
 */
function installOlderAccount(preferences: Preferences = {}): FakeApi {
  const api = installFakeApi(preferences)
  api.me = { ...api.me, createdAt: '2026-11-01T08:00:00.000Z' }
  return api
}

// The highlights are the web app's fixtures, as for the screen: 2026.11.2 and 2026.11.9 each list
// one, and 2026.11.9.1, a second release on 2026-11-09, lists none.
describe('the "What\'s new" banner (creator-analytics#580)', () => {
  test.each([
    ['no marker', {}],
    ['a marker older than the newest highlighted release', { whatsNewMarker: '2026.11.2' }],
  ])('shows one line, a link to "What\'s new" and a close button with %s', async (_, saved) => {
    installOlderAccount(saved)
    const { container } = await render()

    const banner = shownBannerIn(container)
    expect(banner.textContent).toBe(`${bannerText} ${bannerLinkText}`)
    expect(banner.querySelectorAll('p')).toHaveLength(1)
    expect(linkNamed(banner, bannerLinkText).getAttribute('href')).toBe('/whats-new')
    expect(buttonLabelled(banner, bannerCloseLabel).type).toBe('button')
  })

  test('holds its link before its close button', async () => {
    installOlderAccount()
    const { container } = await render()

    const banner = shownBannerIn(container)
    expect(
      [...banner.querySelectorAll('a, button')].map(
        (each) => each.getAttribute('aria-label') ?? each.textContent,
      ),
    ).toEqual([bannerLinkText, bannerCloseLabel])
  })

  test('shows above the screen content', async () => {
    installOlderAccount()
    const { container } = await render()

    const screen = container.querySelector('.signed-in-screen')
    expect(screen?.firstElementChild).toBe(shownBannerIn(container))
  })

  test('shows for a creator with no channel too', async () => {
    const api = installOlderAccount()
    api.channels = []
    const { container } = await render()

    expect(bannerIn(container)).not.toBeNull()
  })

  test('is absent for an account created on the day of the newest highlighted release', async () => {
    const api = installFakeApi()
    api.me = { ...api.me, createdAt: '2026-11-09T06:00:00.000Z' }
    const { container } = await render()

    expect(bannerIn(container)).toBeNull()
  })

  // The open's marker save fails, so the old marker comes back: a successful save would hide the
  // banner by the marker alone, whatever the screen.
  test('is absent on the "What\'s new" screen, with its marker save failed, which is not sent again while the screen stays on view', async () => {
    const api = installOlderAccount()
    api.failNext(savePreferences)
    const { container } = await render('whats-new')
    await settle()

    expect(savesSince(api, 0)).toEqual([{ whatsNewMarker: '2026.11.9' }])
    expect(toastText()).toBe(failedSaveNotice)
    expect(bannerIn(container)).toBeNull()
  })

  test('is absent until the preferences read lands', async () => {
    const api = installOlderAccount({ whatsNewMarker: '2026.11.9' })
    const reads = holdBoth(api, 'GET /api/me/preferences')
    const { container } = await render()

    expect(bannerIn(container)).toBeNull()
    await act(async () => reads.release())
    await settle()

    expect(bannerIn(container)).toBeNull()
  })

  test('its close saves the marker at the newest highlighted release once, hides it, and sends whats_new_banner_closed once', async () => {
    const api = installOlderAccount()
    const { container } = await render()
    const before = api.requests.length
    vi.mocked(track).mockClear()

    await click(buttonLabelled(shownBannerIn(container), bannerCloseLabel))

    expect(savesSince(api, before)).toEqual([{ whatsNewMarker: '2026.11.9' }])
    expect(bannerIn(container)).toBeNull()
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'whats_new_banner_closed' }]])
  })

  test('its link opens "What\'s new" in place, saves the marker once, and sends whats_new_opened once, from the banner', async () => {
    const api = installOlderAccount()
    const shown = await render('?window=last90')
    const before = api.requests.length
    vi.mocked(track).mockClear()

    await click(linkNamed(shownBannerIn(shown.container), bannerLinkText))

    expect(shown.address()).toBe('whats-new?window=last90')
    expect(topHeadingIn(shown.container)).toBe(whatsNewHeading)
    expect(savesSince(api, before)).toEqual([{ whatsNewMarker: '2026.11.9' }])
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'whats_new_opened', from: 'banner' }]])
  })

  test('is gone after "What\'s new" opens from the sidebar, which saves the marker once', async () => {
    const api = installOlderAccount()
    const shown = await render()
    const before = api.requests.length

    await click(sidebarLink(shown.container, whatsNewLinkText))
    await click(sidebarLink(shown.container, videosLinkText))

    expect(savesSince(api, before)).toEqual([{ whatsNewMarker: '2026.11.9' }])
    expect(bannerIn(shown.container)).toBeNull()
  })

  test('an address that opens "What\'s new" saves the marker once', async () => {
    const api = installOlderAccount()
    await render('whats-new')

    expect(savesSince(api, 0)).toEqual([{ whatsNewMarker: '2026.11.9' }])
  })

  test('an open of "What\'s new" saves nothing with the marker already there', async () => {
    const api = installOlderAccount({ whatsNewMarker: '2026.11.9' })
    await render('whats-new')

    expect(savesSince(api, 0)).toEqual([])
  })

  test('comes back after "Reset preferences"', async () => {
    installOlderAccount({ whatsNewMarker: '2026.11.9' })
    const { container } = await render('settings')
    expect(bannerIn(container)).toBeNull()

    await click(buttonNamed(container, 'Reset preferences'))

    expect(bannerIn(container)).not.toBeNull()
  })

  test('a failed save of its close brings it back', async () => {
    const api = installOlderAccount()
    const { container } = await render()
    const held = api.hold(savePreferences)

    await click(buttonLabelled(shownBannerIn(container), bannerCloseLabel))
    expect(bannerIn(container)).toBeNull()
    await act(async () => held.fail())
    await settle()

    expect(bannerIn(container)).not.toBeNull()
  })
})

describe('a modified click on an in-place link', () => {
  const steppedThrough = [
    fakeVideo,
    { ...fakeVideo, id: 'video-2', title: 'Another video' },
    { ...fakeVideo, id: 'video-3', title: 'A third video' },
  ]

  // Each address is one the link would leave, were the click followed in place.
  test.each<{
    link: string
    address: string
    setUp?: (api: FakeApi) => void
    find: (container: HTMLElement) => HTMLAnchorElement
  }>([
    {
      link: 'the wordmark',
      address: 'settings',
      find: (container) => {
        const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
        if (!wordmark) throw new Error('No wordmark')
        return wordmark
      },
    },
    {
      link: "the sidebar's Audience",
      address: '',
      find: (container) => sidebarLink(container, audienceLinkText),
    },
    {
      link: "a list row's title",
      address: '',
      find: (container) => linkNamed(container, fakeVideo.title),
    },
    {
      link: 'Previous page',
      address: '?page=2',
      setUp: (api) => {
        api.pageCount = 3
      },
      find: (container) => linkNamed(container, 'Previous page'),
    },
    {
      link: 'Next page',
      address: '?page=2',
      setUp: (api) => {
        api.pageCount = 3
      },
      find: (container) => linkNamed(container, 'Next page'),
    },
    {
      link: 'Back to videos',
      address: `videos/${fakeVideo.id}`,
      find: (container) => linkNamed(container, 'Back to videos'),
    },
    {
      link: 'a step',
      address: 'videos/video-2',
      setUp: (api) => {
        api.videos = steppedThrough
      },
      find: (container) => linkLabelled(container, 'Older video: A third video'),
    },
    {
      link: 'a publish day top title',
      address: '?window=first1',
      setUp: (api) => {
        api.publishDayTop = [
          {
            id: 'young-video',
            title: 'A young video',
            publishedAt: '2026-10-02T16:00:00.000Z',
            engagedViews: 40,
          },
        ]
      },
      find: (container) => linkNamed(container, 'A young video'),
    },
  ])(
    'a Cmd click on $link leaves the page where it is, and leaves the click to the browser',
    async ({ address, setUp, find }) => {
      const api = installFakeApi()
      setUp?.(api)
      const shown = await render(address)

      const leftToTheBrowser = await modifiedClick(find(shown.container), 'metaKey')

      expect(shown.address()).toBe(address)
      expect(leftToTheBrowser).toBe(true)
    },
  )
})

/** The query of each Audience answer the app read, oldest first. */
function audienceReadsOf(api: FakeApi): URLSearchParams[] {
  return api.requests
    .filter(({ method, path }) => method === 'GET' && path.endsWith('/audience'))
    .map(({ query }) => query)
}

/** The section under `heading`. */
function sectionUnder(container: HTMLElement, heading: string): HTMLElement {
  const section = [...container.querySelectorAll('section')].find(
    (each) => each.querySelector('h2')?.textContent === heading,
  )
  if (!section) throw new Error(`No section under ${heading}`)
  return section
}

/** The name of each bar in the section under `heading`. */
function barNamesUnder(container: HTMLElement, heading: string): (string | null)[] {
  return [...sectionUnder(container, heading).querySelectorAll('.bars li > span:first-child')].map(
    (each) => each.textContent,
  )
}

/** The name of each bar under "Countries (engaged views)". */
function countryNamesIn(container: HTMLElement): (string | null)[] {
  return barNamesUnder(container, 'Countries (engaged views)')
}

describe('the Format control', () => {
  test('is a radio group named Format, each Format a radio named by its text, with one tab stop on the checked one', async () => {
    installFakeApi()
    const { container } = await render()

    const radios = radiosIn(formatGroup(container))
    expect(radios.map((each) => accessibleNameOf(each, true))).toEqual([
      'All',
      'Videos',
      'Shorts',
      'Live',
    ])
    expect(radios.map((each) => each.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ])
    expect(radios.filter((each) => each.tabIndex === 0)).toEqual([radios[0]])
  })

  test('choosing Shorts reads the list for Shorts, shows it, checks Shorts and sends video_format_changed', async () => {
    const api = installFakeApi()
    const shown = await render()
    api.videos = [{ ...fakeVideo, id: 'short-1', title: 'A short' }]
    vi.mocked(track).mockClear()

    await chooseFormat(shown.container, 'Shorts')

    const listReads = api.requests.filter(({ path }) => path.endsWith('/videos'))
    expect(listReads.at(-1)?.query.get('format')).toBe('short')
    expect(new URLSearchParams(shown.address()).get('format')).toBe('short')
    expect(linkNamed(shown.container, 'A short')).toBeTruthy()
    const group = formatGroup(shown.container)
    expect(radioNamed(group, 'Shorts').getAttribute('aria-checked')).toBe('true')
    expect(radioNamed(group, 'All').getAttribute('aria-checked')).toBe('false')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_format_changed', format: 'short' }],
    ])
  })

  test('the right arrow key moves the focus and the choice to the next Format, and sends video_format_changed', async () => {
    const api = installFakeApi()
    const { container } = await render()
    vi.mocked(track).mockClear()

    const all = radioNamed(formatGroup(container), 'All')
    await act(async () => all.focus())
    await act(async () => {
      all.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
    await settle()

    const videos = radioNamed(formatGroup(container), 'Videos')
    expect(container.ownerDocument.activeElement).toBe(videos)
    expect(videos.getAttribute('aria-checked')).toBe('true')
    const listReads = api.requests.filter(({ path }) => path.endsWith('/videos'))
    expect(listReads.at(-1)?.query.get('format')).toBe('video')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_format_changed', format: 'video' }],
    ])
  })
})

function isPicked(box: HTMLElement): boolean {
  return box.getAttribute('aria-checked') === 'true'
}

/** The picker's "Clear all picks" button, or undefined when it shows none. */
function clearPicksIn(container: HTMLElement): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('.comparison-picker button')].find(
    (each) => each.textContent === pickerText.clear,
  )
}

/** The legend's entries, each its title and its read date or why it has no curve. */
function legendIn(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.comparison-legend li')].map(
    (each) => each.textContent ?? '',
  )
}

/** A legend entry of the video titled `title`, with its curve's read date of 2026-11-18. */
function readOn18November(title: string): unknown {
  return expect.stringMatching(new RegExp(`^${title} .*Nov 18, 2026$`))
}

/** The paths and ids of each curves read the app made, oldest first. */
function curvesReadsOf(api: FakeApi): (string | null)[] {
  return api.requests
    .filter(({ path }) => path === `/api/channels/${fakeChannel.id}/retention-curves`)
    .map(({ query }) => query.get('ids'))
}

describe('the retention comparison (creator-analytics#951)', () => {
  test('the sidebar\'s "Retention" link opens it in the lifetime window, current, with its h1, and "Videos" returns to the list\'s window (creator-analytics#1049)', async () => {
    installFakeApi()
    const shown = await render('?window=last90&sort=-averageViewPercentage')

    await click(sidebarLink(shown.container, retentionLinkText))

    expect(shown.address()).toBe(
      'retention?window=lifetime&sort=-averageViewPercentage&listWindow=last90',
    )
    expect(topHeadingIn(shown.container)).toBe(comparisonText.heading)
    expect(currentSidebarLinks(shown.container)).toEqual([retentionLinkText])

    await click(sidebarLink(shown.container, videosLinkText))

    expect(shown.address()).toBe('?window=last90&sort=-averageViewPercentage')
  })

  test('draws the picked curves on one chart, each in the legend with its title and its read date, in pick order, with one slider for the shared hover', async () => {
    const api = installFakeApi()
    const [first, second] = comparedVideos(2) as [VideoRow, VideoRow]
    api.videos = [first, second]
    api.retentionCurves = [storedCurveOf(first, 1), storedCurveOf(second, 0.8)]
    const { container } = await render('retention?window=lifetime&curves=video-2,video-1')

    expect(curvesReadsOf(api)).toEqual(['video-2,video-1'])
    expect(legendIn(container)).toEqual([readOn18November('Video 2'), readOn18November('Video 1')])
    expect(
      [...container.querySelectorAll('.comparison-legend [data-launch-position]')].map((each) =>
        each.getAttribute('data-launch-position'),
      ),
    ).toEqual(['1', '2'])
    expect(container.querySelectorAll('.comparison-chart [role="slider"]')).toHaveLength(1)
    expect([
      isPicked(pickBoxOf(container, 'Video 1')),
      isPicked(pickBoxOf(container, 'Video 2')),
    ]).toEqual([true, true])
  })

  test('a key on the chart shows one card that reads every drawn curve at the same share of the video', async () => {
    const api = installFakeApi()
    const [first, second] = comparedVideos(2) as [VideoRow, VideoRow]
    api.videos = [first, second]
    api.retentionCurves = [storedCurveOf(first, 1), storedCurveOf(second, 0.8)]
    const { container } = await render('retention?window=lifetime&curves=video-1,video-2')
    const plot = container.querySelector<HTMLElement>('.comparison-chart [role="slider"]')
    if (!plot) throw new Error('No comparison plot')

    await act(async () => plot.focus())
    await act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    })

    // The slider's value is the card's title, the share of the video; its live region reads a row
    // per drawn curve.
    expect(plot.getAttribute('aria-valuetext')).toBe('100%')
    expect(
      container.querySelector('.comparison-chart p.visually-hidden[aria-live="polite"] > span')
        ?.textContent,
    ).toBe('Video 1 25%, Video 2 20%')
  })

  test('a picked video with no curve says so in its legend entry, with no colour', async () => {
    const api = installFakeApi()
    const [first, second] = comparedVideos(2) as [VideoRow, VideoRow]
    api.videos = [first, second]
    api.retentionCurves = [storedCurveOf(first, 1), { ...storedCurveOf(second, 1), points: [] }]
    const { container } = await render('retention?window=lifetime&curves=video-1,video-2')

    expect(legendIn(container)).toEqual([
      readOn18November('Video 1'),
      `Video 2 ${comparisonText.noCurve}`,
    ])
    expect(container.querySelectorAll('.comparison-legend [data-launch-position]')).toHaveLength(1)
  })

  test('a pick in the address the channel no longer holds is dropped from it, and the rest are drawn', async () => {
    const api = installFakeApi()
    const [first, second] = comparedVideos(2) as [VideoRow, VideoRow]
    api.videos = [first, second]
    api.retentionCurves = [storedCurveOf(first, 1), storedCurveOf(second, 0.8)]
    const shown = await render('retention?window=lifetime&curves=video-1,gone,video-2')

    expect(shown.address()).toBe('retention?window=lifetime&curves=video-1,video-2')
    expect(legendIn(shown.container)).toEqual([
      readOn18November('Video 1'),
      readOn18November('Video 2'),
    ])
    expect(shown.container.querySelector('.comparison-chart-section [role="alert"]')).toBeNull()
  })

  test('on open with no pick, reads the curves with no id, lists the videos over their lifetime, and asks for a pick', async () => {
    const api = installFakeApi()
    const { container } = await render('retention?window=lifetime')

    expect(curvesReadsOf(api)).toEqual([null])
    const lists = api.requests.filter(
      ({ path }) => path === `/api/channels/${fakeChannel.id}/videos`,
    )
    expect(lists.map(({ query }) => [query.get('window'), query.get('sort')])).toEqual([
      ['lifetime', '-publishedAt'],
    ])
    expect(container.querySelector('.comparison-chart-section')?.textContent).toContain(
      comparisonText.empty,
    )
  })

  test('a pick adds the video to the address and reads its curve; a second pick reads both, in pick order; clearing one reads the rest', async () => {
    const api = installFakeApi()
    api.videos = comparedVideos(3)
    const shown = await render('retention?window=lifetime')

    await click(pickBoxOf(shown.container, 'Video 3'))
    await click(pickBoxOf(shown.container, 'Video 1'))
    expect(shown.address()).toBe('retention?window=lifetime&curves=video-3,video-1')
    await click(pickBoxOf(shown.container, 'Video 3'))

    expect(shown.address()).toBe('retention?window=lifetime&curves=video-1')
    expect(curvesReadsOf(api)).toEqual([null, 'video-3', 'video-3,video-1', 'video-1'])
  })

  test('with 5 picked, a sixth pick box is disabled and the limit sentence names the limit', async () => {
    const api = installFakeApi()
    api.videos = comparedVideos(6)
    const { container } = await render(
      'retention?window=lifetime&curves=video-1,video-2,video-3,video-4,video-5',
    )
    const sixth = pickBoxOf(container, 'Video 6')
    const limit = document.getElementById(sixth.getAttribute('aria-describedby') ?? '')

    expect(sixth.disabled).toBe(true)
    expect(limit?.textContent).toBe(comparisonText.limit)
    expect(limit && getComputedStyle(limit).visibility).not.toBe('hidden')
    expect(pickBoxOf(container, 'Video 5').disabled).toBe(false)
  })

  test('with 4 picked, no box is disabled and the limit sentence is hidden in its place (creator-analytics#1049)', async () => {
    const api = installFakeApi()
    api.videos = comparedVideos(6)
    const { container } = await render(
      'retention?window=lifetime&curves=video-1,video-2,video-3,video-4',
    )
    const limit = container.querySelector('.comparison-limit')

    expect(pickBoxOf(container, 'Video 6').disabled).toBe(false)
    expect(limit && getComputedStyle(limit).visibility).toBe('hidden')
  })

  test('shows the backfill note while the refresh has uploads to read, and none once it has read them all', async () => {
    const api = installFakeApi()
    api.retentionUnread = 12
    const filling = await render('retention?window=lifetime')
    expect(filling.container.querySelector('.comparison-note')?.textContent).toMatch(/\b12\b/)
    filling.unmount()
    forgetRendered()

    api.retentionUnread = 0
    const filled = await render('retention?window=lifetime')
    expect(filled.container.querySelector('.comparison-note')).toBeNull()
  })

  test("a free channel's page shows the refusal once, in the chart's place, and lists no video", async () => {
    const api = installFakeApi()
    api.retentionRefusal = { error: 'sort_without_history' }
    const { container } = await render('retention?window=lifetime')

    expect(
      [...container.querySelectorAll('[role="alert"]')].map((each) => each.textContent),
    ).toEqual([comparisonText.refused])
    expect(container.querySelector('.comparison-chart-section [role="alert"]')).not.toBeNull()
    expect(container.querySelector('.comparison-chart')).toBeNull()
    expect(container.querySelectorAll('.comparison-videos li')).toHaveLength(0)
  })

  test('sends retention_curves_compared with the count when a pick draws a second curve, not on the first, and not on a load from the address', async () => {
    const api = installFakeApi()
    const videos = comparedVideos(3)
    api.videos = videos
    api.retentionCurves = videos.map((video) => storedCurveOf(video, 1))
    const shown = await render('retention?window=lifetime&curves=video-1,video-2')
    const compared = () =>
      vi
        .mocked(track)
        .mock.calls.map(([event]) => event)
        .filter(({ name }) => name === 'retention_curves_compared')

    // The load from the address drew 2 curves, and sent nothing.
    expect(compared()).toEqual([])
    await click(pickBoxOf(shown.container, 'Video 2'))
    expect(compared()).toEqual([])
    await click(pickBoxOf(shown.container, 'Video 3'))
    expect(compared()).toEqual([{ name: 'retention_curves_compared', count: 2 }])
    await click(pickBoxOf(shown.container, 'Video 2'))

    expect(compared()).toEqual([
      { name: 'retention_curves_compared', count: 2 },
      { name: 'retention_curves_compared', count: 3 },
    ])
  })

  test("the format and sort change the picker's list from its first page and keep the picks", async () => {
    const api = installFakeApi()
    api.videos = comparedVideos(2)
    const shown = await render('retention?window=lifetime&page=2&curves=video-1')

    await chooseFormat(shown.container, 'Shorts')
    await choose(shown.container, comparisonText.sort, 'averageViewPercentage')

    expect(shown.address()).toBe(
      'retention?window=lifetime&sort=averageViewPercentage&format=short&curves=video-1',
    )
    const last = api.requests
      .filter(({ path }) => path === `/api/channels/${fakeChannel.id}/videos`)
      .at(-1)
    expect([last?.query.get('sort'), last?.query.get('format'), last?.query.get('page')]).toEqual([
      'averageViewPercentage',
      'short',
      '1',
    ])
  })

  test('a video YouTube has not processed yet says so in the picker, in place of its average viewed', async () => {
    const api = installFakeApi()
    const [processed, fresh] = comparedVideos(2) as [VideoRow, VideoRow]
    api.videos = [processed, { ...fresh, averageViewPercentage: 0, awaitingProcessing: true }]
    const { container } = await render('retention?window=lifetime')

    const rowOf = (title: string) => pickBoxOf(container, title).labels?.[0]?.textContent ?? ''
    expect(rowOf('Video 1')).toContain(
      `${averageViewedColumn.label} ${averageViewedColumn.textOf(processed)}`,
    )
    expect(rowOf('Video 2')).toContain(notProcessedText)
    expect(rowOf('Video 2')).not.toContain(averageViewedColumn.label)
  })

  test('a format with no video the chart can draw says Stillstats has read none, with no empty list', async () => {
    const api = installFakeApi()
    api.videos = []
    api.pageCount = 0
    const { container } = await render('retention?window=lifetime&format=live')

    const picker = container.querySelector('.comparison-picker')
    expect(picker?.querySelector('.comparison-videos')).toBeNull()
    expect(picker?.textContent).toContain(pickerText.noDrawable)
  })

  test('a page past the last moves to the last, replacing the address and keeping the picks', async () => {
    const api = installFakeApi()
    api.videos = comparedVideos(2)
    api.pageCount = 2
    const push = vi.spyOn(window.history, 'pushState')
    try {
      const shown = await render('retention?window=lifetime&page=5&curves=video-1')

      expect(shown.address()).toBe('retention?window=lifetime&page=2&curves=video-1')
      expect(push).not.toHaveBeenCalled()
      const pages = api.requests
        .filter(({ path }) => path === `/api/channels/${fakeChannel.id}/videos`)
        .map(({ query }) => query.get('page'))
      expect(pages).toEqual(['5', '2'])
      expect(
        shown.container.querySelector('.comparison-picker .video-list-pager-place')?.textContent,
      ).toBe('Page 2 of 2')
    } finally {
      push.mockRestore()
    }
  })

  test('the picker reads only the videos with a stored curve to draw, on open and after a control changes', async () => {
    const api = installFakeApi()
    const shown = await render('retention?window=lifetime')

    await chooseFormat(shown.container, 'Shorts')

    const lists = api.requests.filter(
      ({ path }) => path === `/api/channels/${fakeChannel.id}/videos`,
    )
    expect(lists.map(({ query }) => query.get('withRetentionCurve'))).toEqual(['true', 'true'])
  })

  test('"Clear all picks" clears every pick, one off the picker\'s page too, reads the curves with none, and stays in place, disabled (creator-analytics#1049)', async () => {
    const api = installFakeApi()
    const [first, second, offPage] = comparedVideos(3) as [VideoRow, VideoRow, VideoRow]
    api.videos = [first, second]
    api.retentionCurves = [storedCurveOf(offPage, 1)]
    api.pageCount = 2
    const shown = await render('retention?window=lifetime&page=2&curves=video-3,video-1')
    const clear = clearPicksIn(shown.container)
    if (!clear) throw new Error('No "Clear all picks" button')

    await click(clear)

    expect(shown.address()).toBe('retention?window=lifetime&page=2')
    expect(curvesReadsOf(api).at(-1)).toBeNull()
    expect(isPicked(pickBoxOf(shown.container, 'Video 1'))).toBe(false)
    expect(clearPicksIn(shown.container)?.disabled).toBe(true)
    expect(document.activeElement?.textContent).toBe(comparisonText.pick)
  })

  /**
   * Two channels, each with its own videos and curves: "First channel's video", and "Second
   * channel's video" with "Second channel's other video". The second channel's reads wait until
   * `release`. The fake API answers one channel, so this answers the second from its own.
   */
  function twoComparedChannels(): { api: FakeApi; release(): Promise<void> } {
    const api = installFakeApi()
    const second: ListedChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }
    const [mine, theirs] = comparedVideos(2) as [VideoRow, VideoRow]
    const first = { ...mine, title: "First channel's video" }
    const others = [
      { ...theirs, title: "Second channel's video" },
      { ...theirs, id: 'video-4', title: "Second channel's other video" },
    ]
    api.channels = [fakeChannel, second]
    api.videos = [first]
    api.retentionCurves = [storedCurveOf(first, 1)]
    const inner = globalThis.fetch
    let open: () => void = () => {}
    const opened = new Promise<void>((resolve) => {
      open = resolve
    })
    vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
      if (!input.startsWith(`/api/channels/${second.id}/`)) return inner(input, init)
      await opened
      api.videos = others
      api.retentionCurves = others.map((video) => storedCurveOf(video, 0.8))
      return inner(input.replace(second.id, fakeChannel.id), init)
    })
    return {
      api,
      async release() {
        open()
        await settle()
      },
    }
  }

  const comparisonAddress = (channel: string, picks: string) =>
    `retention?channel=${channel}&window=lifetime&curves=${picks}`

  /** Moves to an address as the browser's Back and Forward do. */
  async function goTo(address: string): Promise<void> {
    window.history.replaceState(null, '', `/${address}`)
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
  }

  /** What the page shows of a channel's data: its legend, its plots, its videos and placeholders. */
  function comparisonShown(container: HTMLElement) {
    return {
      legend: legendIn(container),
      plots: container.querySelectorAll('.comparison-chart [role="slider"]').length,
      videos: [...container.querySelectorAll('.comparison-video-title')].map(
        (each) => each.textContent,
      ),
      placeholders: container.querySelectorAll('main .placeholder').length,
    }
  }

  test("Back to another channel's comparison shows the placeholders, never the first channel's curves or videos, until its reads land (stillstats#715)", async () => {
    const other = twoComparedChannels()
    const { container } = await render(comparisonAddress(fakeChannel.id, 'video-1'))
    expect(comparisonShown(container)).toEqual({
      legend: [readOn18November("First channel's video")],
      plots: 1,
      videos: ["First channel's video"],
      placeholders: 0,
    })

    await goTo(comparisonAddress('c-2', 'video-2'))

    expect(comparisonShown(container)).toEqual({
      legend: [],
      plots: 0,
      videos: [],
      placeholders: 3,
    })
    await other.release()
    expect(comparisonShown(container)).toEqual({
      legend: [readOn18November("Second channel's video")],
      plots: 1,
      videos: ["Second channel's video", "Second channel's other video"],
      placeholders: 0,
    })
  })

  test("a pick keeps the curves on screen while its read waits, and a channel change before it lands sends no compared event for the other channel's curves (stillstats#715)", async () => {
    const other = twoComparedChannels()
    const { container } = await render(comparisonAddress(fakeChannel.id, 'video-1'))
    const api = other.api
    const added = { ...fakeVideo, id: 'video-3', title: 'Added video' }
    api.videos = [...api.videos, added]
    await chooseFormat(container, 'Videos')
    api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)

    await click(pickBoxOf(container, 'Added video'))

    expect(comparisonShown(container)).toMatchObject({
      legend: [readOn18November("First channel's video")],
      plots: 1,
      placeholders: 0,
    })
    await goTo(comparisonAddress('c-2', 'video-2,video-4'))
    await other.release()
    expect(legendIn(container)).toHaveLength(2)
    expect(
      vi.mocked(track).mock.calls.filter(([{ name }]) => name === 'retention_curves_compared'),
    ).toEqual([])
  })

  test("a channel switch opens the new channel's comparison with no pick, on its first page, and never shows the first channel's curves (stillstats#714)", async () => {
    const other = twoComparedChannels()
    other.api.pageCount = 2
    const shown = await render(`${comparisonAddress(fakeChannel.id, 'video-1')}&page=2`)

    await pickInSidebar(shown.container, 'Second channel')

    expect(shown.address()).toBe('retention?channel=c-2&window=lifetime')
    expect(comparisonShown(shown.container)).toEqual({
      legend: [],
      plots: 0,
      videos: [],
      placeholders: 3,
    })
    await other.release()
    expect(comparisonShown(shown.container)).toMatchObject({
      legend: [],
      videos: ["Second channel's video", "Second channel's other video"],
    })
    expect(topHeadingIn(shown.container)).toBe(comparisonText.heading)
  })

  test("a pick box toggles from its row's label and from Space, as the native box did", async () => {
    const api = installFakeApi()
    api.videos = comparedVideos(2)
    const shown = await render('retention?window=lifetime')

    await click(pickBoxOf(shown.container, 'Video 2').labels?.[0] ?? shown.container)
    expect(shown.address()).toBe('retention?window=lifetime&curves=video-2')
    await act(async () => pickBoxOf(shown.container, 'Video 1').focus())
    await pressToActivate(' ')

    expect(shown.address()).toBe('retention?window=lifetime&curves=video-2,video-1')
  })
})

/** The Audience screen's section headings, in the screen's order. */
const audienceSectionHeadings = [
  'Countries (engaged views)',
  'US states (engaged views)',
  'Cities (engaged views)',
  'Age (share of signed-in viewers)',
  'Gender (share of signed-in viewers)',
  'Devices (engaged views)',
  'Operating systems (engaged views)',
  'Subscribers and non-subscribers (engaged views)',
]

describe('the Audience screen', () => {
  test('names itself in one visually hidden h1, and shows a controls bar with the calendar windows, a custom range and the format (creator-analytics#350, stillstats#496)', async () => {
    installFakeApi()
    const { container } = await render('audience')

    expect(
      [...container.querySelectorAll('h1')].map((each) => [each.textContent, each.className]),
    ).toEqual([[audienceHeading, 'visually-hidden']])
    expect(await pickerWindowsIn(container)).toEqual([
      'last7',
      'last28',
      'last90',
      'last12months',
      'last24months',
      'custom',
    ])
    const radios = radiosIn(formatGroup(container))
    expect(radios.map((each) => accessibleNameOf(each, true))).toEqual(
      formatFilterOptions.map(({ label }) => label),
    )
    expect(radioNamed(formatGroup(container), 'All').getAttribute('aria-checked')).toBe('true')
  })

  test('sends no event when the sidebar opens it, nor on a change in its bar', async () => {
    installFakeApi()
    const { container } = await render()
    vi.mocked(track).mockClear()

    await click(sidebarLink(container, audienceLinkText))
    await choose(container, 'Date range', 'last90')
    await chooseFormat(container, 'Shorts')

    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })

  test('on view, reads the Audience answer for the last 28 days and shows its countries under "Countries (engaged views)"', async () => {
    const api = installFakeApi()
    const { container } = await render('audience')

    expect(audienceReadsOf(api).map((query) => query.get('window'))).toEqual(['last28'])
    expect(countryNamesIn(container)).toEqual(['United States', 'India', 'Germany'])
  })

  test("on view, shows the answer's US states and cities under their headings", async () => {
    const api = installFakeApi()
    api.usStates = [
      { code: 'US-CA', engagedViews: 680, views: 940 },
      { code: 'US-DC', engagedViews: 120, views: 150 },
    ]
    api.cities = [
      { name: 'Mumbai', engagedViews: 300, views: 600 },
      { name: 'Chicago', engagedViews: 120, views: 200 },
    ]
    const { container } = await render('audience')

    expect(barNamesUnder(container, 'US states (engaged views)')).toEqual([
      'California',
      'Washington, D.C.',
    ])
    expect(barNamesUnder(container, 'Cities (engaged views)')).toEqual(['Mumbai', 'Chicago'])
  })

  // creator-analytics#350: a card is found by the heading's ancestor that shadcn's Card marks, never
  // by a class, so a restyle that keeps the Card keeps the test. happy-dom lays nothing out, so the
  // cards stay in the one column in DOM order they render in before they are measured; the browser
  // walk checks the packing by height (creator-analytics#711).
  test('on view, puts each section in a card of its own, and the eight cards in DOM order in one column before any layout packs them, in the order and under the headings above', async () => {
    installFakeApi()
    const { container } = await render('audience')
    const headings = [...container.querySelectorAll('h2')]
    const cards = headings.map((heading) => heading.closest('[data-slot="card"]'))

    expect(headings.map((heading) => heading.textContent)).toEqual(audienceSectionHeadings)
    expect(cards.map((card) => card?.querySelectorAll('h2').length)).toEqual(
      audienceSectionHeadings.map(() => 1),
    )
    expect(new Set(cards.map((card) => card?.parentElement)).size).toBe(1)
    expect([...(cards[0]?.parentElement?.children ?? [])]).toEqual(cards)
  })

  test('with no numbers in any section, each section keeps its card, its heading and its no numbers text', async () => {
    const api = installFakeApi()
    api.countries = []
    api.usStates = []
    api.cities = []
    api.ageGroups = []
    api.genders = []
    api.devices = []
    api.operatingSystems = []
    api.subscriberSplit = null
    const { container } = await render('audience')
    const cards = [...container.querySelectorAll('[data-slot="card"]')]

    expect(
      cards.map((card) => [
        card.querySelector('h2')?.textContent,
        [...card.querySelectorAll('p')].map((each) => each.textContent),
      ]),
    ).toEqual(audienceSectionHeadings.map((heading) => [heading, [noNumbersText]]))
  })

  test("on view, shows the answer's age groups and genders under their headings", async () => {
    const api = installFakeApi()
    api.ageGroups = [
      { ageGroup: 'age25-34', viewerPercentage: 44.3 },
      { ageGroup: 'age18-24', viewerPercentage: 27.4 },
    ]
    api.genders = [
      { gender: 'male', viewerPercentage: 62.8 },
      { gender: 'female', viewerPercentage: 37.2 },
    ]
    const { container } = await render('audience')

    expect(barNamesUnder(container, 'Age (share of signed-in viewers)')).toEqual([
      '18 to 24',
      '25 to 34',
    ])
    expect(barNamesUnder(container, 'Gender (share of signed-in viewers)')).toEqual([
      'Female',
      'Male',
    ])
  })

  test('reads its answer again for a new window', async () => {
    const api = installFakeApi()
    const { container } = await render('audience')

    api.countries = [{ code: 'FR', engagedViews: 10, views: 20 }]
    await choose(container, 'Date range', 'last90')

    expect(audienceReadsOf(api).map((query) => query.get('window'))).toEqual(['last28', 'last90'])
    expect(countryNamesIn(container)).toEqual(['France'])
  })

  test('reads its answer again for a new format', async () => {
    const api = installFakeApi()
    const { container } = await render('audience')

    api.countries = [{ code: 'FR', engagedViews: 10, views: 20 }]
    await chooseFormat(container, 'Shorts')

    expect(audienceReadsOf(api).map((query) => query.get('format'))).toEqual([null, 'short'])
    expect(countryNamesIn(container)).toEqual(['France'])
  })

  test('stays on view after a channel switch, for the new channel', async () => {
    const api = installFakeApi()
    const secondChannel: ListedChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }
    api.channels = [fakeChannel, secondChannel]
    const shown = await render('audience')

    await pickInSidebar(shown.container, 'Second channel')

    expect(shown.address()).toBe(`audience?channel=${secondChannel.id}`)
    expect([...shown.container.querySelectorAll('h1')].map((each) => each.textContent)).toContain(
      audienceHeading,
    )
  })
})

describe('the selects of the channel screen, found by role and name', () => {
  test('Channel is not on view with one channel', async () => {
    installFakeApi()
    const { container } = await render()

    expect(dateRangeTriggerIn(container)).not.toBeNull()
    expect(comboboxesNamed(container, 'Channel')).toEqual([])
    expect(sidebarPickersIn(container)).toEqual([])
  })

  test('Date range on the channel screen puts the window in the address and sends video_window_changed', async () => {
    installFakeApi()
    const shown = await render()
    vi.mocked(track).mockClear()

    await choose(shown.container, 'Date range', 'last90')

    expect(new URLSearchParams(shown.address()).get('window')).toBe('last90')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_window_changed', window: 'last90' }],
    ])
  })

  test('Currency on Settings shows the picked currency, says it is saved, and sends currency_changed', async () => {
    installFakeApi()
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await choose(container, 'Currency', 'EUR')

    expect(selectNamed(container, 'Currency').value).toBe('EUR')
    expect(toastText()).toBe(currencySavedNotice)
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'currency_changed', currency: 'EUR' }]])
  })

  test('Videos per page puts the size in the address and sends page_size_changed', async () => {
    installFakeApi()
    const shown = await render()
    vi.mocked(track).mockClear()

    await choose(shown.container, 'Videos per page', '25')

    expect(new URLSearchParams(shown.address()).get('pageSize')).toBe('25')
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'page_size_changed', size: 25 }]])
  })
})

// creator-analytics#589: the profile became Settings. Stripe's Payment Link still returns to
// /app/profile?support=thanks, so the old path opens Settings with the route's query and takes its
// own history entry's place.
describe('the Settings screen at its old profile address', () => {
  function headingText(container: HTMLElement): string | null | undefined {
    return container.querySelector('h1')?.textContent
  }

  function thanksLines(container: HTMLElement): string[] {
    return [...container.querySelectorAll('p')]
      .map((each) => each.textContent ?? '')
      .filter((text) => text === supportThanksText)
  }

  test.each([
    ['profile', 'settings', []],
    ['profile?support=thanks', 'settings', [supportThanksText]],
    ['profile?channel=c-2&window=last90', 'settings?channel=c-2&window=last90', []],
  ])(
    'the address %o opens Settings at %o, replacing the history entry, with the thanks line %o',
    async (old, settings, thanks) => {
      const api = installFakeApi()
      api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]
      const push = vi.spyOn(window.history, 'pushState')
      const entries = window.history.length

      try {
        const { container, address } = await render(old)

        expect(address()).toBe(settings)
        expect(headingText(container)).toBe('Settings')
        expect(push).not.toHaveBeenCalled()
        expect(window.history.length).toBe(entries)
        expect(thanksLines(container)).toEqual(thanks)
      } finally {
        push.mockRestore()
      }
    },
  )
})

describe('the event the Settings screen sends', () => {
  test.each(['settings', 'profile'])(
    'opened at %o under StrictMode, is settings_opened once',
    async (address) => {
      installFakeApi()

      await render(address)

      const names = vi.mocked(track).mock.calls.map(([event]) => event.name)
      expect(names.filter((name) => name === 'settings_opened')).toEqual(['settings_opened'])
    },
  )
})

describe("the Settings screen's Support section", () => {
  const link = 'https://buy.stripe.com/test_00g3cd?client_reference_id=user-1'

  function supportHeadingIn(container: HTMLElement): HTMLHeadingElement | undefined {
    return [...container.querySelectorAll('h2')].find((each) => each.textContent === supportHeading)
  }

  function tipLinks(container: HTMLElement): HTMLAnchorElement[] {
    return [...container.querySelectorAll('a')].filter(
      (each) => each.textContent === supportLinkText,
    )
  }

  test('shows with a link to the Payment Link when the support answer has one', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render('settings')

    expect(supportHeadingIn(container)).toBeDefined()
    expect(tipLinks(container).map((each) => each.getAttribute('href'))).toEqual([link])
  })

  test('is absent when the support answer has no link', async () => {
    installFakeApi()
    const { container } = await render('settings')

    expect(supportHeadingIn(container)).toBeUndefined()
    expect(tipLinks(container)).toEqual([])
  })

  test("opens the tip in a new tab, as the sidebar's link does, and a click sends support_opened from Settings alone", async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render('settings')
    const [tip] = tipLinks(container)
    if (!tip) throw new Error('No tip link on view')
    vi.mocked(track).mockClear()

    const leftToTheBrowser = await clickLeftToTheBrowser(tip)

    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'support_opened', surface: 'settings' }]])
    expect(leftToTheBrowser).toBe(true)
    expect({ target: tip.getAttribute('target'), rel: tip.getAttribute('rel') }).toEqual({
      target: '_blank',
      rel: 'noopener noreferrer',
    })
  })

  test.each([
    ['shows', 'settings?support=thanks', [supportThanksText]],
    ['does not show', 'settings', []],
  ])('%s the thanks line for the address %o', async (_shows, address, lines) => {
    installFakeApi()
    const { container } = await render(address)

    expect(
      [...container.querySelectorAll('p')]
        .map((each) => each.textContent)
        .filter((text) => text === supportThanksText),
    ).toEqual(lines)
  })
})

/** The Pro section, found by its heading, or null with none on view. */
const proSectionIn = (container: HTMLElement) =>
  [...container.querySelectorAll('section')].find(
    (section) => section.querySelector('h2')?.textContent === proHeading,
  ) ?? null

/** The Pro section's own lines, none of its channels' or its chooser's. */
const proSectionLinesIn = (container: HTMLElement) =>
  [...(proSectionIn(container)?.querySelectorAll(':scope > p') ?? [])].map(
    ({ textContent }) => textContent,
  )

const sampleChannels: ListedChannel[] = [1, 2, 3, 4, 5, 6].map((n) => ({
  ...fakeChannel,
  id: `c-${n}`,
  youtubeChannelId: `UC-sample-${n}`,
  title: `Sample channel ${n}`,
  handle: null,
}))

describe("the Settings screen's Pro section (creator-analytics#780, stillstats#20)", () => {
  const subscribeButtons = (container: HTMLElement) =>
    [subscribeTexts.monthly, subscribeTexts.annual].flatMap((name) => buttonsNamed(container, name))

  const memberChannel: ListedChannel = { ...fakeChannel, id: 'c-3', title: 'A channel of others' }

  /** The line under each channel on Settings that says whether it is Pro, or null for none. */
  const tierLinesIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.channel')].map(
      (channel) => channel.querySelector('.channel-tier')?.textContent ?? null,
    )

  test('shows Pro or Free under each channel the user owns and nothing under one they do not, and the slots in use of their blocks', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel, memberChannel]
    api.entitlements = entitlementsOf(
      subscribedToOneBlock,
      { channelId: fakeChannel.id, tier: 'paid', canManage: true },
      { channelId: anotherChannel.id, tier: 'free' },
      { channelId: memberChannel.id, tier: 'free', owner: false },
    )
    const { container } = await render('settings')

    expect(tierLinesIn(container)).toEqual([channelTierTexts.paid, channelTierTexts.free, null])
    const section = proSectionIn(container)
    // One paid block: the last, which the Customer Portal cancels (stillstats#23).
    expect([...(section?.querySelectorAll('p') ?? [])].map((p) => p.textContent)).toEqual([
      '1 of 4 slots in use',
      lastBlockText,
    ])
    expect(subscribeButtons(container)).toEqual([])
    expect(
      [...(section?.querySelectorAll('button') ?? [])].map(({ textContent }) => textContent),
    ).toEqual([manageSubscriptionText])
  })

  test('shows one button for each plan, and no slots, while the user may subscribe', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel]
    api.entitlements = entitlementsOf(
      { canSubscribe: true },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
      { channelId: anotherChannel.id, tier: 'free', canSubscribe: true },
    )
    const { container } = await render('settings')

    expect(subscribeButtons(container).map((each) => each.textContent)).toEqual([
      subscribeTexts.monthly,
      subscribeTexts.annual,
    ])
    expect(proSectionIn(container)?.querySelectorAll('p')).toHaveLength(0)
    expect(buttonsNamed(container, manageSubscriptionText)).toEqual([])
  })

  test.for(['monthly', 'annual'] as const)(
    "a click on %s sends checkout_started with the plan alone, and goes to the user's Checkout the API answers",
    async (plan) => {
      const api = installFakeApi()
      api.entitlements = entitlementsOf(
        { canSubscribe: true },
        { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
      )
      const { container } = await render('settings')
      const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
      vi.mocked(track).mockClear()

      try {
        await click(buttonNamed(container, subscribeTexts[plan]))

        expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'checkout_started', plan }]])
        expect(
          api.requests
            .filter(({ method }) => method === 'POST')
            .map(({ path, body }) => ({ path, body })),
        ).toEqual([{ path: '/api/me/checkout', body: { plan } }])
        expect(assign.mock.calls).toEqual([[fakeCheckoutUrl]])
      } finally {
        assign.mockRestore()
      }
    },
  )

  test.for(['settings', 'upgrade'] as const)(
    'a second press on %s while Checkout opens sends no second request, and a page brought back by Back can subscribe again',
    async (screen) => {
      const api = installFakeApi()
      api.entitlements = entitlementsOf(
        { canSubscribe: true },
        { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
      )
      const { container } = await render(screen)
      const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
      const checkouts = () => api.requests.filter(({ path }) => path === '/api/me/checkout').length

      try {
        const [monthly, annual] = [subscribeTexts.monthly, subscribeTexts.annual].map((text) =>
          buttonNamed(container, text),
        )
        // Each press is its own event, and no answer lands between them.
        for (const button of [monthly, monthly, annual]) act(() => button?.click())
        await click(monthly as HTMLButtonElement)
        expect(checkouts()).toBe(1)

        await act(async () => {
          window.dispatchEvent(new Event('pagehide'))
        })
        await click(annual as HTMLButtonElement)
        expect(checkouts()).toBe(2)
      } finally {
        assign.mockRestore()
      }
    },
  )

  test('a Checkout that fails to open can be pressed again', async () => {
    const api = installFakeApi()
    api.entitlements = entitlementsOf(
      { canSubscribe: true },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
    )
    const { container } = await render('settings')
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    api.failNext('POST /api/me/checkout', { status: 500, body: {} })

    try {
      await click(buttonNamed(container, subscribeTexts.monthly))
      expect(assign.mock.calls).toEqual([])
      await click(buttonNamed(container, subscribeTexts.monthly))

      expect(assign.mock.calls).toEqual([[fakeCheckoutUrl]])
    } finally {
      assign.mockRestore()
    }
  })

  // A payment whose webhook is late leaves the screen offering Pro to someone who has it: the API
  // refuses the Checkout, and the screen reads what is true and says no error (stillstats#645).
  test('a Checkout refused because the user already has Pro redraws Settings from a fresh read, with no alert', async () => {
    const api = installFakeApi()
    api.entitlements = entitlementsOf(
      { canSubscribe: true },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
    )
    const { container } = await render('settings')
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    api.entitlements = entitlementsOf(subscribedToOneBlock, {
      channelId: fakeChannel.id,
      tier: 'paid',
    })
    api.failNext('POST /api/me/checkout', {
      status: 409,
      body: { refusal: 'already_subscribed' },
    })

    try {
      await click(buttonNamed(container, subscribeTexts.monthly))

      expect(alertOf(container)).toBeNull()
      expect(subscribeButtons(container)).toEqual([])
      expect(tierLinesIn(container)).toEqual([channelTierTexts.paid])
      expect(assign.mock.calls).toEqual([])
    } finally {
      assign.mockRestore()
    }
  })

  describe('the pick of each owned channel (stillstats#21)', () => {
    const fullBlock = { ...subscribedToOneBlock, slotsInUse: 4 }
    const fourPicked = ['c-4', 'c-5', 'c-6', 'c-7'].map((channelId) => ({
      channelId,
      tier: 'paid' as const,
    }))

    /** The lines under each channel on view, by the channel's name. */
    const channelLinesIn = (container: HTMLElement) =>
      [...container.querySelectorAll('.channel')].map((channel) =>
        [...channel.querySelectorAll('p')].map((line) => line.textContent),
      )

    const pickRequests = (api: FakeApi) =>
      api.requests
        .filter(({ path }) => path.endsWith('/pro-pick'))
        .map(({ method, path }) => `${method} ${path}`)

    test("a click on a free channel's pick sends PUT to its route and pro_channel_selected with the block count, and the channel shows Pro", async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel, anotherChannel]
      api.entitlements = entitlementsOf(
        subscribedToOneBlock,
        { channelId: fakeChannel.id, tier: 'paid' },
        { channelId: anotherChannel.id, tier: 'free' },
      )
      const { container } = await render('settings')
      vi.mocked(track).mockClear()

      await click(buttonNamed(container, pickChannelText))

      expect(pickRequests(api)).toEqual([`PUT /api/channels/${anotherChannel.id}/pro-pick`])
      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'pro_channel_selected', blocks: 1 }]])
      expect(tierLinesIn(container)).toEqual([channelTierTexts.paid, channelTierTexts.paid])
      expect(buttonsNamed(container, unpickChannelText)).toHaveLength(2)
      expect(alertOf(container)).toBeNull()
    })

    test('a pick with every slot in use says the channel stays free, and a click shows why the API refused it and sends no event', async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel]
      api.entitlements = entitlementsOf(
        fullBlock,
        { channelId: fakeChannel.id, tier: 'free' },
        ...fourPicked,
      )
      const { container } = await render('settings')
      vi.mocked(track).mockClear()

      const lines = channelLinesIn(container)
      await click(buttonNamed(container, pickChannelText))

      expect(lines).toEqual([[channelTierTexts.free, slotsFullText]])
      expect(pickRequests(api)).toEqual([`PUT /api/channels/${fakeChannel.id}/pro-pick`])
      expect(alertOf(container)).toBe(noFreeSlotText)
      expect(vi.mocked(track).mock.calls).toEqual([])
      expect(tierLinesIn(container)).toEqual([channelTierTexts.free])
    })

    test('an unpick asks first, sends DELETE and pro_channel_unselected with the blocks, paid and granted, and the channel then shows Free and its purge date (stillstats#62)', async () => {
      const asked: string[] = []
      vi.stubGlobal('confirm', (message: string) => {
        asked.push(message)
        return true
      })
      const api = installFakeApi()
      api.channels = [fakeChannel]
      const granted = { ...subscribedToOneBlock, grants: [{ blocks: 2, endsAt: null }] }
      api.entitlements = entitlementsOf(granted, {
        channelId: fakeChannel.id,
        tier: 'paid',
      })
      const { container } = await render('settings')
      vi.mocked(track).mockClear()

      await click(buttonNamed(container, unpickChannelText))

      expect(asked).toEqual([unpickWarning])
      expect(pickRequests(api)).toEqual([`DELETE /api/channels/${fakeChannel.id}/pro-pick`])
      expect(channelLinesIn(container)).toEqual([
        [channelTierTexts.free, proPurgeTextOf(fakePurgeDate)],
      ])
      expect(buttonsNamed(container, pickChannelText)).toHaveLength(1)
      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'pro_channel_unselected', blocks: 3 }]])
    })

    test('an unpick the API refuses sends no event, and the channel stays Pro (stillstats#62)', async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel]
      api.entitlements = entitlementsOf(subscribedToOneBlock, {
        channelId: fakeChannel.id,
        tier: 'paid',
      })
      const { container } = await render('settings')
      vi.mocked(track).mockClear()
      api.failNext(`DELETE /api/channels/${fakeChannel.id}/pro-pick`, {
        status: 409,
        body: { refusal: 'not_owner' },
      })

      await click(buttonNamed(container, unpickChannelText))

      expect(pickRequests(api)).toEqual([`DELETE /api/channels/${fakeChannel.id}/pro-pick`])
      expect(alertOf(container)).not.toBeNull()
      expect(tierLinesIn(container)).toEqual([channelTierTexts.paid])
      expect(vi.mocked(track).mock.calls).toEqual([])
    })

    test('an unpick the creator cancels sends nothing', async () => {
      vi.stubGlobal('confirm', () => false)
      const api = installFakeApi()
      api.channels = [fakeChannel]
      api.entitlements = entitlementsOf(subscribedToOneBlock, {
        channelId: fakeChannel.id,
        tier: 'paid',
      })
      const { container } = await render('settings')

      await click(buttonNamed(container, unpickChannelText))

      expect(pickRequests(api)).toEqual([])
      expect(tierLinesIn(container)).toEqual([channelTierTexts.paid])
    })

    test("a member's channel, and every channel of a user without a block, shows no pick control", async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel, memberChannel]
      api.entitlements = entitlementsOf(
        subscribedToOneBlock,
        { channelId: fakeChannel.id, tier: 'paid' },
        { channelId: memberChannel.id, tier: 'free', owner: false },
      )
      const member = await render('settings')
      const controls = (container: HTMLElement) =>
        [...container.querySelectorAll('.channel')].map((channel) =>
          [...channel.querySelectorAll('button')]
            .map(({ textContent }) => textContent)
            .filter((text) => text === pickChannelText || text === unpickChannelText),
        )
      const memberControls = controls(member.container)
      member.unmount()
      forgetRendered()

      const unsubscribed = installFakeApi()
      unsubscribed.channels = [fakeChannel]
      unsubscribed.entitlements = entitlementsOf(
        { canSubscribe: true },
        { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
      )
      const { container } = await render('settings')

      expect(memberControls).toEqual([[unpickChannelText], []])
      expect(controls(container)).toEqual([[]])
    })

    test('a channel whose subscription ended shows Free and no line about a pick, since only subscribing again keeps its history', async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel]
      api.entitlements = entitlementsOf(
        { canSubscribe: true },
        { channelId: fakeChannel.id, tier: 'free', purgeDate: fakePurgeDate, canSubscribe: true },
      )
      const { container } = await render('settings')

      expect(channelLinesIn(container)).toEqual([[channelTierTexts.free]])
      expect(buttonsNamed(container, subscribeTexts.monthly)).toHaveLength(1)
    })
  })
})

describe("a Pro grant in the Settings screen's Pro section (stillstats#24)", () => {
  const grantEnd = '2026-12-01T00:00:00.000Z'

  /** The lines of the Pro section, its channels' among them. */
  const proLinesIn = (container: HTMLElement) =>
    [...(proSectionIn(container)?.querySelectorAll('p') ?? [])].map(
      ({ textContent }) => textContent,
    )

  test('a subscribed user with grants sees the slots of the paid and granted blocks, then one line for each grant', async () => {
    const api = installFakeApi()
    api.entitlements = entitlementsOf(
      {
        ...subscribedToOneBlock,
        grants: [
          { blocks: 1, endsAt: grantEnd },
          { blocks: 2, endsAt: null },
        ],
      },
      { channelId: fakeChannel.id, tier: 'paid', canManage: true },
    )
    const { container } = await render('settings')

    expect(proLinesIn(container)).toEqual([
      '1 of 16 slots in use',
      grantedBlocksTextOf(1, grantEnd),
      '2 blocks granted',
      // One paid block, the last, which the Customer Portal cancels, and the grants stay
      // (stillstats#71).
      lastPaidBlockText,
    ])
    expect(grantedBlocksTextOf(1, grantEnd, 'en-GB')).toBe(
      '1 block granted, ends on 1 December 2026',
    )
  })

  test('a user with a grant and no subscription sees its slots and line, picks a channel into it, and the pick sends pro_channel_selected with the granted blocks', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel]
    api.entitlements = entitlementsOf(
      { canSubscribe: true, grants: [{ blocks: 1, endsAt: null }] },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
    )
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    expect(proLinesIn(container)).toEqual(['0 of 4 slots in use', '1 block granted'])

    await click(buttonNamed(container, pickChannelText))

    expect(alertOf(container)).toBeNull()
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'pro_channel_selected', blocks: 1 }]])
    expect(proLinesIn(container)).toEqual(['1 of 4 slots in use', '1 block granted'])
    expect(buttonsNamed(container, unpickChannelText)).toHaveLength(1)
  })

  test("a channel taken out of a grant's slot shows its purge date, as one taken out of a paid slot does", async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel]
    api.entitlements = entitlementsOf(
      { grants: [{ blocks: 1, endsAt: grantEnd }], slotsInUse: 1 },
      { channelId: fakeChannel.id, tier: 'paid' },
    )
    const { container } = await render('settings')

    await click(buttonNamed(container, unpickChannelText))

    expect(
      [...container.querySelectorAll('.channel .channel-pro-note')].map((line) => line.textContent),
    ).toEqual([proPurgeTextOf(fakePurgeDate)])
  })
})

describe('"Add a block" in the Pro section (stillstats#22)', () => {
  const canAdd = { ...subscribedToOneBlock, canAddBlock: true }

  const blockRequests = (api: FakeApi) =>
    api.requests
      .filter(({ path }) => path === '/api/me/block-preview' || path === '/api/me/blocks')
      .map(({ method, path, body }) => ({ method, path, body }))

  const slotLinesIn = (container: HTMLElement) =>
    proSectionIn(container)?.querySelector('p')?.textContent

  function subscribedOwner() {
    const api = installFakeApi()
    api.channels = [fakeChannel]
    api.entitlements = entitlementsOf(canAdd, { channelId: fakeChannel.id, tier: 'paid' })
    return api
  }

  test('a subscribed owner sees "Add a block", and a user without a live paid subscription sees the subscribe buttons instead', async () => {
    subscribedOwner()
    const owner = await render('settings')
    const ownerButtons = buttonsNamed(owner.container, addBlockText).length
    owner.unmount()
    forgetRendered()

    const unsubscribed = installFakeApi()
    unsubscribed.entitlements = entitlementsOf(
      { canSubscribe: true },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
    )
    const { container } = await render('settings')

    expect(ownerButtons).toBe(1)
    expect(buttonsNamed(container, addBlockText)).toEqual([])
    expect(buttonsNamed(container, subscribeTexts.monthly)).toHaveLength(1)
  })

  test("a click asks first with the preview's price and charge, posts the previewed count and proration date, sends block_added with it, and the slots line reads the new capacity", async () => {
    const asked: string[] = []
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return true
    })
    const api = subscribedOwner()
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, addBlockText))
    await settle()

    expect(asked).toEqual([addBlockQuestionOf(fakeBlockPreviewOf(2))])
    expect(blockRequests(api)).toEqual([
      { method: 'GET', path: '/api/me/block-preview', body: undefined },
      {
        method: 'POST',
        path: '/api/me/blocks',
        body: { blocks: 2, prorationDate: fakeBlockPreviewOf(2).prorationDate },
      },
    ])
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'block_added', blocks: 2 }]])
    expect(slotLinesIn(container)).toBe('1 of 8 slots in use')
    expect(toastText()).toBe(blockAddedTextOf(2))
    expect(alertOf(container)).toBeNull()
  })

  test('an add by a user who also holds a grant toasts the slots of the paid and granted blocks, and sends block_added with the paid ones', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel]
    api.entitlements = entitlementsOf(
      { ...canAdd, grants: [{ blocks: 2, endsAt: null }] },
      { channelId: fakeChannel.id, tier: 'paid' },
    )
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, addBlockText))
    await settle()

    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'block_added', blocks: 2 }]])
    expect(slotLinesIn(container)).toBe('1 of 16 slots in use')
    expect(toastText()).toBe('Block added. You now have 16 Pro slots.')
  })

  test('a cancelled confirm posts nothing and sends nothing', async () => {
    vi.stubGlobal('confirm', () => false)
    const api = subscribedOwner()
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, addBlockText))

    expect(blockRequests(api).map(({ method }) => method)).toEqual(['GET'])
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(slotLinesIn(container)).toBe('1 of 4 slots in use')
  })

  test.for([
    [409, 'blocks_changed', blocksChangedText],
    [409, 'preview_expired', previewExpiredText],
  ] as const)(
    'a %i %s refusal shows why in the alert, raises no toast, sends nothing, and redraws the old capacity',
    async ([status, refusal, text]) => {
      const api = subscribedOwner()
      const { container } = await render('settings')
      api.failNext('POST /api/me/blocks', { status, body: { refusal } })
      vi.mocked(track).mockClear()

      await click(buttonNamed(container, addBlockText))
      await settle()

      expect(alertOf(container)).toBe(text)
      expect(toastText()).toBeNull()
      expect(vi.mocked(track).mock.calls).toEqual([])
      expect(slotLinesIn(container)).toBe('1 of 4 slots in use')
      expect(
        api.requests.filter(({ path }) => path === '/api/me/entitlements').length,
      ).toBeGreaterThan(1)
    },
  )

  test('a declined card shows why in the alert, raises no toast, sends block_add_declined with the block count it tried to reach, and redraws the old capacity', async () => {
    const api = subscribedOwner()
    const { container } = await render('settings')
    api.failNext('POST /api/me/blocks', { status: 402, body: { refusal: 'payment_declined' } })
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, addBlockText))
    await settle()

    expect(alertOf(container)).toBe(paymentDeclinedText)
    expect(toastText()).toBeNull()
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'block_add_declined', blocks: 2 }]])
    expect(slotLinesIn(container)).toBe('1 of 4 slots in use')
    expect(
      api.requests.filter(({ path }) => path === '/api/me/entitlements').length,
    ).toBeGreaterThan(1)
  })

  test("a charge the bank asks the user to authenticate sends block_add_needs_authentication with the block count it tried to reach, then goes to the invoice's page on Stripe", async () => {
    const api = subscribedOwner()
    const { container } = await render('settings')
    const invoicePage = 'https://invoice.stripe.com/i/acct_test/test_fake'
    api.failNext('POST /api/me/blocks', {
      status: 402,
      body: { refusal: 'payment_action_required', url: invoicePage },
    })
    vi.mocked(track).mockClear()
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    try {
      await click(buttonNamed(container, addBlockText))
      await settle()

      expect(assign.mock.calls).toEqual([[invoicePage]])
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: 'block_add_needs_authentication', blocks: 2 }],
      ])
      // Sent before the page leaves, so the redirect does not drop it.
      expect(vi.mocked(track).mock.invocationCallOrder[0]).toBeLessThan(
        assign.mock.invocationCallOrder[0] ?? 0,
      )
      expect(toastText()).toBeNull()
      expect(alertOf(container)).toBeNull()
    } finally {
      assign.mockRestore()
    }
  })

  test('a second click on "Add a block" while the first add is under way asks and adds once', async () => {
    const asked: string[] = []
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return true
    })
    const api = subscribedOwner()
    const { container } = await render('settings')
    const first = api.hold('GET /api/me/block-preview')

    await click(buttonNamed(container, addBlockText))
    await click(buttonNamed(container, addBlockText))
    await act(async () => first.release())
    await settle()

    expect(asked).toHaveLength(1)
    expect(blockRequests(api).map(({ method }) => method)).toEqual(['GET', 'POST'])
    expect(toastText()).toBe(blockAddedTextOf(2))
    expect(alertOf(container)).toBeNull()
  })
})

describe('"Remove a block" in the Pro section (stillstats#23)', () => {
  // Six channels, each Pro, on 2 blocks: one block less leaves 4 slots, so 2 must leave.
  const owned = sampleChannels

  function owner({ blocks = 2 } = {}) {
    const api = installFakeApi()
    api.channels = owned
    api.entitlements = entitlementsOf(
      {
        canManage: true,
        canAddBlock: true,
        canRemoveBlock: blocks >= 2,
        blocks,
        slotsInUse: owned.length,
      },
      ...owned.map(({ id }) => ({ channelId: id, tier: 'paid' as const })),
    )
    return api
  }

  const removalRequests = (api: FakeApi) =>
    api.requests
      .filter(({ path }) => path === '/api/me/block-removal')
      .map(({ method, body }) => ({ method, body }))

  /** The chooser's rows: each channel's name, whether it is checked, and its line, if any. */
  const chooserIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.block-removal-channel')].map((row) => ({
      name: row.querySelector('label')?.textContent,
      checked: row.querySelector<HTMLInputElement>('input')?.checked,
      line: row.querySelector('.channel-pro-note')?.textContent ?? null,
    }))

  const checkboxOf = (container: HTMLElement, name: string) => {
    const row = [...container.querySelectorAll('.block-removal-channel')].find(
      (each) => each.querySelector('label')?.textContent === name,
    )
    const input = row?.querySelector<HTMLInputElement>('input')
    if (!input) throw new Error(`No checkbox for ${name}`)
    return input
  }

  const channelNotesIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.channel')].map(
      (channel) => channel.querySelector('.channel-pro-note')?.textContent ?? null,
    )

  test('an owner of 2 blocks sees "Remove a block"; an owner of 1 sees none, and the line on cancelling in the Customer Portal beside "Manage subscription"', async () => {
    owner()
    const two = await render('settings')
    const removeButtons = buttonsNamed(two.container, removeBlockText).length
    const twoLines = proSectionLinesIn(two.container)
    two.unmount()
    forgetRendered()

    owner({ blocks: 1 })
    const { container } = await render('settings')

    expect(removeButtons).toBe(1)
    expect(twoLines).not.toContain(lastBlockText)
    expect(buttonsNamed(container, removeBlockText)).toEqual([])
    expect(buttonsNamed(container, manageSubscriptionText)).toHaveLength(1)
    expect(proSectionLinesIn(container)).toContain(lastBlockText)
  })

  test.each([
    { blocks: 2, flag: true },
    { blocks: 1, flag: true },
    { blocks: 2, flag: false },
    { blocks: 1, flag: false },
  ])(
    'a cancelled subscription of $blocks blocks says the day it ends, and nothing to cancel or remove, only with release_subscription_ending on: $flag',
    async ({ blocks, flag }) => {
      const api = owner({ blocks })
      // Noon in the browser's own zone, so the day reads the same everywhere.
      const day = new Date(2027, 0, 17, 12)
      api.entitlements = { ...api.entitlements, cancelsAt: day.toISOString() }
      api.clientSettings = {
        ...api.clientSettings,
        flags: { ...api.clientSettings.flags, release_subscription_ending: flag },
      }
      const { container } = await render('settings')

      const lines = proSectionLinesIn(container)
      const written = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(day)
      expect(lines.filter((line) => line?.includes(written))).toHaveLength(flag ? 1 : 0)
      expect(lines.includes(lastBlockText)).toBe(!flag && blocks === 1)
      expect(buttonsNamed(container, removeBlockText)).toHaveLength(!flag && blocks === 2 ? 1 : 0)
      expect(buttonsNamed(container, manageSubscriptionText)).toHaveLength(1)
    },
  )

  test('the chooser opens with the two newest picks checked, each with the day it loses Pro', async () => {
    const api = owner()
    const { container } = await render('settings')
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, removeBlockText))

    const loses = losesProTextOf(fakePeriodEnd)
    expect(removalRequests(api)).toEqual([{ method: 'GET', body: undefined }])
    expect(chooserIn(container)).toEqual([
      { name: 'Sample channel 6', checked: true, line: loses },
      { name: 'Sample channel 5', checked: true, line: loses },
      { name: 'Sample channel 4', checked: false, line: null },
      { name: 'Sample channel 3', checked: false, line: null },
      { name: 'Sample channel 2', checked: false, line: null },
      { name: 'Sample channel 1', checked: false, line: null },
    ])
    expect(buttonNamed(container, confirmRemovalText).disabled).toBe(false)
    expect(vi.mocked(track).mock.calls).toEqual([])
  })

  test("a changed choice is posted on the confirm, which sends block_removed with the blocks after it, raises the toast, and shows the pending removal and each leaving channel's day", async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    vi.mocked(track).mockClear()

    await click(checkboxOf(container, 'Sample channel 5'))
    await click(checkboxOf(container, 'Sample channel 1'))
    await click(buttonNamed(container, confirmRemovalText))

    expect(removalRequests(api).at(-1)).toEqual({
      method: 'POST',
      body: { blocks: 1, leaving: ['c-6', 'c-1'] },
    })
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'block_removed', blocks: 1 }]])
    expect(toastText()).toBe(blockRemovedTextOf(fakePeriodEnd))
    expect(chooserIn(container)).toEqual([])
    expect(proSectionLinesIn(container)).toEqual(
      expect.arrayContaining([
        pendingRemovalTextOf({ blocks: 1, endsAt: fakePeriodEnd }, 2),
        'To add another block, or to cancel or change your plan in the Customer Portal, keep the block or wait until it ends.',
      ]),
    )
    expect(buttonsNamed(container, addBlockText)).toEqual([])
    expect(buttonsNamed(container, removeBlockText)).toEqual([])
    const loses = losesProTextOf(fakePeriodEnd)
    expect(channelNotesIn(container)).toEqual([loses, null, null, null, null, loses])
    expect(alertOf(container)).toBeNull()
  })

  test('a choice of the wrong count keeps the confirm disabled', async () => {
    owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))

    await click(checkboxOf(container, 'Sample channel 5'))

    expect(buttonNamed(container, confirmRemovalText).disabled).toBe(true)
    await click(checkboxOf(container, 'Sample channel 4'))
    await click(checkboxOf(container, 'Sample channel 3'))
    expect(buttonNamed(container, confirmRemovalText).disabled).toBe(true)
  })

  test('a cancel closes the chooser, posts nothing and sends nothing', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, cancelRemovalText))

    expect(chooserIn(container)).toEqual([])
    expect(removalRequests(api).map(({ method }) => method)).toEqual(['GET'])
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(buttonsNamed(container, removeBlockText)).toHaveLength(1)
  })

  /** Presses a button as a keyboard does, with focus on it. */
  const pressByKey = async (container: HTMLElement, name: string) => {
    const button = buttonNamed(container, name)
    act(() => button.focus())
    expect(document.activeElement).toBe(button)
    await click(button)
  }

  // stillstats#73: the pressed button leaves the page, which drops focus to the body.
  test('a keyboard press on "Remove a block" puts focus on the chooser, a group named by its question that holds the checkboxes', async () => {
    owner()
    const { container } = await render('settings')

    await pressByKey(container, removeBlockText)

    const focused = document.activeElement
    expect(focused?.getAttribute('role')).toBe('group')
    expect(focused?.contains(checkboxOf(container, 'Sample channel 6'))).toBe(true)
    const name = document.getElementById(focused?.getAttribute('aria-labelledby') ?? '')
    expect(name?.textContent).toMatch(/\S/)
    expect(focused?.firstElementChild).toBe(name)
  })

  test('a keyboard press on "Cancel" closes the chooser and puts focus on the heading of the Pro section, where a repeated key press does nothing', async () => {
    owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))

    await pressByKey(container, cancelRemovalText)

    expect(chooserIn(container)).toEqual([])
    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement?.parentElement).toBe(
      buttonNamed(container, removeBlockText).closest('section'),
    )
  })

  test('a keyboard press on "Remove the block" puts focus on the heading of the Pro section once the removal lands, not on "Keep the block", which a held Enter would press', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    const removal = api.hold('POST /api/me/block-removal')

    await pressByKey(container, confirmRemovalText)
    await act(async () => removal.release())
    await settle()

    expect(chooserIn(container)).toEqual([])
    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement?.parentElement).toBe(
      buttonNamed(container, keepBlockText).closest('section'),
    )
  })

  test('focus moved while the preview is read stays where the creator put it as the chooser opens', async () => {
    const api = owner()
    const { container } = await render('settings')
    const preview = api.hold('GET /api/me/block-removal')

    await pressByKey(container, removeBlockText)
    const moved = buttonNamed(container, manageSubscriptionText)
    act(() => moved.focus())
    await act(async () => preview.release())
    await settle()

    expect(chooserIn(container)).toHaveLength(owned.length)
    expect(document.activeElement).toBe(moved)
  })

  test('a picks_changed refusal shows why in the alert, sends nothing, and redraws from a fresh read', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    api.failNext('POST /api/me/block-removal', { status: 409, body: { refusal: 'picks_changed' } })
    const reads = api.requests.filter(({ path }) => path === '/api/me/entitlements').length
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, confirmRemovalText))

    expect(alertOf(container)).toBe(removalRefusalTexts.picks_changed)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(
      api.requests.filter(({ path }) => path === '/api/me/entitlements').length,
    ).toBeGreaterThan(reads)
    expect(chooserIn(container)).toEqual([])
  })

  test('"Keep the block" deletes the pending removal, redraws Settings, raises a toast and sends block_removal_kept with the paid blocks (stillstats#62)', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    await click(buttonNamed(container, confirmRemovalText))
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, keepBlockText))

    expect(removalRequests(api).at(-1)).toEqual({ method: 'DELETE', body: undefined })
    expect(toastText()).toBe(blockKeptText)
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'block_removal_kept', blocks: 2 }]])
    expect(buttonsNamed(container, keepBlockText)).toEqual([])
    expect(buttonsNamed(container, removeBlockText)).toHaveLength(1)
    expect(buttonsNamed(container, addBlockText)).toHaveLength(1)
    expect(channelNotesIn(container)).toEqual(owned.map(() => null))
  })

  test('a "Keep the block" the API refuses shows why, redraws from a fresh read and sends no event (stillstats#62)', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    await click(buttonNamed(container, confirmRemovalText))
    vi.mocked(track).mockClear()
    api.failNext('DELETE /api/me/block-removal', {
      status: 409,
      body: { refusal: 'picks_changed' },
    })
    const reads = api.requests.filter(({ path }) => path === '/api/me/entitlements').length

    await click(buttonNamed(container, keepBlockText))

    expect(alertOf(container)).toBe(removalRefusalTexts.picks_changed)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(
      api.requests.filter(({ path }) => path === '/api/me/entitlements').length,
    ).toBeGreaterThan(reads)
  })

  test('a second click on "Remove the block" while the first removal is under way sends no second removal', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    const first = api.hold('POST /api/me/block-removal')

    await click(buttonNamed(container, confirmRemovalText))
    await click(buttonNamed(container, confirmRemovalText))
    await act(async () => first.release())
    await settle()

    expect(removalRequests(api).map(({ method }) => method)).toEqual(['GET', 'POST'])
    expect(toastText()).toBe(blockRemovedTextOf(fakePeriodEnd))
    expect(alertOf(container)).toBeNull()
  })

  test('a second click on "Keep the block" while the first keep is under way sends no second keep', async () => {
    const api = owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    await click(buttonNamed(container, confirmRemovalText))
    const first = api.hold('DELETE /api/me/block-removal')

    await click(buttonNamed(container, keepBlockText))
    await click(buttonNamed(container, keepBlockText))
    await act(async () => first.release())
    await settle()

    expect(removalRequests(api).map(({ method }) => method)).toEqual(['GET', 'POST', 'DELETE'])
    expect(toastText()).toBe(blockKeptText)
    expect(alertOf(container)).toBeNull()
  })
})

// What refuses a block's change often happened in another tab, so the fake's state changes behind the
// screen's back, and the refusal is the fake's own answer to it.
describe('a block change refused for what changed since Settings was drawn (stillstats#45, #64, #68, #71)', () => {
  const owned = sampleChannels.slice(0, 5)

  async function ownerOnSettings({
    grants = [],
  }: {
    grants?: FakeApi['entitlements']['grants']
  } = {}) {
    const api = installFakeApi()
    api.channels = owned
    api.entitlements = entitlementsOf(
      {
        canManage: true,
        canAddBlock: true,
        canRemoveBlock: true,
        blocks: 2,
        slotsInUse: 5,
        grants,
      },
      ...owned.map(({ id }) => ({ channelId: id, tier: 'paid' as const })),
    )
    const { container } = await render('settings')
    return { api, container }
  }

  function endSubscription(api: FakeApi) {
    api.entitlements = entitlementsOf(
      { canSubscribe: true },
      ...owned.map(({ id }) => ({ channelId: id, tier: 'free' as const, canSubscribe: true })),
    )
  }

  function removeInAnotherTab(api: FakeApi) {
    api.entitlements = {
      ...api.entitlements,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: { blocks: 1, endsAt: fakePeriodEnd },
    }
  }

  function cutToLastBlock(api: FakeApi) {
    api.entitlements = { ...api.entitlements, blocks: 1, canRemoveBlock: false }
  }

  /** Runs `meanwhile` while the question of an add is open, then confirms it. */
  const whileAsked = (meanwhile: () => void) =>
    vi.stubGlobal('confirm', () => {
      meanwhile()
      return true
    })

  const press = async (container: HTMLElement, name: string) => {
    await click(buttonNamed(container, name))
    await settle()
  }

  test.for([
    { step: 'the price of an add', at: 'preview', button: addBlockText },
    { step: 'the confirm of an add', at: 'confirm', button: addBlockText },
    { step: 'the preview of a removal', at: 'preview', button: removeBlockText },
    { step: 'the confirm of a removal', at: 'confirm', button: removeBlockText },
  ])(
    'a subscription that ended before $step says so, and the subscribe buttons take the place of the block buttons',
    async ({ at, button }) => {
      const { api, container } = await ownerOnSettings()
      if (at === 'preview') endSubscription(api)
      else whileAsked(() => endSubscription(api))

      await press(container, button)
      if (at === 'confirm' && button === removeBlockText) {
        endSubscription(api)
        await press(container, confirmRemovalText)
      }

      expect(alertOf(container)).toBe(subscriptionEndedText)
      expect(buttonsNamed(container, subscribeTexts.monthly)).toHaveLength(1)
      expect(buttonsNamed(container, addBlockText)).toEqual([])
      expect(buttonsNamed(container, removeBlockText)).toEqual([])
      expect(toastText()).toBeNull()
    },
  )

  test.for([
    { step: 'the price of an add', at: 'preview', button: addBlockText, text: keepBeforeAddText },
    { step: 'its confirm', at: 'confirm', button: addBlockText, text: keepBeforeAddText },
    {
      step: 'the preview of a second one',
      at: 'preview',
      button: removeBlockText,
      text: removalRefusalTexts.removal_pending,
    },
  ])(
    'a removal made before $step says to keep the block first, beside "Keep the block"',
    async ({ at, button, text }) => {
      const { api, container } = await ownerOnSettings()
      if (at === 'preview') removeInAnotherTab(api)
      else whileAsked(() => removeInAnotherTab(api))

      await press(container, button)

      expect(alertOf(container)).toBe(text)
      expect(buttonsNamed(container, keepBlockText)).toHaveLength(1)
      expect(buttonsNamed(container, addBlockText)).toEqual([])
      expect(toastText()).toBeNull()
    },
  )

  test.for([
    { button: addBlockText, route: 'GET /api/me/block-preview', text: changeOpenText },
    { button: removeBlockText, route: 'GET /api/me/block-removal', text: changeOpenText },
  ])(
    'a change only Stripe knows of names no "Keep the block", as Settings has none, on "$button"',
    async ({ button, route, text }) => {
      const { api, container } = await ownerOnSettings()
      api.failNext(route, { status: 409, body: { refusal: 'removal_pending' } })

      await press(container, button)

      expect(alertOf(container)).toBe(text)
      expect(buttonsNamed(container, keepBlockText)).toEqual([])
    },
  )

  // The screen may show neither a "Keep the block" nor the user's grants as they are now, so the
  // texts of a failed read name neither.
  test.for([
    {
      refused: 'an add while a block is set to end',
      button: addBlockText,
      change: removeInAnotherTab,
      text: changeOpenText,
    },
    {
      refused: 'a removal while a block is set to end',
      button: removeBlockText,
      change: removeInAnotherTab,
      text: changeOpenText,
    },
    {
      refused: 'an add once the subscription is not paid',
      button: addBlockText,
      change: endSubscription,
      text: subscriptionInactiveText,
    },
    {
      refused: 'a removal once the subscription is not paid',
      button: removeBlockText,
      change: endSubscription,
      text: subscriptionInactiveText,
    },
    {
      refused: 'a removal of the last paid block',
      button: removeBlockText,
      change: cutToLastBlock,
      text: lastBlockRefusedText,
    },
  ])(
    '$refused, whose fresh read fails, still says why, and leaves the screen as it was',
    async ({ button, change, text }) => {
      const { api, container } = await ownerOnSettings()
      const before = proSectionLinesIn(container)
      change(api)
      api.failNext('GET /api/me/entitlements')

      await press(container, button)

      expect(alertOf(container)).toBe(text)
      expect(proSectionLinesIn(container)).toEqual(before)
      expect(buttonsNamed(container, button)[0]?.disabled).toBe(false)
    },
  )

  test('a declined card whose fresh read fails still says the card was declined', async () => {
    const { api, container } = await ownerOnSettings()
    vi.stubGlobal('confirm', () => true)
    api.failNext('POST /api/me/blocks', { status: 402, body: { refusal: 'payment_declined' } })
    api.failNext('GET /api/me/entitlements')

    await press(container, addBlockText)

    expect(alertOf(container)).toBe(paymentDeclinedText)
  })

  test.for([{ button: addBlockText }, { button: removeBlockText }])(
    'on a subscription Stripe holds as unpaid, "$button" says it is not active, beside "Manage subscription"',
    async ({ button }) => {
      const { api, container } = await ownerOnSettings()
      api.entitlements = {
        ...api.entitlements,
        blocks: 0,
        canAddBlock: false,
        canRemoveBlock: false,
      }

      await press(container, button)

      expect(alertOf(container)).toBe(subscriptionInactiveText)
      expect(buttonsNamed(container, manageSubscriptionText)).toHaveLength(1)
      expect(buttonsNamed(container, subscribeTexts.monthly)).toEqual([])
    },
  )

  // The refusal's read is held as the API answered it, before the change the user makes next.
  describe('while the read after a refusal is on its way', () => {
    async function refusedRemovalWaiting() {
      const { api, container } = await ownerOnSettings()
      vi.stubGlobal('confirm', () => true)
      cutToLastBlock(api)
      const read = api.hold('GET /api/me/entitlements', { answerAt: 'request' })
      await press(container, removeBlockText)
      const land = async () => {
        await act(async () => read.release())
        await settle()
      }
      return { api, container, land }
    }

    test('an add that goes through keeps its slots on screen, and no alert of the refusal comes', async () => {
      const { container, land } = await refusedRemovalWaiting()
      await press(container, addBlockText)
      expect(proSectionLinesIn(container)).toContain('5 of 8 slots in use')

      await land()

      expect(proSectionLinesIn(container)).toContain('5 of 8 slots in use')
      expect(buttonsNamed(container, removeBlockText)).toHaveLength(1)
      expect(alertOf(container)).toBeNull()
    })

    test('a channel taken out of Pro stays out on screen, and the refusal still says why', async () => {
      const { container, land } = await refusedRemovalWaiting()
      const inPro = buttonsNamed(container, unpickChannelText)
      await click(inPro[0] as HTMLElement)
      await settle()

      await land()

      expect(buttonsNamed(container, unpickChannelText)).toHaveLength(inPro.length - 1)
      expect(alertOf(container)).toBe(lastBlockText)
    })

    test('a second refusal whose own read fails leaves the first read to redraw the screen', async () => {
      const { api, container, land } = await refusedRemovalWaiting()
      api.failNext('GET /api/me/entitlements')
      await press(container, removeBlockText)
      const alert = alertOf(container)

      await land()

      expect(alert).not.toBeNull()
      expect(alertOf(container)).toBe(alert)
      expect(buttonsNamed(container, removeBlockText)).toEqual([])
    })
  })

  test.for([{ order: 'before' }, { order: 'after' }])(
    "a removal's chooser that opens $order the read after a declined card leaves the alert of the decline",
    async ({ order }) => {
      const { api, container } = await ownerOnSettings()
      vi.stubGlobal('confirm', () => true)
      const preview = api.hold('GET /api/me/block-removal')
      await press(container, removeBlockText)
      api.failNext('POST /api/me/blocks', { status: 402, body: { refusal: 'payment_declined' } })
      const read = api.hold('GET /api/me/entitlements')
      await press(container, addBlockText)

      for (const held of order === 'before' ? [preview, read] : [read, preview]) {
        await act(async () => held.release())
        await settle()
      }

      expect(buttonsNamed(container, confirmRemovalText)).toHaveLength(1)
      expect(alertOf(container)).toBe(paymentDeclinedText)
    },
  )

  test.for([
    { step: 'its price', meanwhile: false },
    { step: 'its confirm', meanwhile: true },
  ])(
    'keeping the block clears the advice to keep it, which refused an add at $step',
    async ({ meanwhile }) => {
      const { api, container } = await ownerOnSettings()
      if (meanwhile) whileAsked(() => removeInAnotherTab(api))
      else removeInAnotherTab(api)
      await press(container, addBlockText)
      expect(alertOf(container)).toBe(keepBeforeAddText)

      await press(container, keepBlockText)

      expect(toastText()).toBe(blockKeptText)
      expect(alertOf(container)).toBeNull()
      expect(buttonsNamed(container, addBlockText)).toHaveLength(1)
    },
  )

  test.for([
    { holds: 'no grant', grants: [], text: lastBlockText },
    { holds: 'a grant', grants: [{ blocks: 1, endsAt: null }], text: lastPaidBlockText },
  ])(
    'a removal of what is the last paid block by now, with $holds, says what cancelling does',
    async ({ grants, text }) => {
      const { api, container } = await ownerOnSettings({ grants })
      cutToLastBlock(api)

      await press(container, removeBlockText)

      expect(alertOf(container)).toBe(text)
      expect(proSectionLinesIn(container)).toContain(text)
      expect(buttonsNamed(container, removeBlockText)).toEqual([])
    },
  )
})

describe('a Disconnect in the Pro section (stillstats#17)', () => {
  const owned = sampleChannels.slice(0, 5)

  function owner() {
    const api = installFakeApi()
    api.channels = owned
    api.entitlements = entitlementsOf(
      { canManage: true, canAddBlock: true, canRemoveBlock: true, blocks: 2, slotsInUse: 5 },
      ...owned.map(({ id }) => ({ channelId: id, tier: 'paid' as const })),
    )
    return api
  }

  test('a disconnected Pro channel frees its slot in the Pro section', async () => {
    owner()
    const { container } = await render('settings')
    expect(proSectionLinesIn(container)).toContain(proSlotsTextOf(5, 2))

    await click(buttonsNamed(container, 'Disconnect')[0] as HTMLButtonElement)

    expect(buttonsNamed(container, 'Disconnect')).toHaveLength(4)
    expect(proSectionLinesIn(container)).toContain(proSlotsTextOf(4, 2))
  })

  test('a Disconnect closes an open block-removal chooser', async () => {
    owner()
    const { container } = await render('settings')
    await click(buttonNamed(container, removeBlockText))
    expect(container.querySelector('.block-removal')).not.toBeNull()

    await click(buttonsNamed(container, 'Disconnect')[0] as HTMLButtonElement)

    expect(container.querySelector('.block-removal')).toBeNull()
    expect(buttonsNamed(container, removeBlockText)).toHaveLength(1)
  })

  test("a failed Pro read after a Disconnect raises no alert and keeps the Disconnect's toast", async () => {
    const api = owner()
    const { container } = await render('settings')
    const reads = api.requests.filter(({ path }) => path === '/api/me/entitlements').length

    api.failNext('GET /api/me/entitlements')
    await click(buttonsNamed(container, 'Disconnect')[0] as HTMLButtonElement)

    expect(api.requests.filter(({ path }) => path === '/api/me/entitlements')).toHaveLength(
      reads + 1,
    )
    expect(buttonsNamed(container, 'Disconnect')).toHaveLength(4)
    expect(alertOf(container)).toBeNull()
    expect(toastText()).toBe(
      "The channel is disconnected. Stillstats's copy of its data is deleted within 24 hours. The channel on YouTube is unchanged.",
    )
    expect(proSectionLinesIn(container)).toContain(proSlotsTextOf(5, 2))
  })
})
