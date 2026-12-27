// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import type { AdminFeedbackMessage, ChannelEntitlement } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  adminFeedbackHeading,
  doneFailedText,
  doneText,
  newerText,
  noMessagesText,
  notFoundHeading,
  notFoundLinkText,
  olderText,
  openOnlyText,
  sentTextOf,
} from './admin-feedback.ts'
import { track } from './analytics.ts'
import {
  alertOf,
  anotherChannel,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  click,
  controlLabelled,
  currentSidebarLinks,
  entitlementsOf,
  groupNamed,
  holdBoth,
  linkNamed,
  menuClosed,
  menuNavIn,
  menuOpen,
  menuStateIn,
  openMenuPanel,
  radioNamed,
  radiosIn,
  render,
  renderSignedOut,
  savePreferences,
  setAppHooks,
  setViewport,
  sidebarIn,
  sidebarLink,
  sidebarNavIn,
  toastText,
  topHeadingIn,
  typeInto,
} from './app-test-kit.ts'
import { signedOutConsent } from './consent.ts'
import {
  type FakeApi,
  fakeChannel,
  fakeDoneAt,
  fakeGoogleUrl,
  fakePrices,
  fakeVideo,
  installFakeApi,
  settle,
} from './fake-api.ts'
import {
  dailyLimitText,
  failedSendText,
  feedbackTextLabel,
  feedbackThanksText,
  feedbackTypeLabel,
  incompleteText,
  invalidAddressText,
  replyAddressLabel,
  replyCheckboxText,
  resetFormText,
  screenNames,
  sendFeedbackText,
  sendText,
} from './feedback.ts'
import { everythingSaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'
import { hideSupportLabel, hideSupportText, supportHeading } from './support.ts'
import { upgradeText } from './upgrade.ts'
import { hideUpgradeLabel, upgradeLinkText } from './upgrade-prompt.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

describe("the sidebar's support item", () => {
  const link = 'https://buy.stripe.com/test_00g3cd?client_reference_id=user-1'

  /**
   * The sidebar's support link and the button that hides it, the x from 48rem and "Hide" below,
   * or undefined for each that is absent.
   */
  function supportItemIn(container: HTMLElement) {
    const sidebar = sidebarIn(container)
    return {
      link: [...(sidebar?.querySelectorAll('a') ?? [])].find(
        (each) => each.textContent === supportHeading,
      ),
      hide: [...(sidebar?.querySelectorAll('button') ?? [])].find(
        (each) => each.getAttribute('aria-label') === hideSupportLabel,
      ),
    }
  }

  test('shows a link to the support link in a new tab and a button to hide it when the prompt shows', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render()

    const item = supportItemIn(container)
    expect(item.link?.getAttribute('href')).toBe(link)
    expect({
      target: item.link?.getAttribute('target'),
      rel: item.link?.getAttribute('rel'),
    }).toEqual({ target: '_blank', rel: 'noopener noreferrer' })
    expect(item.hide?.type).toBe('button')
  })

  test.each([
    ['the prompt is off', { link, prompt: false }],
    ['the link is null', { link: null, prompt: false }],
  ])('is absent while the sidebar shows when %s', async (_when, support) => {
    const api = installFakeApi()
    api.support = support
    const { container } = await render()

    expect(sidebarIn(container)).not.toBeNull()
    expect(supportItemIn(container)).toEqual({ link: undefined, hide: undefined })
  })

  // The support answer already says whether the prompt was dismissed, so the item never waits on
  // the preferences read, and a failed one leaves it for a creator who never dismissed it
  // (creator-analytics#907 re-review).
  test('still shows after a failed preferences read, for a creator who never dismissed it', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    // StrictMode sends each read twice.
    for (let read = 0; read < 2; read += 1) api.failNext('GET /api/me/preferences')
    const { container } = await render()

    expect(supportItemIn(container).link?.getAttribute('href')).toBe(link)
  })

  test('is absent for a creator with no channel, whom the sidebar does not show', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    api.channels = []
    const { container } = await render()

    expect(sidebarIn(container)).toBeNull()
    expect(container.textContent).not.toContain(hideSupportText)
  })

  test('its hide button sends the dismissal, removes the item at once and tracks support_prompt_dismissed', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render()
    const { hide } = supportItemIn(container)
    if (!hide) throw new Error('No hide button on view')
    vi.mocked(track).mockClear()
    const before = api.requests.length

    await click(hide)

    expect(
      api.requests
        .slice(before)
        .filter(({ method, path }) => `${method} ${path}` === savePreferences)
        .map(({ body }) => body),
    ).toEqual([{ supportPromptDismissed: true }])
    expect(supportItemIn(container)).toEqual({ link: undefined, hide: undefined })
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'support_prompt_dismissed' }]])
  })

  test("its hide button leaves focus on the sidebar's nav", async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render()
    const { hide } = supportItemIn(container)
    if (!hide) throw new Error('No hide button on view')
    hide.focus()

    await click(hide)

    expect(document.activeElement).toBe(sidebarNavIn(container))
  })

  test('a click on the link is left to the browser and tracks support_opened from the sidebar', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render()
    const { link: sidebarSupport } = supportItemIn(container)
    if (!sidebarSupport) throw new Error('No sidebar support link on view')
    vi.mocked(track).mockClear()
    // happy-dom follows a link no handler prevented, so the test prevents it, after recording
    // whether the app left the default to the browser.
    let leftToTheBrowser = false
    const keepPage = (event: Event) => {
      leftToTheBrowser = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener('click', keepPage)

    try {
      await click(sidebarSupport)
    } finally {
      document.removeEventListener('click', keepPage)
    }

    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'support_opened', surface: 'sidebar' }]])
    expect(leftToTheBrowser).toBe(true)
  })

  test("a failed save of its hide button brings the item back with the failed save's notice", async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render()
    const { hide } = supportItemIn(container)
    if (!hide) throw new Error('No hide button on view')
    const held = api.hold(savePreferences)

    await click(hide)
    // The item comes back only after it went.
    expect(supportItemIn(container).hide).toBeUndefined()
    await act(async () => held.fail())
    await settle()

    expect(supportItemIn(container).link?.getAttribute('href')).toBe(link)
    expect(toastText()).toBe(failedSaveNotice)
  })

  test('"Reset preferences" brings back an item dismissed before the screen opened', async () => {
    const api = installFakeApi({ supportPromptDismissed: true })
    api.support = { link, prompt: true }
    const shown = await render('settings')
    // The item comes back only after it was absent.
    expect(supportItemIn(shown.container).hide).toBeUndefined()
    const before = api.requests.length

    await click(buttonNamed(shown.container, 'Reset preferences'))

    const after = api.requests.slice(before).map(({ method, path }) => `${method} ${path}`)
    expect(after.indexOf('GET /api/me/support')).toBeGreaterThan(
      after.indexOf('DELETE /api/me/preferences'),
    )
    expect(after.indexOf('DELETE /api/me/preferences')).toBeGreaterThanOrEqual(0)
    expect(supportItemIn(shown.container).link?.getAttribute('href')).toBe(link)
  })

  /** Sets the page's visibility and sends the event a browser sends when it changes. */
  async function becomeVisible(visibility: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', { value: visibility, configurable: true })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await settle()
  }

  test("goes once the tab is on view again and the support answer, read again, has the tip recorded: the tip's return opened a new tab", async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const { container } = await render()
    // It goes only after it showed.
    expect(supportItemIn(container).link?.getAttribute('href')).toBe(link)
    api.support = { link, prompt: false }

    try {
      await becomeVisible('visible')
    } finally {
      Reflect.deleteProperty(document, 'visibilityState')
    }

    expect(supportItemIn(container)).toEqual({ link: undefined, hide: undefined })
  })

  test('reads nothing while the tab is hidden', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    await render()
    const before = api.requests.length

    try {
      await becomeVisible('hidden')
    } finally {
      Reflect.deleteProperty(document, 'visibilityState')
    }

    expect(api.requests.slice(before)).toEqual([])
  })

  test('"Reset preferences" brings back an item hidden on this screen', async () => {
    const api = installFakeApi()
    api.support = { link, prompt: true }
    const shown = await render('settings')
    const { hide } = supportItemIn(shown.container)
    if (!hide) throw new Error('No hide button on view')
    await click(hide)
    // The item comes back only after it went.
    expect(supportItemIn(shown.container).hide).toBeUndefined()

    await click(buttonNamed(shown.container, 'Reset preferences'))

    expect(supportItemIn(shown.container).link?.getAttribute('href')).toBe(link)
  })
})

/** The feedback messages the app posted, their bodies in order. */
function feedbackSentTo(api: FakeApi): unknown[] {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'POST /api/feedback')
    .map(({ body }) => body)
}

function feedbackTypeGroupIn(container: HTMLElement): HTMLElement {
  return groupNamed(container, 'radiogroup', feedbackTypeLabel)
}

function feedbackTextIn(container: HTMLElement): HTMLTextAreaElement {
  return controlLabelled(container, feedbackTextLabel)
}

function replyBoxIn(container: HTMLElement): HTMLInputElement {
  return controlLabelled(container, replyCheckboxText)
}

function replyAddressIn(container: HTMLElement): HTMLInputElement {
  return controlLabelled(container, replyAddressLabel)
}

/** The live region that holds the counter, and its text. */
function counterIn(container: HTMLElement): { live: string | null; text: string } {
  const counter = container.querySelector('.feedback-counter')
  if (!counter) throw new Error('No counter region')
  return { live: counter.getAttribute('aria-live'), text: counter.textContent ?? '' }
}

/** The one signed number in the counter's text, so a test reads the count without pinning copy. */
function countIn(text: string): number | null {
  const counts = text.match(/-?\d+/g) ?? []
  return counts.length === 1 ? Number(counts[0]) : null
}

/** The counter's text with its number taken out: the form it took, under the limit or past it. */
function formOf(text: string): string {
  return text.replace(/-?\d+/g, '#')
}

/** Fills the form with a type and a text, as a creator does before a send. */
async function fillFeedback(container: HTMLElement, type: string, text: string) {
  await click(radioNamed(feedbackTypeGroupIn(container), type))
  await typeInto(feedbackTextIn(container), text)
}

describe("the sidebar's Upgrade item (creator-analytics#907)", () => {
  /** The entitlements answer for the channel: Pro offered unless said, free, owned. */
  function entitled(
    api: FakeApi,
    channel: Partial<Pick<ChannelEntitlement, 'tier' | 'canSubscribe'>> = {},
    paidTierOffered = true,
  ) {
    const tier = channel.tier ?? 'free'
    const canSubscribe = channel.canSubscribe ?? (paidTierOffered && tier === 'free')
    api.entitlements = entitlementsOf(
      { paidTierOffered, canSubscribe },
      { channelId: fakeChannel.id, tier, canSubscribe },
    )
  }

  /** The item's link and its hide button in `within`, or undefined for each that is absent. */
  function upgradeItemIn(within: HTMLElement | null) {
    return {
      link: [...(within?.querySelectorAll('a') ?? [])].find(
        (each) => each.textContent === upgradeLinkText,
      ),
      hide: [...(within?.querySelectorAll('button') ?? [])].find(
        (each) => each.getAttribute('aria-label') === hideUpgradeLabel,
      ),
    }
  }

  const absent = { link: undefined, hide: undefined }
  const query = `?channel=${fakeChannel.id}&window=last90`

  test("shows the owner of a free channel a link to the upgrade screen for the channel on view, keeping the list's query, and a button to hide it", async () => {
    const api = installFakeApi()
    entitled(api)
    const { container } = await render(query)

    const item = upgradeItemIn(sidebarIn(container))
    expect(item.link?.getAttribute('href')).toBe(`/upgrade${query}`)
    expect(item.link?.getAttribute('target')).toBeNull()
    expect(item.hide?.type).toBe('button')
  })

  test.each([
    ['a paid channel', { tier: 'paid' as const, canSubscribe: false }, true],
    ['a free channel the creator does not own', { canSubscribe: false }, true],
    ['a free channel with Pro not offered', {}, false],
  ])('is absent while the sidebar shows for %s', async (_who, channel, offered) => {
    const api = installFakeApi()
    entitled(api, channel, offered)
    const { container } = await render()

    expect(sidebarIn(container)).not.toBeNull()
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)
  })

  test('is absent until the entitlements answer lands, and after a failed read of it', async () => {
    const api = installFakeApi()
    entitled(api)
    // StrictMode sends each read twice.
    const reads = [api.hold('GET /api/me/entitlements'), api.hold('GET /api/me/entitlements')]
    const { container } = await render()
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)

    await act(async () => {
      for (const read of reads) read.fail()
    })
    await settle()

    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)
    expect(alertOf(container)).toBeNull()
  })

  test('follows the channel on view: shown on the free channel the creator owns, absent on the one they do not', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel]
    api.entitlements = entitlementsOf(
      { canSubscribe: true },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
      { channelId: anotherChannel.id, tier: 'free', owner: false },
    )
    const owned = await render(`?channel=${fakeChannel.id}`)
    expect(upgradeItemIn(sidebarIn(owned.container)).link).toBeDefined()
    owned.unmount()

    const notOwned = await render(`?channel=${anotherChannel.id}`)

    expect(upgradeItemIn(sidebarIn(notOwned.container))).toEqual(absent)
  })

  test('a click opens the upgrade screen in place for the channel on view and sends upgrade_link_clicked from the sidebar', async () => {
    const api = installFakeApi()
    entitled(api)
    api.upgrade = {
      historyStart: '2026-08-09',
      newestDay: '2026-10-03',
      comparisons: [
        { window: 'first7', count: 2, availableOn: null },
        { window: 'first28', count: 2, availableOn: null },
      ],
      prices: fakePrices,
    }
    const shown = await render(query)
    const { link } = upgradeItemIn(sidebarIn(shown.container))
    if (!link) throw new Error('No Upgrade item on view')
    vi.mocked(track).mockClear()

    await click(link)

    expect(shown.address()).toBe(`upgrade${query}`)
    expect(shown.container.querySelector('h1')?.textContent).toBe(upgradeText.heading)
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'upgrade_link_clicked', source: 'sidebar' }],
      [{ name: 'upgrade_screen_viewed' }],
    ])
    expect(upgradeItemIn(sidebarIn(shown.container)).link?.getAttribute('aria-current')).toBe(
      'page',
    )
  })

  test('its hide button saves the dismissal, removes the item at once, leaves focus on the nav and sends upgrade_prompt_dismissed', async () => {
    const api = installFakeApi()
    entitled(api)
    const { container } = await render()
    const { hide } = upgradeItemIn(sidebarIn(container))
    if (!hide) throw new Error('No hide button on view')
    hide.focus()
    vi.mocked(track).mockClear()
    const before = api.requests.length

    await click(hide)

    expect(
      api.requests
        .slice(before)
        .filter(({ method, path }) => `${method} ${path}` === savePreferences)
        .map(({ body }) => body),
    ).toEqual([{ upgradePromptDismissed: true }])
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)
    expect(document.activeElement).toBe(sidebarNavIn(container))
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'upgrade_prompt_dismissed' }]])
  })

  // The reload reads the dismissal back from the server. While that read is out the channel on view
  // waits on it, so no channel's item shows either way; once it lands the dismissal keeps it absent.
  test('stays hidden after a reload once hidden, once the preferences read lands', async () => {
    const api = installFakeApi()
    entitled(api)
    const first = await render()
    const { hide } = upgradeItemIn(sidebarIn(first.container))
    if (!hide) throw new Error('No hide button on view')
    await click(hide)
    first.unmount()
    expect(api.preferences).toEqual({ ...everythingSaved, upgradePromptDismissed: true })

    const reads = holdBoth(api, 'GET /api/me/preferences')
    const reloaded = await render()
    expect(sidebarIn(reloaded.container)).not.toBeNull()
    const whileRead = upgradeItemIn(sidebarIn(reloaded.container))
    await act(async () => reads.release())
    await settle()

    expect(whileRead).toEqual(absent)
    expect(upgradeItemIn(sidebarIn(reloaded.container))).toEqual(absent)
  })

  test('for a creator who hid it, is absent once the preferences read lands, as while the channel on view waits on it', async () => {
    const api = installFakeApi({ upgradePromptDismissed: true })
    entitled(api)
    const reads = holdBoth(api, 'GET /api/me/preferences')
    const { container } = await render()
    const whileRead = upgradeItemIn(sidebarIn(container))
    await act(async () => reads.release())
    await settle()

    expect(whileRead).toEqual(absent)
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)
  })

  test('for a creator who has not hidden it, shows once the preferences read lands, and not while the channel on view waits on it', async () => {
    const api = installFakeApi()
    entitled(api)
    const reads = holdBoth(api, 'GET /api/me/preferences')
    const { container } = await render()
    const whileRead = upgradeItemIn(sidebarIn(container))
    await act(async () => reads.release())
    await settle()

    expect(whileRead).toEqual(absent)
    expect(upgradeItemIn(sidebarIn(container)).link).toBeDefined()
  })

  // A failed read cannot tell whether the creator hid it, so it stays hidden for the visit.
  test('is absent after a failed preferences read, for a creator who hid it', async () => {
    const api = installFakeApi({ upgradePromptDismissed: true })
    entitled(api)
    // StrictMode sends each read twice.
    for (let read = 0; read < 2; read += 1) api.failNext('GET /api/me/preferences')
    const { container } = await render()

    expect(sidebarIn(container)).not.toBeNull()
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)
  })

  // A failed read leaves the dismissal unknown; a reset clears it on the server, so the item is due.
  test('after a failed preferences read, "Reset preferences" on Settings brings the item back', async () => {
    const api = installFakeApi({ upgradePromptDismissed: true })
    entitled(api)
    for (let read = 0; read < 2; read += 1) api.failNext('GET /api/me/preferences')
    const { container } = await render('settings')
    // It comes back only after it was absent.
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)

    await click(buttonNamed(container, 'Reset preferences'))

    expect(api.preferences).toEqual(everythingSaved)
    expect(upgradeItemIn(sidebarIn(container)).link).toBeDefined()
  })

  test("a failed save of its hide button brings the item back with the failed save's notice", async () => {
    const api = installFakeApi()
    entitled(api)
    const { container } = await render()
    const { hide } = upgradeItemIn(sidebarIn(container))
    if (!hide) throw new Error('No hide button on view')
    const held = api.hold(savePreferences)

    await click(hide)
    // The item comes back only after it went.
    expect(upgradeItemIn(sidebarIn(container)).hide).toBeUndefined()
    await act(async () => held.fail())
    await settle()

    expect(upgradeItemIn(sidebarIn(container)).link).toBeDefined()
    expect(toastText()).toBe(failedSaveNotice)
  })

  test('"Reset preferences" brings back an item dismissed before the screen opened', async () => {
    const api = installFakeApi({ upgradePromptDismissed: true })
    entitled(api)
    const { container } = await render('settings')
    // The item comes back only after it was absent.
    expect(upgradeItemIn(sidebarIn(container))).toEqual(absent)

    await click(buttonNamed(container, 'Reset preferences'))

    expect(upgradeItemIn(sidebarIn(container)).link).toBeDefined()
  })

  test('the support item and the Upgrade item hide apart', async () => {
    const api = installFakeApi({ supportPromptDismissed: true })
    entitled(api)
    api.support = { link: 'https://buy.stripe.com/test_00g3cd', prompt: true }
    const { container } = await render()

    expect(upgradeItemIn(sidebarIn(container)).link).toBeDefined()
    expect(sidebarIn(container)?.textContent).not.toContain(supportHeading)
  })

  test('collapsed, the item keeps its icon link and its name, and shows no hide button', async () => {
    const api = installFakeApi({ sidebarOpen: false })
    entitled(api)
    const { container } = await render()

    const { link, hide } = upgradeItemIn(sidebarIn(container))
    expect(link?.getAttribute('href')).toBe('/upgrade')
    expect(hide).toBeUndefined()
  })

  test('is absent for a creator with no channel, whom the sidebar does not show', async () => {
    const api = installFakeApi()
    entitled(api)
    api.channels = []
    const { container } = await render()

    expect(sidebarIn(container)).toBeNull()
    expect(container.textContent).not.toContain(upgradeLinkText)
  })

  describe("in the header's Menu below 48rem", () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test('shows the item with its "Hide"; a click opens the upgrade screen, closes the panel and sends upgrade_link_clicked from the menu', async () => {
      const api = installFakeApi()
      entitled(api)
      const shown = await render(query)
      const panel = await openMenuPanel(shown.container)
      const { link, hide } = upgradeItemIn(panel)
      if (!link) throw new Error('No Upgrade item in the Menu panel')
      expect(link.getAttribute('href')).toBe(`/upgrade${query}`)
      expect(hide?.textContent).toBe(hideSupportText)
      vi.mocked(track).mockClear()

      await click(link)

      expect(shown.address()).toBe(`upgrade${query}`)
      expect(menuStateIn(shown.container)).toEqual(menuClosed)
      expect(vi.mocked(track).mock.calls[0]).toEqual([
        { name: 'upgrade_link_clicked', source: 'menu' },
      ])
    })

    test('its "Hide" removes the item, sends upgrade_prompt_dismissed, and the panel stays open with focus on its nav', async () => {
      const api = installFakeApi()
      entitled(api)
      const { container } = await render()
      const panel = await openMenuPanel(container)
      const hide = buttonLabelled(panel, hideUpgradeLabel)
      hide.focus()
      vi.mocked(track).mockClear()

      await click(hide)

      expect(upgradeItemIn(panel)).toEqual(absent)
      expect(api.preferences).toEqual({ ...everythingSaved, upgradePromptDismissed: true })
      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'upgrade_prompt_dismissed' }]])
      expect(menuStateIn(container)).toEqual(menuOpen)
      expect(document.activeElement).toBe(menuNavIn(panel))
    })

    test('is absent from the panel for a paid channel', async () => {
      const api = installFakeApi()
      entitled(api, { tier: 'paid', canSubscribe: false })
      const { container } = await render()

      expect(upgradeItemIn(await openMenuPanel(container))).toEqual(absent)
    })
  })
})

// creator-analytics#907: the homepage's "Subscribe" opens /app/upgrade, which a signed-out visitor
// reaches through the web app's sign-in and a new one through the connect step too. The API's
// sign-in and connect tests follow the redirects; these show what the web app asks for.
describe('the way to the upgrade screen from the homepage (creator-analytics#907)', () => {
  /** The POSTs the app made since `before`, each as its path and query. */
  function postsSince(api: FakeApi, before: number): string[] {
    return api.requests
      .slice(before)
      .filter(({ method }) => method === 'POST')
      .map(({ path, query }) => `${path}${query.size > 0 ? `?${query}` : ''}`)
  }

  // Its sign-in takes a new visitor straight on to Google's connect consent, so the screen must
  // say what the connection reads first, as the signed-out screen does at /app (review of
  // creator-analytics#907).
  test('signed out on the upgrade screen, the sign-in screen carries the connection consent text, word for word, and the Terms line', async () => {
    const api = installFakeApi()
    const { container } = await renderSignedOut(api, 'upgrade')

    const section = container.querySelector('section.consent')
    expect({
      heading: section?.querySelector('h2')?.textContent,
      paragraphs: [...(section?.querySelectorAll('p') ?? [])].map(({ textContent }) => textContent),
      signIn: buttonNamed(container, 'Sign in with Google').type,
      terms: container.querySelector('p.notice a[href="/terms"]')?.textContent,
    }).toEqual({
      heading: signedOutConsent.heading,
      paragraphs: [...signedOutConsent.paragraphs, signedOutConsent.closing],
      signIn: 'button',
      terms: 'Terms',
    })
  })

  test.each([
    ['the upgrade screen', 'upgrade', '/api/auth/sign-in/google?then=connect&landing=upgrade'],
    ['the channel screen', '', '/api/auth/sign-in/google?then=connect'],
  ])(
    'signed out on %s, "Sign in with Google" asks the API for a sign-in that lands there',
    async (_screen, address, signIn) => {
      const api = installFakeApi()
      const { container } = await renderSignedOut(api, address)
      const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
      const before = api.requests.length

      try {
        await click(buttonNamed(container, 'Sign in with Google'))

        expect(postsSince(api, before)).toEqual([signIn])
        expect(assign.mock.calls).toEqual([[fakeGoogleUrl]])
      } finally {
        assign.mockRestore()
      }
    },
  )

  test.each([
    ['the upgrade screen', 'upgrade', '/api/channels/connect?landing=upgrade'],
    ['the channel screen', '', '/api/channels/connect'],
  ])(
    'with no channel on %s, the connect from the empty state asks the API for a connect that lands there',
    async (_screen, address, connect) => {
      const api = installFakeApi()
      api.channels = []
      const { container } = await render(address)
      const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

      try {
        await click(buttonNamed(container, 'Connect a channel'))
        const before = api.requests.length
        await click(buttonNamed(container, 'Continue to Google'))

        expect(postsSince(api, before)).toEqual([connect])
        expect(assign.mock.calls).toEqual([[fakeGoogleUrl]])
      } finally {
        assign.mockRestore()
      }
    },
  )

  test('signed in, the upgrade screen with no channel named opens for the channel the app opens first', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel]
    const { container } = await render('upgrade')

    expect(container.querySelector('h1')?.textContent).toBe(upgradeText.heading)
    expect(
      api.requests.filter(({ path }) => path.endsWith('/upgrade')).map(({ path }) => path),
    ).toContain(`/api/channels/${fakeChannel.id}/upgrade`)
    expect(
      api.requests.some(({ path }) => path === `/api/channels/${anotherChannel.id}/upgrade`),
    ).toBe(false)
  })
})

describe('the feedback form (creator-analytics#582)', () => {
  test.each([
    ['the channel screen', '', 'feedback'],
    ['the upgrade screen', 'upgrade', 'feedback'],
  ])(
    'a creator with no channel opens the form from a link beside "Connect a channel" on %s (stillstats#750)',
    async (_screen, address, form) => {
      const api = installFakeApi()
      api.channels = []
      const shown = await render(address)
      const connect = buttonNamed(shown.container, 'Connect a channel')
      const main = connect.closest('main')
      if (!main) throw new Error('"Connect a channel" is outside the main region')

      await click(linkNamed(main, sendFeedbackText))

      expect(shown.address().split('?')[0]).toBe(form)
      expect(topHeadingIn(shown.container)).toBe(sendFeedbackText)
      expect(buttonNamed(shown.container, sendText)).toBeInstanceOf(HTMLButtonElement)
    },
  )

  test("from 48rem, the footer's item opens the form, and the item is current there", async () => {
    installFakeApi()
    const shown = await render('audience?window=last90')
    const footer = sidebarIn(shown.container)?.querySelector<HTMLElement>(
      '[data-slot="sidebar-footer"]',
    )
    if (!footer) throw new Error('No footer in the sidebar')

    await click(linkNamed(footer, sendFeedbackText))

    expect(shown.address()).toBe('feedback?window=last90&screen=audience')
    expect(topHeadingIn(shown.container)).toBe(sendFeedbackText)
    expect(currentSidebarLinks(shown.container)).toEqual([sendFeedbackText])
  })

  test("opened from a video's page, a send carries the video's page as its screen", async () => {
    const api = installFakeApi()
    const shown = await render(`videos/${fakeVideo.id}`)

    await click(sidebarLink(shown.container, sendFeedbackText))
    await fillFeedback(shown.container, 'An idea', 'Sort by likes')
    await click(buttonNamed(shown.container, sendText))

    expect(shown.address()).toBe('feedback?screen=video_detail')
    expect(feedbackSentTo(api)).toEqual([
      { type: 'idea', text: 'Sort by likes', screen: 'video_detail', appVersion: '2026.11.9' },
    ])
  })

  test.for([
    ['a version', '2026.11.9'],
    ['no version', null],
  ] as const)(
    'with %s in the build, the form shows neither the screen nor a version, and a send still carries both the screen and the version the build has',
    async ([, version]) => {
      const api = installFakeApi()
      if (version === null) {
        api.clientSettings = { ...api.clientSettings, version: null, releasePath: null }
      }
      const { container } = await render('feedback?screen=audience')

      const formText = container.querySelector('form')?.textContent ?? ''
      expect(formText).not.toContain('2026.11.9')
      expect(formText).not.toContain(screenNames.audience)

      await fillFeedback(container, 'An idea', 'Sort by likes')
      await click(buttonNamed(container, sendText))

      const [sent] = feedbackSentTo(api)
      expect(sent).toStrictEqual({
        type: 'idea',
        text: 'Sort by likes',
        screen: 'audience',
        ...(version === null ? {} : { appVersion: version }),
      })
    },
  )

  test("below 48rem, the header's Menu item opens the form (creator-analytics#891)", async () => {
    setViewport({ width: 375, height: 812 })
    try {
      installFakeApi()
      const shown = await render()

      await click(linkNamed(await openMenuPanel(shown.container), sendFeedbackText))

      expect(shown.address()).toBe('feedback')
      expect(topHeadingIn(shown.container)).toBe(sendFeedbackText)
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test('opens with no type checked', async () => {
    installFakeApi()
    const { container } = await render('feedback')

    const radios = radiosIn(feedbackTypeGroupIn(container))
    expect(radios).toHaveLength(3)
    expect(radios.filter((radio) => radio.getAttribute('aria-checked') === 'true')).toEqual([])
  })

  test('the counter, in a polite live region, shows from 4,500 characters, counts down, and past the limit counts the characters over in another form', async () => {
    installFakeApi()
    const { container } = await render('feedback')

    await typeInto(feedbackTextIn(container), 'a'.repeat(4499))
    expect(counterIn(container)).toEqual({ live: 'polite', text: '' })

    await typeInto(feedbackTextIn(container), 'a'.repeat(4600))
    const under = counterIn(container)
    expect(under.live).toBe('polite')
    expect(countIn(under.text)).toBe(400)

    await typeInto(feedbackTextIn(container), 'a'.repeat(5002))
    const over = counterIn(container).text
    expect(countIn(over)).toBe(2)
    expect(formOf(over)).not.toBe(formOf(under.text))
  })

  test("the reply box opens unticked, the address holds the account's email, and the address is editable only while the box is ticked", async () => {
    installFakeApi()
    const { container } = await render('feedback')

    expect(replyBoxIn(container).checked).toBe(false)
    expect(replyAddressIn(container).value).toBe('nick@example.com')
    expect(replyAddressIn(container).disabled).toBe(true)

    await click(replyBoxIn(container))
    expect(replyAddressIn(container).disabled).toBe(false)
    await typeInto(replyAddressIn(container), 'other@example.com')
    expect(replyAddressIn(container).value).toBe('other@example.com')
  })

  test('an invalid reply address shows its error, tied to the field and announced, and sends nothing', async () => {
    const api = installFakeApi()
    const { container } = await render('feedback')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    await click(replyBoxIn(container))
    await typeInto(replyAddressIn(container), 'nick@')

    await click(buttonNamed(container, sendText))

    const field = replyAddressIn(container)
    const error = container.ownerDocument.getElementById(
      field.getAttribute('aria-describedby') ?? '',
    )
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(error?.textContent).toBe(invalidAddressText)
    expect(error?.getAttribute('role')).toBe('alert')
    expect(feedbackSentTo(api)).toEqual([])
  })

  test('a send with no type sends nothing, and the alert says what is missing', async () => {
    const api = installFakeApi()
    const { container } = await render('feedback')
    await typeInto(feedbackTextIn(container), 'Sort by likes')

    await click(buttonNamed(container, sendText))

    expect(alertOf(container)).toBe(incompleteText)
    expect(feedbackSentTo(api)).toEqual([])
  })

  test('a send posts the type, the text and the screen, with no reply address, and the thank-you line takes the form’s place', async () => {
    const api = installFakeApi()
    const { container } = await render('feedback?screen=settings')
    await fillFeedback(container, 'Something is wrong', 'The chart is blank')

    await click(buttonNamed(container, sendText))

    expect(feedbackSentTo(api)).toEqual([
      {
        type: 'something_wrong',
        text: 'The chart is blank',
        screen: 'settings',
        appVersion: '2026.11.9',
      },
    ])
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('.feedback-thanks')?.textContent).toBe(feedbackThanksText)
  })

  test('after a send, Reset form brings back an empty form on the same screen, with focus on its first control', async () => {
    installFakeApi()
    const shown = await render('feedback?screen=settings')
    const { container } = shown
    await click(replyBoxIn(container))
    await typeInto(replyAddressIn(container), 'other@example.com')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    await click(buttonNamed(container, sendText))

    await click(buttonNamed(container, resetFormText))

    expect(container.querySelector('form')).not.toBeNull()
    expect(container.querySelector('.feedback-thanks')).toBeNull()
    const radios = radiosIn(feedbackTypeGroupIn(container))
    expect(radios.filter((radio) => radio.getAttribute('aria-checked') === 'true')).toEqual([])
    expect(feedbackTextIn(container).value).toBe('')
    expect(replyBoxIn(container).checked).toBe(false)
    expect(replyAddressIn(container).value).toBe('nick@example.com')
    expect(replyAddressIn(container).disabled).toBe(true)
    expect(container.ownerDocument.activeElement).toBe(radios[0])
    expect(shown.address()).toBe('feedback?screen=settings')
  })

  test('a second send from the reset form posts again with the same screen', async () => {
    const api = installFakeApi()
    const { container } = await render('feedback?screen=settings')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    await click(buttonNamed(container, sendText))
    await click(buttonNamed(container, resetFormText))

    await fillFeedback(container, 'Other', 'Hello again')
    await click(buttonNamed(container, sendText))

    expect(feedbackSentTo(api)).toEqual([
      { type: 'idea', text: 'Sort by likes', screen: 'settings', appVersion: '2026.11.9' },
      { type: 'other', text: 'Hello again', screen: 'settings', appVersion: '2026.11.9' },
    ])
    expect(container.querySelector('.feedback-thanks')?.textContent).toBe(feedbackThanksText)
  })

  // Each send is its own POST, which the API counts toward the daily limit in its database
  // (apps/api/src/feedback.test.ts holds the count), so the fake refuses the second as the API would.
  test('a second send refused for the daily limit shows the daily-limit alert and keeps its text', async () => {
    const api = installFakeApi()
    const { container } = await render('feedback?screen=settings')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    await click(buttonNamed(container, sendText))
    await click(buttonNamed(container, resetFormText))
    await fillFeedback(container, 'Other', 'Hello again')
    api.failNext('POST /api/feedback', { status: 429, body: { error: 'rate_limited' } })

    await click(buttonNamed(container, sendText))

    expect(alertOf(container)).toBe(dailyLimitText)
    expect(feedbackTextIn(container).value).toBe('Hello again')
    expect(container.querySelector('.feedback-thanks')).toBeNull()
  })

  test('Reset form sends no event', async () => {
    installFakeApi()
    const { container } = await render('feedback')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    await click(buttonNamed(container, sendText))
    vi.mocked(track).mockClear()

    await click(buttonNamed(container, resetFormText))

    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })

  test('with the box ticked, a send posts the reply address', async () => {
    const api = installFakeApi()
    const { container } = await render('feedback')
    await fillFeedback(container, 'Other', 'Hello')
    await click(replyBoxIn(container))

    await click(buttonNamed(container, sendText))

    expect(feedbackSentTo(api)).toEqual([
      {
        type: 'other',
        text: 'Hello',
        screen: 'video_list',
        appVersion: '2026.11.9',
        replyTo: 'nick@example.com',
      },
    ])
  })

  test.for([
    ['a dropped connection', 'network', failedSendText],
    ['the daily limit', { status: 429, body: { error: 'rate_limited' } }, dailyLimitText],
    ['a refused body', { status: 400, body: { error: 'invalid_feedback_text' } }, failedSendText],
  ] as const)('on %s, the text stays and the alert says why', async ([, how, alert]) => {
    const api = installFakeApi()
    const { container } = await render('feedback')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    api.failNext('POST /api/feedback', how)

    await click(buttonNamed(container, sendText))

    expect(alertOf(container)).toBe(alert)
    expect(feedbackTextIn(container).value).toBe('Sort by likes')
    expect(container.querySelector('.feedback-thanks')).toBeNull()
  })

  test('opened under StrictMode, sends feedback_opened once, and a send feedback_sent once with its type, neither with the text, the reply address or an account ID', async () => {
    installFakeApi()
    vi.mocked(track).mockClear()
    const { container } = await render('feedback')
    await fillFeedback(container, 'An idea', 'Sort by likes')
    await click(replyBoxIn(container))

    await click(buttonNamed(container, sendText))

    const events = vi.mocked(track).mock.calls.map(([event]) => event)
    expect(events.filter(({ name }) => name.startsWith('feedback_'))).toEqual([
      { name: 'feedback_opened' },
      { name: 'feedback_sent', type: 'idea' },
    ])
    expect(JSON.stringify(events)).not.toMatch(/Sort by likes|nick@example\.com|user-/)
  })

  test("a click on the sidebar's item opens the form and sends feedback_opened once", async () => {
    installFakeApi()
    const { container } = await render()
    vi.mocked(track).mockClear()

    await click(sidebarLink(container, sendFeedbackText))

    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'feedback_opened' }]])
  })
})

const scriptPayload = '<script>alert(1)</script>'

const imagePayload = '<img src=x onerror=alert(1)>@example.com'

/** Two messages, newest first: one open with every field, one "Done" with no version or address. */
function adminMessages(): AdminFeedbackMessage[] {
  return [
    {
      id: '11111111-1111-4111-8111-111111111111',
      type: 'something_wrong',
      text: 'The chart is blank\non Audience',
      screen: 'audience',
      appVersion: '2026.11.9',
      replyTo: 'reply@example.com',
      createdAt: '2026-11-15T12:05:00.000Z',
      doneAt: null,
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      type: 'idea',
      text: 'Sort by likes',
      screen: 'video_detail',
      appVersion: null,
      replyTo: null,
      createdAt: '2026-11-14T09:30:00.000Z',
      doneAt: '2026-11-14T10:00:00.000Z',
    },
  ]
}

/** Each message on the admin screen as its fields' labels and texts, and its "Done" state. */
function adminMessagesIn(container: HTMLElement) {
  return [...container.querySelectorAll('article')].map((article) => ({
    fields: [...article.querySelectorAll('dt')].map((term) => [
      term.textContent,
      term.nextElementSibling?.textContent,
    ]),
    done: doneBoxIn(article).checked,
  }))
}

function doneBoxIn(article: Element): HTMLInputElement {
  const label = [...article.querySelectorAll('label')].find((each) => each.textContent === doneText)
  const box = label && article.ownerDocument.getElementById(label.htmlFor)
  if (!(box instanceof HTMLInputElement)) throw new Error('No "Done" box in the message')
  return box
}

function articleAt(container: HTMLElement, place: number): HTMLElement {
  const article = container.querySelectorAll<HTMLElement>('article')[place]
  if (!article) throw new Error(`No message at ${place}`)
  return article
}

function openOnlyBoxIn(container: HTMLElement): HTMLInputElement {
  const label = [...container.querySelectorAll('label')].find(
    (each) => each.textContent === openOnlyText,
  )
  const box = label && container.ownerDocument.getElementById(label.htmlFor)
  if (!(box instanceof HTMLInputElement)) throw new Error('No open filter')
  return box
}

/** The query of each read of the list, oldest first. StrictMode sends the first read twice. */
function adminReadsOf(api: FakeApi): string[] {
  return api.requests
    .filter(({ method, path }) => method === 'GET' && path === '/api/admin/feedback')
    .map(({ query }) => query.toString())
}

function doneSavesOf(api: FakeApi): string[] {
  return api.requests
    .filter(({ path }) => path.endsWith('/done'))
    .map(({ method, path }) => `${method} ${path}`)
}

// Limits: happy-dom evaluates no stylesheet and runs no screen reader, so no test here shows the
// text's line breaks on screen (`white-space: pre-wrap`) or what VoiceOver reads for a "Done" box's
// description. The browser walk finds both payloads as text in Chrome under the page's policy, and
// Nick checks the screen's look at /app/admin/feedback.
describe('the admin feedback screen (creator-analytics#583)', () => {
  test('lists the messages in the order the API answers, each with its type, time sent, screen, version, reply address, text and "Done" state', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')

    expect(topHeadingIn(container)).toBe(adminFeedbackHeading)
    expect(adminMessagesIn(container)).toEqual([
      {
        fields: [
          ['Type', 'Something is wrong'],
          ['Sent', sentTextOf('2026-11-15T12:05:00.000Z')],
          ['Screen', 'Audience'],
          ['Version', '2026.11.9'],
          ['Reply address', 'reply@example.com'],
          ['Message', 'The chart is blank\non Audience'],
        ],
        done: false,
      },
      {
        fields: [
          ['Type', 'An idea'],
          ['Sent', sentTextOf('2026-11-14T09:30:00.000Z')],
          ['Screen', "a video's page"],
          ['Version', 'No version'],
          ['Reply address', 'No reply address'],
          ['Message', 'Sort by likes'],
        ],
        done: true,
      },
    ])
    expect(adminReadsOf(api)).toEqual(['page=1', 'page=1'])
  })

  test('each "Done" box is described by its message\'s type and time sent', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')

    const box = doneBoxIn(articleAt(container, 1))
    const description = container.ownerDocument.getElementById(
      box.getAttribute('aria-describedby') ?? '',
    )

    expect(description?.textContent).toBe(`An idea, ${sentTextOf('2026-11-14T09:30:00.000Z')}`)
  })

  test('a tick of "Done" sends PUT and a clear sends DELETE, and each box shows the state the API answers', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')

    await click(doneBoxIn(articleAt(container, 0)))
    await click(doneBoxIn(articleAt(container, 1)))

    expect(doneSavesOf(api)).toEqual([
      'PUT /api/admin/feedback/11111111-1111-4111-8111-111111111111/done',
      'DELETE /api/admin/feedback/22222222-2222-4222-8222-222222222222/done',
    ])
    expect(adminMessagesIn(container).map(({ done }) => done)).toEqual([true, false])
    expect(api.adminFeedback?.map(({ doneAt }) => doneAt)).toEqual([fakeDoneAt, null])
    expect(alertOf(container)).toBeNull()
  })

  test.for([
    ['a refusal', 'status'],
    ['an unknown message', { status: 404, body: { error: 'not_found' } }],
    ['a dropped connection', 'network'],
  ] as const)('on %s, a "Done" change keeps the old state and alerts', async ([, how]) => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')
    api.failNext('PUT /api/admin/feedback/11111111-1111-4111-8111-111111111111/done', how)

    await click(doneBoxIn(articleAt(container, 0)))

    expect(doneBoxIn(articleAt(container, 0)).checked).toBe(false)
    expect(alertOf(container)).toBe(doneFailedText)
  })

  test('the open filter starts unticked, and a tick asks for the open messages only', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')
    expect(openOnlyBoxIn(container).checked).toBe(false)

    await click(openOnlyBoxIn(container))

    expect(adminReadsOf(api)).toEqual(['page=1', 'page=1', 'page=1&open=true'])
    expect(adminMessagesIn(container)).toHaveLength(1)
    expect(container.querySelector('article dd')?.textContent).toBe('Something is wrong')
  })

  test('with more than one page, "Older" asks for the next page', async () => {
    const api = installFakeApi()
    const [first] = adminMessages()
    if (!first) throw new Error('No message')
    api.adminFeedback = Array.from({ length: 51 }, (_, place) => ({
      ...first,
      id: `00000000-0000-4000-8000-${String(place).padStart(12, '0')}`,
      text: `Message ${51 - place}`,
    }))
    const { container } = await render('admin/feedback')
    expect(adminMessagesIn(container)).toHaveLength(50)

    await click(buttonNamed(container, olderText))

    expect(adminReadsOf(api)).toEqual(['page=1', 'page=1', 'page=2'])
    expect(
      [...container.querySelectorAll('.admin-feedback-text dd')].map((each) => each.textContent),
    ).toEqual(['Message 1'])
  })

  test('with one page, shows no paging', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')

    expect(buttonsNamed(container, olderText)).toEqual([])
    expect(buttonsNamed(container, newerText)).toEqual([])
  })

  test('with no message, says so', async () => {
    const api = installFakeApi()
    api.adminFeedback = []
    const { container } = await render('admin/feedback')

    expect(container.querySelector('.admin-feedback')?.textContent).toContain(noMessagesText)
    expect(container.querySelectorAll('article')).toHaveLength(0)
  })

  test('a <script> and an <img onerror> payload in the text and in the reply address show as their literal text, and add no element', async () => {
    const api = installFakeApi()
    const [first, second] = adminMessages()
    if (!first || !second) throw new Error('No message')
    api.adminFeedback = [
      { ...first, text: scriptPayload, replyTo: imagePayload },
      { ...second, text: imagePayload, replyTo: scriptPayload },
    ]
    const { container } = await render('admin/feedback')

    const texts = adminMessagesIn(container).map(({ fields }) =>
      Object.fromEntries(
        fields.filter(([label]) => label === 'Message' || label === 'Reply address'),
      ),
    )
    expect(texts).toEqual([
      { 'Reply address': imagePayload, Message: scriptPayload },
      { 'Reply address': scriptPayload, Message: imagePayload },
    ])
    const screen = container.querySelector('.admin-feedback')
    expect(screen?.querySelectorAll('script, img')).toHaveLength(0)
    expect(screen?.querySelectorAll('a[href^="mailto:"]')).toHaveLength(0)
  })

  test('a creator the API answers 404, as it does anyone not on the allowlist, sees the not-found screen and nothing of the admin screen', async () => {
    const api = installFakeApi()
    const shown = await render('admin/feedback?window=last90')

    expect(topHeadingIn(shown.container)).toBe(notFoundHeading)
    expect(shown.container.textContent).not.toContain(adminFeedbackHeading)
    expect(shown.container.querySelectorAll('article')).toHaveLength(0)
    expect(adminReadsOf(api)).toEqual(['page=1', 'page=1'])

    await click(linkNamed(shown.container, notFoundLinkText))

    expect(shown.address()).toBe('?window=last90')
  })

  test('shows no heading while the list is read', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const held = holdBoth(api, 'GET /api/admin/feedback')
    const { container } = await render('admin/feedback')

    expect(container.querySelector('h1')).toBeNull()
    expect(container.querySelector('.admin-feedback[aria-busy="true"]')).not.toBeNull()

    held.release()
    await settle()
    expect(topHeadingIn(container)).toBe(adminFeedbackHeading)
  })

  test('the sidebar links nothing to it, and marks no link current there', async () => {
    const api = installFakeApi()
    api.adminFeedback = adminMessages()
    const { container } = await render('admin/feedback')

    const sidebar = sidebarIn(container)
    expect(sidebar).not.toBeNull()
    expect(sidebar?.querySelectorAll('a[href*="admin"]')).toHaveLength(0)
    expect(currentSidebarLinks(container)).toEqual([])
  })
})
