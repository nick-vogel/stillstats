// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import type { ListedChannel } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { accountRowLabelOf, settingsItem } from './account-menu.ts'
import { track } from './analytics.ts'
import {
  accessibleNameOf,
  accountMenu,
  anotherChannel,
  applyLayout,
  avatarIn,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  cardPlace,
  checkedTheme,
  choose,
  click,
  clickLeftToTheBrowser,
  currentSidebarLinks,
  forgetRendered,
  getMoreViewsLabel,
  groupNamed,
  holdBoth,
  inDocumentOrder,
  linkLabelled,
  linkNamed,
  listRoute,
  menuButtonIn,
  menuButtonOrNullIn,
  menuClosed,
  menuItemNamed,
  menuItems,
  menuNavIn,
  menuOpen,
  menuPanelIn,
  menuStateIn,
  modifiedClick,
  navNamesIn,
  openAccountMenu,
  openMenuFrom,
  openMenuPanel,
  pageTheme,
  pickerOptions,
  pickInSidebar,
  press,
  pressToActivate,
  render,
  savePreferences,
  savesOf,
  savesSince,
  selectNamed,
  setAppHooks,
  setViewport,
  sidebarIn,
  sidebarLink,
  sidebarNavIn,
  sidebarOpen,
  sidebarPickerIn,
  sidebarPickersIn,
  sidebarToggleIn,
  sidebarToggleOrNullIn,
  toastText,
  topHeadingIn,
} from './app-test-kit.ts'
import { audienceHeading } from './audience.ts'
import { pickerLabel } from './channel-picker.ts'
import { customRangeText, prefillOf } from './custom-range.ts'
import { fakeBounds, fakeChannel, fakeVideo, installFakeApi, settle } from './fake-api.ts'
import { sendFeedbackText } from './feedback.ts'
import { layoutItemText } from './layout-dialog.ts'
import { everythingSaved, revenueOnlySaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'
import { longDateOf } from './processing.ts'
import { comparisonText } from './retention-comparison.ts'
import { defaultRoute } from './route.ts'
import { themeLabel, themeOptions } from './settings.ts'
import { settingsName } from './settings-name.ts'
import {
  audienceLinkText,
  channelIconLabelOf,
  expandSidebarLabel,
  retentionLinkText,
  sidebarLabel,
  videosLinkText,
  whatsNewLinkText,
  yearReportLinkText,
} from './sidebar.ts'
import { hideSupportLabel, hideSupportText, supportHeading } from './support.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

describe('the account menu', () => {
  function expectClosedToAvatar(container: HTMLElement) {
    expect(accountMenu()).toBeNull()
    expect(avatarIn(container).getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(avatarIn(container))
  }

  /** Opens the menu from the avatar and puts focus on its Settings item, away from the avatar. */
  async function openedWithFocusInside() {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)
    act(() => menuItemNamed(settingsItem).focus())
    expect(document.activeElement).toBe(menuItemNamed(settingsItem))
    return container
  }

  test('opens from the avatar, a button named Settings, as a menu the avatar says it opened', async () => {
    installFakeApi()
    const { container } = await render()
    const avatar = avatarIn(container)
    expect(avatar.getAttribute('aria-haspopup')).toBe('menu')
    expect(avatar.getAttribute('aria-expanded')).toBe('false')
    expect(accountMenu()).toBeNull()

    await openMenuFrom(container)

    expect(avatar.getAttribute('aria-expanded')).toBe('true')
    expect(accountMenu()).not.toBeNull()
  })

  test('the avatar shows the first letter of the email, not of the name', async () => {
    installFakeApi()
    const { container } = await render()

    expect(avatarIn(container).querySelector('.avatar')?.textContent).toBe('N')
  })

  /** The open menu's items' accessible names, in order. */
  const itemNames = [
    settingsItem,
    'Mid-Roll Manager (opens in a new tab)',
    'Sign out',
    'Version 2026.11.9',
  ]

  test('opens with a header of the avatar letter and the email, a label, not an item, then Settings, a separator, the Theme group, a separator, the free tools, a separator, Sign out and the version', async () => {
    installFakeApi()
    const { container } = await render()

    const menu = await openMenuFrom(container)

    expect([...menu.children].map((each) => each.getAttribute('role'))).toEqual([
      'group',
      'separator',
      'group',
      'separator',
      'group',
      'separator',
      'menuitem',
      'menuitem',
    ])
    expect(menuItems().map((each) => accessibleNameOf(each, true))).toEqual(itemNames)
    const [account, , theme, , tools] = menu.children
    expect(theme).toBe(groupNamed(menu, 'group', themeLabel))
    const header = account?.querySelector(`#${account.getAttribute('aria-labelledby')}`)
    expect({
      header: [...(header?.children ?? [])].map((each) => ({
        avatar: each.matches('.avatar[aria-hidden="true"]'),
        text: each.textContent,
      })),
      items: [...(account?.querySelectorAll('[role="menuitem"]') ?? [])].map((each) =>
        accessibleNameOf(each, true),
      ),
    }).toEqual({
      header: [
        { avatar: true, text: 'N' },
        { avatar: false, text: 'nick@example.com' },
      ],
      items: [settingsItem],
    })
    expect(menuItems().some((each) => each.textContent?.includes('nick@example.com'))).toBe(false)
    expect(tools).toBe(groupNamed(menu, 'group', 'Free tools from the maker of Stillstats'))
    expect(
      [...(tools?.querySelectorAll('[role="menuitem"]') ?? [])].map((each) => each.textContent),
    ).toEqual(['Mid-Roll Manager'])
  })

  test('every item carries an icon hidden from a screen reader, and keeps its name', async () => {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)

    expect(
      menuItems().map((each) => [
        accessibleNameOf(each, true),
        each.querySelectorAll('svg').length,
        each.querySelectorAll('svg[aria-hidden="true"]').length,
      ]),
    ).toEqual(itemNames.map((name) => [name, 1, 1]))
  })

  test('links each free tool to its nlvogel.com page, in a new tab', async () => {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)

    const links = ['Mid-Roll Manager'].map((name) => {
      const item = menuItemNamed(`${name} (opens in a new tab)`)
      return {
        tag: item.tagName,
        href: item.getAttribute('href'),
        target: item.getAttribute('target'),
        rel: item.getAttribute('rel'),
      }
    })
    expect(links).toEqual([
      {
        tag: 'A',
        href: 'https://nlvogel.com/tools/mid-roll-manager',
        target: '_blank',
        rel: 'noopener',
      },
    ])
  })

  /** The open menu's last item, as a link: its name, where it goes and whether a new tab. */
  function lastItemLink() {
    const item = menuItems().at(-1)
    return {
      tag: item?.tagName,
      name: item && accessibleNameOf(item, true),
      href: item?.getAttribute('href'),
      target: item?.getAttribute('target'),
    }
  }

  test('ends with the version, after Sign out, linked to its release page in the same tab', async () => {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)

    expect(lastItemLink()).toEqual({
      tag: 'A',
      name: 'Version 2026.11.9',
      href: '/releases/2026.11.9',
      target: null,
    })
  })

  describe('below 48rem, from the header', () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test('ends with the version, linked to its release page', async () => {
      installFakeApi()
      const { container } = await render()
      const header = container.querySelector<HTMLElement>('header')
      if (!header) throw new Error('No header')
      await openMenuFrom(header)

      expect(lastItemLink()).toEqual({
        tag: 'A',
        name: 'Version 2026.11.9',
        href: '/releases/2026.11.9',
        target: null,
      })
    })
  })

  test('the version line shows the version alone, on staging and on production', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, environment: 'staging' }
    const staging = await render()
    await openMenuFrom(staging.container)
    const onStaging = menuItems().at(-1)?.textContent
    staging.unmount()
    forgetRendered()

    const production = installFakeApi()
    production.clientSettings = { ...production.clientSettings, environment: 'production' }
    const { container } = await render()
    await openMenuFrom(container)
    const onProduction = menuItems().at(-1)?.textContent

    expect({ onStaging, onProduction }).toEqual({
      onStaging: 'Version 2026.11.9',
      onProduction: 'Version 2026.11.9',
    })
  })

  test('with no version in the build, ends with Sign out', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, version: null, releasePath: null }
    const { container } = await render()
    await openMenuFrom(container)

    expect(menuItems().at(-1)?.textContent).toBe('Sign out')
  })

  test('with the client settings unread, ends with Sign out', async () => {
    const api = installFakeApi()
    api.failNext('GET /api/client-settings')
    const { container } = await render()
    await openMenuFrom(container)

    expect(menuItems().at(-1)?.textContent).toBe('Sign out')
  })

  test('choosing the version leaves the link to the browser and sends no event', async () => {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)
    vi.mocked(track).mockClear()
    // happy-dom follows a link no handler prevented, so the test prevents it, after recording
    // whether the app left the default to the browser, as the tool link test does.
    let leftToTheBrowser = false
    const keepPage = (event: Event) => {
      leftToTheBrowser = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener('click', keepPage)

    try {
      await click(menuItemNamed('Version 2026.11.9'))
    } finally {
      document.removeEventListener('click', keepPage)
    }

    expect(leftToTheBrowser).toBe(true)
    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })

  test('the arrow keys move focus between the items, the Theme items among them, past the header, the group labels and the separators', async () => {
    await openedWithFocusInside()

    const reached = []
    for (let step = 0; step < 5; step++) {
      await press('ArrowDown')
      reached.push(accessibleNameOf(document.activeElement as Element, true))
    }
    await press('ArrowUp')
    reached.push(accessibleNameOf(document.activeElement as Element, true))

    expect(reached).toEqual([
      ...themeOptions.map(({ label }) => label),
      'Mid-Roll Manager (opens in a new tab)',
      'Sign out',
      'Mid-Roll Manager (opens in a new tab)',
    ])
  })

  test.each([
    { key: 'ArrowDown', name: 'ArrowDown', clicksOn: null },
    { key: 'Enter', name: 'Enter', clicksOn: 'keydown' },
    { key: ' ', name: 'Space', clicksOn: 'keyup' },
  ] as const)(
    'opens from the focused avatar on $name with focus on Settings, and the arrow keys reach Sign out',
    async ({ key, clicksOn }) => {
      installFakeApi()
      const { container } = await render()
      const avatar = avatarIn(container)
      act(() => avatar.focus())

      // A browser sends a focused button's keys to it, and activates it with a click whose
      // detail is 0 (on Enter's keydown, on Space's keyup) unless a handler prevents the key.
      await act(async () => {
        const keptDown = avatar.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        )
        const activate = () =>
          avatar.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }),
          )
        if (clicksOn === 'keydown' && keptDown) activate()
        const keptUp = avatar.dispatchEvent(
          new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }),
        )
        if (clicksOn === 'keyup' && keptDown && keptUp) activate()
      })
      await settle()

      expect(accountMenu()).not.toBeNull()
      expect(document.activeElement).toBe(menuItemNamed(settingsItem))
      // Past the three Theme items and the one free tool.
      for (let step = 0; step < 5; step++) await press('ArrowDown')
      expect(document.activeElement).toBe(menuItemNamed('Sign out'))
    },
  )

  test('closes on Escape, and focus goes back to the avatar', async () => {
    const container = await openedWithFocusInside()

    await press('Escape')

    expectClosedToAvatar(container)
  })

  test('closes on a press on nothing outside it, and focus goes back to the avatar', async () => {
    const container = await openedWithFocusInside()

    await act(async () => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      // A browser takes focus off the item when the press lands on nothing focusable; happy-dom
      // moves no focus on a press, so the test does.
      ;(document.activeElement as HTMLElement | null)?.blur()
      document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })
    await settle()

    expectClosedToAvatar(container)
  })

  test('closes on a press on another control outside it, and focus stays on that control', async () => {
    const container = await openedWithFocusInside()
    const wordmark = container.querySelector<HTMLAnchorElement>('a.wordmark')
    if (!wordmark) throw new Error('No wordmark')
    // The press would follow the wordmark's link; this test is about the menu, so it stays put.
    wordmark.addEventListener('click', (event) => event.preventDefault())

    await act(async () => {
      wordmark.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      wordmark.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      // A browser gives the pressed control focus; happy-dom moves no focus on a press, so the test
      // does.
      wordmark.focus()
      wordmark.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      wordmark.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      wordmark.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      )
    })
    await settle()

    expect(accountMenu()).toBeNull()
    expect(avatarIn(container).getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(wordmark)
  })

  test('Settings on another screen opens Settings, with focus on its heading "Settings"', async () => {
    installFakeApi()
    const { container, address } = await render()
    await openMenuFrom(container)

    await click(menuItemNamed('Settings'))

    expect(accountMenu()).toBeNull()
    expect(address()).toBe('settings')
    const heading = container.querySelector('h1:focus')
    expect(heading?.textContent).toBe('Settings')
    expect(document.activeElement).toBe(heading)
  })

  test('Settings on the Settings screen closes the menu, with focus back on the avatar and no new history entry', async () => {
    installFakeApi()
    const { container, address } = await render('settings')
    await openMenuFrom(container)
    act(() => menuItemNamed(settingsItem).focus())
    const entries = window.history.length

    await click(menuItemNamed(settingsItem))

    expectClosedToAvatar(container)
    expect(address()).toBe('settings')
    expect(window.history.length).toBe(entries)
  })

  test.each([{ modifier: 'metaKey' }, { modifier: 'ctrlKey' }] as const)(
    'a $modifier click on Settings leaves the menu open and the page where it is, and leaves the click to the browser',
    async ({ modifier }) => {
      installFakeApi()
      const { container, address } = await render()
      await openMenuFrom(container)

      const leftToTheBrowser = await modifiedClick(menuItemNamed(settingsItem), modifier)

      expect(address()).toBe('')
      expect(accountMenu()).not.toBeNull()
      expect(leftToTheBrowser).toBe(true)
    },
  )

  test('Settings on the Settings screen closes the menu and scrolls to the top, without navigating', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')
    await openMenuFrom(container)
    const replace = vi.spyOn(window.history, 'replaceState')
    const push = vi.spyOn(window.history, 'pushState')
    const scroll = vi.spyOn(window, 'scrollTo')
    const requests = api.requests.length

    try {
      await click(menuItemNamed(settingsItem))

      expect(accountMenu()).toBeNull()
      expect(api.requests.length).toBe(requests)
      expect(push).not.toHaveBeenCalled()
      expect(replace).not.toHaveBeenCalled()
      expect(scroll).toHaveBeenCalledWith(0, 0)
    } finally {
      replace.mockRestore()
      push.mockRestore()
      scroll.mockRestore()
    }
  })

  test("closes on a free tool's link, after it sends tool_link_clicked, and focus goes back to the avatar, and leaves the click to the browser", async () => {
    const container = await openedWithFocusInside()
    // happy-dom follows a link no handler prevented, and would load the tool's page, so the test
    // prevents it. React listens on the menu portal's container, below the document, so the app
    // has handled the click by the time this listener sees it, and it first records whether the
    // app left the default to the browser.
    let leftToTheBrowser = false
    const keepPage = (event: Event) => {
      leftToTheBrowser = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener('click', keepPage)

    try {
      await click(menuItemNamed('Mid-Roll Manager (opens in a new tab)'))
    } finally {
      document.removeEventListener('click', keepPage)
    }

    expect(vi.mocked(track)).toHaveBeenCalledWith({
      name: 'tool_link_clicked',
      tool: 'mid-roll-manager',
      source: 'account-menu',
    })
    expectClosedToAvatar(container)
    expect(leftToTheBrowser).toBe(true)
  })

  test('closes on a Sign out that fails, with focus back on the avatar of the signed-in screen it keeps', async () => {
    const api = installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)
    act(() => menuItemNamed('Sign out').focus())
    api.failNext('POST /api/auth/sign-out')

    await click(menuItemNamed('Sign out'))

    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'Error: The API answered 500',
    )
    expectClosedToAvatar(container)
  })

  test('Sign out signs out, and the signed-out screen shows', async () => {
    installFakeApi()
    const { container } = await render()
    await openMenuFrom(container)

    await click(menuItemNamed('Sign out'))

    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()
    expect(accountMenu()).toBeNull()
  })
})

/** The open account menu's radio items, in order. */
function menuRadios(): HTMLElement[] {
  return [...openAccountMenu().querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
}

/** The names of the open account menu's checked radio items. */
function checkedInMenu(): string[] {
  return menuRadios()
    .filter((each) => each.getAttribute('aria-checked') === 'true')
    .map((each) => accessibleNameOf(each, true))
}

/** The open account menu's radio item with this accessible name. */
function menuRadioNamed(name: string): HTMLElement {
  const item = menuRadios().find((each) => accessibleNameOf(each, true) === name)
  if (!item) throw new Error(`No menu radio item named ${name}`)
  return item
}

// The theme from the account menu (creator-analytics#692). As for Settings' control, these tests
// read the root's `data-theme` and the browser's copy, not the tokens drawn; the browser walk
// checks that the page changes at once in Chrome.
describe('the Theme items in the account menu (creator-analytics#692)', () => {
  const themeNames = themeOptions.map(({ label }) => label)

  test.each([
    { saved: {}, checked: 'System' },
    { saved: { theme: 'dark' }, checked: 'Dark' },
    { saved: { theme: 'light' }, checked: 'Light' },
  ] as const)(
    'is a group named Theme of three radio items, $checked checked, the same choice Settings shows',
    async ({ saved, checked }) => {
      installFakeApi(saved)
      const { container } = await render('settings')
      const menu = await openMenuFrom(container)

      const group = groupNamed(menu, 'group', themeLabel)
      expect(
        [...group.querySelectorAll('[role="menuitemradio"]')].map((each) =>
          accessibleNameOf(each, true),
        ),
      ).toEqual(themeNames)
      expect(menuRadios().map((each) => accessibleNameOf(each, true))).toEqual(themeNames)
      expect(checkedInMenu()).toEqual([checked])
      expect(checkedTheme(container)).toEqual([checked])
    },
  )

  test('choosing Dark applies it at once, before its save lands, then saves it, with no toast and no event, and Settings then checks Dark', async () => {
    const api = installFakeApi()
    const { container, address } = await render()
    await openMenuFrom(container)
    vi.mocked(track).mockClear()

    const save = api.hold(savePreferences)
    await click(menuRadioNamed('Dark'))

    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })
    expect(checkedInMenu()).toEqual(['Dark'])
    expect(accountMenu()).not.toBeNull()

    await act(async () => save.release())
    await settle()

    expect(savesOf(api)).toEqual([{ theme: 'dark' }])
    expect(api.preferences).toEqual({ ...everythingSaved, theme: 'dark' })
    expect(toastText()).toBeNull()
    expect(vi.mocked(track)).not.toHaveBeenCalled()

    await click(menuItemNamed(settingsItem))

    expect(address()).toBe('settings')
    expect(checkedTheme(container)).toEqual(['Dark'])
  })

  test('choosing System removes the attribute and the copy', async () => {
    const api = installFakeApi({ theme: 'dark' })
    const { container } = await render()
    await openMenuFrom(container)
    expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })

    await click(menuRadioNamed('System'))

    expect(pageTheme()).toEqual({ attribute: null, copy: null })
    expect(api.preferences).toEqual({ ...everythingSaved, theme: 'system' })
  })

  test('a failed save puts the attribute, the copy and the checked item back, and says so as Settings does', async () => {
    const api = installFakeApi({ theme: 'light' })
    const { container } = await render()
    await openMenuFrom(container)

    api.failNext(savePreferences)
    await click(menuRadioNamed('Dark'))

    expect(pageTheme()).toEqual({ attribute: 'light', copy: 'light' })
    expect(checkedInMenu()).toEqual(['Light'])
    expect(toastText()).toBe(failedSaveNotice)
  })

  test('choosing the checked item sends no save', async () => {
    const api = installFakeApi({ theme: 'dark' })
    const { container } = await render()
    await openMenuFrom(container)
    const requests = api.requests.length

    await click(menuRadioNamed('Dark'))

    expect(api.requests.length).toBe(requests)
    expect(savesOf(api)).toEqual([])
    expect(checkedInMenu()).toEqual(['Dark'])
  })

  test('each radio item leads with an icon hidden from a screen reader, the checked one ends with a hidden check, and each keeps its name', async () => {
    installFakeApi({ theme: 'dark' })
    const { container } = await render()
    await openMenuFrom(container)

    expect(
      menuRadios().map((each) => [
        accessibleNameOf(each, true),
        each.querySelectorAll('svg').length,
        each.querySelectorAll('svg[aria-hidden="true"]').length,
        each.firstElementChild?.matches('svg[aria-hidden="true"]'),
      ]),
    ).toEqual([
      ['Light', 1, 1, true],
      ['Dark', 2, 2, true],
      ['System', 1, 1, true],
    ])
  })

  describe('below 48rem, from the header', () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test('the group is there, System checked, and choosing Dark applies and saves it', async () => {
      const api = installFakeApi()
      const { container } = await render()
      const header = container.querySelector<HTMLElement>('header')
      if (!header) throw new Error('No header')
      const menu = await openMenuFrom(header)

      expect(groupNamed(menu, 'group', themeLabel)).toBeTruthy()
      expect(checkedInMenu()).toEqual(['System'])

      await click(menuRadioNamed('Dark'))

      expect(pageTheme()).toEqual({ attribute: 'dark', copy: 'dark' })
      expect(checkedInMenu()).toEqual(['Dark'])
      expect(savesOf(api)).toEqual([{ theme: 'dark' }])
    })
  })
})

/**
 * The open custom range Popover, found by its role and name. Its popup is portalled to the
 * document's body, as the account menu is, so it is found in the document. Null with it closed.
 */
function rangePopover(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
      (dialog) => accessibleNameOf(dialog, false) === customRangeText.option,
    ) ?? null
  )
}

/**
 * The Calendar's button for `day`, found by its accessible name, the day's long date in the
 * browser's locale, in the Popover. Null with no such day on view.
 */
function dayButtonOrNull(day: string): HTMLButtonElement | null {
  const name = longDateOf(day)
  return (
    [...(rangePopover()?.querySelectorAll<HTMLButtonElement>('[role="grid"] button') ?? [])].find(
      (each) => each.getAttribute('aria-label') === name,
    ) ?? null
  )
}

function dayButton(day: string): HTMLButtonElement {
  const button = dayButtonOrNull(day)
  if (!button) throw new Error(`No Calendar day ${day} on view`)
  return button
}

/** Taps `day` on the Calendar, as a person does. */
async function pickDay(day: string): Promise<void> {
  await click(dayButton(day))
}

/**
 * The range the Calendar shows, from its gridcells marked selected, apart from the hidden cells
 * a month keeps for the days of the months beside it: the first is the start, and the last is the
 * end once the range has one, which the end's button marks.
 */
function rangeDaysIn(): { from: string; to: string } {
  const popover = rangePopover()
  if (!popover) throw new Error('No custom range Popover')
  const selected = [
    ...popover.querySelectorAll('[role="gridcell"][aria-selected="true"]:not([data-hidden])'),
  ].map((cell) => cell.getAttribute('data-day') ?? '')
  const ended = !!popover.querySelector('button[data-range-end="true"]')
  return { from: selected[0] ?? '', to: ended ? (selected.at(-1) ?? '') : '' }
}

/** Presses the custom range's Apply in its Popover, as a person does. */
async function applyRange(): Promise<void> {
  await click(buttonNamed(document.body, customRangeText.apply))
}

/** The custom range's error: the alert in its Popover, or null with no Popover or no alert. */
function rangeErrorIn(): string | null {
  return rangePopover()?.querySelector('[role="alert"]')?.textContent ?? null
}

describe('a custom range Calendar opened before the summary and the list answer', () => {
  /**
   * Renders the channel screen with its summary and list reads held, so no bounds have landed,
   * picks "Custom range", then lets them answer. The screen reads the summary twice and the list
   * three times before it settles.
   */
  async function pickedBeforeTheAnswers(): Promise<void> {
    const api = installFakeApi()
    const summaryRoute = `GET /api/channels/${fakeChannel.id}/summary`
    const held = [
      api.hold(summaryRoute),
      api.hold(summaryRoute),
      api.hold(listRoute),
      api.hold(listRoute),
      api.hold(listRoute),
    ]
    const { container } = await render()
    await choose(container, 'Date range', 'custom')
    expect(rangeDaysIn()).toEqual({ from: '', to: '' })
    for (const read of held) read.release()
    await settle()
  }

  test("Custom range picked while the summary and the list read shows the window's days once they answer", async () => {
    await pickedBeforeTheAnswers()

    expect(rangeDaysIn()).toEqual(prefillOf(defaultRoute, fakeBounds))
    expect(rangeDaysIn()).toEqual({ from: '2026-09-07', to: '2026-10-04' })
  })

  test('a day picked on a custom range while the summary and the list read stays picked once they answer', async () => {
    const api = installFakeApi()
    const summaryRoute = `GET /api/channels/${fakeChannel.id}/summary`
    const held = [
      api.hold(summaryRoute),
      api.hold(summaryRoute),
      api.hold(listRoute),
      api.hold(listRoute),
      api.hold(listRoute),
    ]
    const { container } = await render('?window=custom&from=2026-09-01&to=2026-09-30')
    await choose(container, 'Date range', 'custom')
    expect(rangeDaysIn()).toEqual({ from: '2026-09-01', to: '2026-09-30' })
    await pickDay('2026-09-15')
    for (const read of held) read.release()
    await settle()

    expect(rangeDaysIn()).toEqual({ from: '2026-09-15', to: '' })
    expect(dayButton('2026-09-15').disabled).toBe(false)
  })

  test('once the summary and the list answer, the days after the last processed day are disabled', async () => {
    await pickedBeforeTheAnswers()

    expect(dayButton('2026-10-05').disabled).toBe(true)
    expect(dayButton('2026-10-04').disabled).toBe(false)
  })
})

describe('a channel switch with a custom range open', () => {
  test('picking another channel drops the day picked and the error Apply answered on the first', async () => {
    installFakeApi()
    // A second channel, answered as the first is but with an earlier creation day of its own.
    const secondChannel: ListedChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
      const url = new URL(input, 'http://localhost')
      if ((init.method ?? 'GET') === 'GET' && url.pathname === '/api/channels') {
        const channels = [fakeChannel, secondChannel]
        return { ok: true, status: 200, json: async () => ({ channels }) } as Response
      }
      if (url.pathname.startsWith(`/api/channels/${secondChannel.id}/`)) {
        const path = url.pathname.replace(`/${secondChannel.id}/`, `/${fakeChannel.id}/`)
        const response = await inner(`${path}${url.search}`, init)
        const answer = { ...(await response.json()), creationDay: '2018-01-01' }
        return { ok: response.ok, status: response.status, json: async () => answer } as Response
      }
      return inner(input, init)
    })
    const shown = await render()
    const { container } = shown
    await choose(container, 'Date range', 'custom')
    await pickDay('2026-09-15')
    await applyRange()
    expect(rangeErrorIn()).toBe(customRangeText.emptyField)

    await pickInSidebar(container, 'Second channel')

    expect(shown.address()).toContain(`channel=${secondChannel.id}`)
    expect(rangeErrorIn()).toBeNull()
    expect(rangePopover()).toBeNull()
  })
})

describe('a custom range applied', () => {
  test('two days picked and Apply put the range in the address and send video_window_changed with its days only', async () => {
    installFakeApi()
    const shown = await render()
    const { container } = shown
    await choose(container, 'Date range', 'custom')
    await pickDay('2026-09-01')
    await pickDay('2026-10-01')
    vi.mocked(track).mockClear()

    await applyRange()

    expect(rangeErrorIn()).toBeNull()
    expect(shown.address()).toContain('window=custom&from=2026-09-01&to=2026-10-01')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_window_changed', window: 'custom', days: 31 }],
    ])
  })

  test('one day picked and Apply ask for both days, and the Popover stays open', async () => {
    installFakeApi()
    const shown = await render()
    const { container } = shown
    await choose(container, 'Date range', 'custom')
    await pickDay('2026-09-15')
    vi.mocked(track).mockClear()

    await applyRange()

    expect(rangeErrorIn()).toBe('Pick a start day and an end day.')
    expect(rangePopover()).not.toBeNull()
    expect(shown.address()).not.toContain('window=custom')
    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })
})

describe('the custom range Calendar in the picker', () => {
  test('picking "Custom range" opens it, with focus on a day of the Calendar, and no Calendar in the bar', async () => {
    installFakeApi()
    const { container } = await render()

    await choose(container, 'Date range', 'custom')

    expect(rangePopover()).not.toBeNull()
    expect(document.activeElement?.closest('[role="grid"]')).not.toBeNull()
    expect(rangePopover()?.contains(document.activeElement)).toBe(true)
    expect(container.querySelector('.controls-bar [role="grid"]')).toBeNull()
  })

  test.each([
    { key: 'Enter', name: 'Enter' },
    { key: ' ', name: 'Space' },
  ] as const)(
    'ArrowRight moves focus to the next day, and $name on it picks it',
    async ({ key }) => {
      installFakeApi()
      const { container } = await render()
      await choose(container, 'Date range', 'custom')
      const focused = document.activeElement as HTMLButtonElement
      const next = dayButton('2026-09-08')
      expect(focused).toBe(dayButton('2026-09-07'))

      await press('ArrowRight')
      expect(document.activeElement).toBe(next)

      await pressToActivate(key)
      expect(rangeDaysIn()).toEqual({ from: '2026-09-08', to: '' })
    },
  )

  test('shows two months at the desktop width', async () => {
    installFakeApi()
    const { container } = await render()
    await choose(container, 'Date range', 'custom')

    expect(rangePopover()?.querySelectorAll('[role="grid"]')).toHaveLength(2)
  })

  describe('below 40rem', () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test('shows one month, the one the range ends in', async () => {
      installFakeApi()
      const { container } = await render()
      await choose(container, 'Date range', 'custom')

      expect(rangePopover()?.querySelectorAll('[role="grid"]')).toHaveLength(1)
      expect(dayButtonOrNull('2026-10-04')).not.toBeNull()
      expect(dayButtonOrNull('2026-09-07')).toBeNull()
    })
  })

  test.each([
    ['the Audience screen', 'audience'],
    ["a video's page", 'videos/video-1'],
  ])('on %s, the same Calendar opens and Apply moves to the range', async (_screen, address) => {
    installFakeApi()
    const shown = await render(address)
    await choose(shown.container, 'Date range', 'custom')

    expect(rangePopover()?.querySelectorAll('[role="grid"]')).toHaveLength(2)
    await pickDay('2026-09-01')
    await pickDay('2026-10-01')
    await applyRange()

    expect(shown.address()).toContain('window=custom&from=2026-09-01&to=2026-10-01')
  })
})

/** The sidebar's open state, as its toggle names it and app.css reads it. */
function sidebarStateIn(container: HTMLElement) {
  return {
    button: accessibleNameOf(sidebarToggleIn(container), true),
    state: sidebarIn(container)?.getAttribute('data-state'),
  }
}

const sidebarCollapsed = { button: expandSidebarLabel, state: 'collapsed' }

// happy-dom answers matchMedia from its viewport, 1024px wide unless a test sets it, so these tests
// render the sidebar as the column it is from 48rem, and the ones at 375px the header's Menu, which
// holds the sidebar's items below it (creator-analytics#891). It applies no stylesheet, so they
// cannot see that the collapsed column hides the text of its links and buttons, where the column
// sits, the tooltips, or that the Menu's button shares one row with the header's other items and
// its panel sits under the header; the built CSS tests in web.test.ts read those rules, and the
// browser walk collapses the sidebar, focuses each collapsed icon and opens the Menu in Chrome.
/** The sidebar's "Thumbnail preview" item's accessible name (creator-analytics#799). */
const thumbnailPreviewLabel = 'Thumbnail preview (opens in a new tab)'

describe('collapsing the sidebar', () => {
  test('is open with nothing saved, and its button is named for the change a press makes in each state', async () => {
    installFakeApi()
    const { container } = await render()
    expect(sidebarStateIn(container)).toEqual(sidebarOpen)

    await click(sidebarToggleIn(container))
    expect(sidebarStateIn(container)).toEqual(sidebarCollapsed)

    await click(sidebarToggleIn(container))
    expect(sidebarStateIn(container)).toEqual(sidebarOpen)
  })

  test('collapsing saves the preference, and a reload opens the sidebar collapsed', async () => {
    const api = installFakeApi()
    const first = await render()
    const before = api.requests.length

    await click(sidebarToggleIn(first.container))
    expect(savesSince(api, before)).toEqual([{ sidebarOpen: false }])
    first.unmount()
    const reloaded = await render()

    expect(sidebarStateIn(reloaded.container)).toEqual(sidebarCollapsed)
  })

  test('"Reset preferences" opens a collapsed sidebar again', async () => {
    installFakeApi({ sidebarOpen: false })
    const { container } = await render('settings')
    // It opens only after it was collapsed.
    expect(sidebarStateIn(container)).toEqual(sidebarCollapsed)

    await click(buttonNamed(container, 'Reset preferences'))

    expect(sidebarStateIn(container)).toEqual(sidebarOpen)
  })

  test.each([
    ['Ctrl+B', 'ctrlKey'],
    ['Cmd+B', 'metaKey'],
  ] as const)('%s changes nothing, on the page or on a focused link', async (_keys, modifier) => {
    const api = installFakeApi()
    const { container } = await render()
    const link = sidebarLink(container, videosLinkText)
    link.focus()
    const before = api.requests.length

    for (const target of [document, link]) {
      await act(async () => {
        target.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'b',
            bubbles: true,
            cancelable: true,
            [modifier]: true,
          }),
        )
      })
      await settle()
    }

    expect(sidebarStateIn(container)).toEqual(sidebarOpen)
    expect(api.requests.slice(before)).toEqual([])
  })

  test.each([
    ['open', {}],
    ['collapsed', { sidebarOpen: false }],
  ])(
    '%s, the nav keeps its name, each link its text as its name, "Thumbnail preview" then "Get more views" last, and the current link aria-current="page"',
    async (_state, saved) => {
      installFakeApi(saved)
      const { container } = await render('audience')

      expect(navNamesIn(container)).toContain(sidebarLabel)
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
      expect(currentSidebarLinks(container)).toEqual([audienceLinkText])
    },
  )

  test('collapsed, the "Thumbnail preview" item stays in the nav, keeps its name and still opens the tool page in a new tab (creator-analytics#799, creator-analytics#890)', async () => {
    installFakeApi({ sidebarOpen: false })
    const { container } = await render()
    const nav = sidebarNavIn(container)
    if (!nav) throw new Error('No nav in the sidebar')
    const link = linkLabelled(nav, thumbnailPreviewLabel)

    expect([
      accessibleNameOf(link, true),
      link.getAttribute('href'),
      link.getAttribute('target'),
    ]).toEqual([thumbnailPreviewLabel, '/tools/thumbnail-preview', '_blank'])
  })

  test('collapsed, the "Get more views" item stays in the nav, keeps its name and still opens YouTube\'s upload screen in a new tab (stillstats#100)', async () => {
    installFakeApi({ sidebarOpen: false })
    const { container } = await render()
    const nav = sidebarNavIn(container)
    if (!nav) throw new Error('No nav in the sidebar')
    const link = linkLabelled(nav, getMoreViewsLabel)

    expect([
      accessibleNameOf(link, true),
      link.getAttribute('href'),
      link.getAttribute('target'),
    ]).toEqual([getMoreViewsLabel, 'https://www.youtube.com/upload', '_blank'])
  })
})

const sidebarSupportLink = 'https://buy.stripe.com/test_00g3cd?client_reference_id=user-1'

describe('the sidebar from 48rem (creator-analytics#476)', () => {
  test('holds the wordmark, the screen links, the "Layout" item, the "Thumbnail preview" item and the "Get more views" item, and in its footer the "Send feedback" item, the support item, the channel picker, the account menu and the collapse button, in that order (creator-analytics#890, stillstats#128, stillstats#210)', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel]
    api.support = { link: sidebarSupportLink, prompt: true }
    const { container } = await render()
    const sidebar = sidebarIn(container)
    if (!sidebar) throw new Error('No sidebar')
    const wordmark = sidebar.querySelector('a.wordmark')
    const footer = sidebar.querySelector('[data-slot="sidebar-footer"]')
    if (!wordmark || !footer) throw new Error('No wordmark or no footer in the sidebar')

    const nav = sidebarNavIn(container)
    if (!nav) throw new Error('No nav in the sidebar')
    const footerParts = [
      linkNamed(footer as HTMLElement, sendFeedbackText),
      linkNamed(footer as HTMLElement, supportHeading),
      sidebarPickerIn(footer as HTMLElement),
      buttonLabelled(footer as HTMLElement, accountRowLabelOf('nick@example.com')),
      sidebarToggleIn(container),
    ]
    expect(footerParts.every((part) => footer.contains(part))).toBe(true)
    expect(footer.querySelector(`a[aria-label="${thumbnailPreviewLabel}"]`)).toBeNull()
    expect(footer.querySelector(`a[aria-label="${getMoreViewsLabel}"]`)).toBeNull()
    expect(buttonsNamed(footer as HTMLElement, layoutItemText)).toEqual([])
    expect(
      inDocumentOrder([
        wordmark,
        sidebarLink(container, videosLinkText),
        sidebarLink(container, audienceLinkText),
        sidebarLink(container, retentionLinkText),
        sidebarLink(container, whatsNewLinkText),
        buttonNamed(nav, layoutItemText),
        linkLabelled(nav, thumbnailPreviewLabel),
        linkLabelled(nav, getMoreViewsLabel),
        footer,
        ...footerParts,
      ]),
    ).toBe(true)
  })

  test('the nav\'s "Thumbnail preview" item opens the tool page in a new tab, named so, and a click sends tool_link_clicked from the sidebar and leaves the click to the browser (creator-analytics#799, creator-analytics#890)', async () => {
    installFakeApi()
    const { container } = await render()
    const nav = sidebarNavIn(container)
    if (!nav) throw new Error('No nav in the sidebar')
    const link = linkLabelled(nav, thumbnailPreviewLabel)

    expect({
      text: link.textContent,
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
      rel: link.getAttribute('rel'),
      name: accessibleNameOf(link, true),
    }).toEqual({
      text: 'Thumbnail preview',
      href: '/tools/thumbnail-preview',
      target: '_blank',
      rel: 'noopener',
      name: thumbnailPreviewLabel,
    })

    // happy-dom follows a link no handler prevented, so the test prevents it, after it records
    // whether the app, which React listens for below the document, left the default to the browser.
    let leftToTheBrowser = false
    const keepPage = (event: Event) => {
      leftToTheBrowser = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener('click', keepPage)
    try {
      await click(link)
    } finally {
      document.removeEventListener('click', keepPage)
    }

    expect(vi.mocked(track)).toHaveBeenCalledWith({
      name: 'tool_link_clicked',
      tool: 'thumbnail-preview',
      source: 'sidebar',
    })
    expect(leftToTheBrowser).toBe(true)
  })

  test('the nav\'s "Get more views" item opens YouTube\'s upload screen in a new tab, named so, and a click sends studio_link_opened from the sidebar, with no id, and leaves the click to the browser (stillstats#100)', async () => {
    installFakeApi()
    const { container } = await render()
    const nav = sidebarNavIn(container)
    if (!nav) throw new Error('No nav in the sidebar')
    const link = linkLabelled(nav, getMoreViewsLabel)
    vi.mocked(track).mockClear()

    expect({
      text: link.textContent,
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
      rel: link.getAttribute('rel'),
      name: accessibleNameOf(link, true),
    }).toEqual({
      text: 'Get more views',
      href: 'https://www.youtube.com/upload',
      target: '_blank',
      rel: 'noopener',
      name: getMoreViewsLabel,
    })

    const leftToTheBrowser = await clickLeftToTheBrowser(link)

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'upload', place: 'sidebar', view: 'everything' }],
    ])
    expect(leftToTheBrowser).toBe(true)
  })

  test.each([
    ['the channel screen', ''],
    ['the Audience screen', 'audience'],
    ['"What\'s new"', 'whats-new'],
    ['Settings', 'settings'],
    ['the feedback form', 'feedback'],
  ])(
    'on %s, the "Get more views" item is never the current page (stillstats#100)',
    async (_screen, address) => {
      installFakeApi()
      const { container } = await render(address)
      const nav = sidebarNavIn(container)
      if (!nav) throw new Error('No nav in the sidebar')

      expect(linkLabelled(nav, getMoreViewsLabel).hasAttribute('aria-current')).toBe(false)
      expect(currentSidebarLinks(container)).not.toContain('Get more views')
    },
  )

  test.each([
    ['the channel screen', ''],
    ['the Audience screen', 'audience'],
    ['"What\'s new"', 'whats-new'],
    ['Settings', 'settings'],
    ['the feedback form', 'feedback'],
  ])(
    'on %s, the "Thumbnail preview" item is never the current page (creator-analytics#890)',
    async (_screen, address) => {
      installFakeApi()
      const { container } = await render(address)
      const nav = sidebarNavIn(container)
      if (!nav) throw new Error('No nav in the sidebar')

      expect(linkLabelled(nav, thumbnailPreviewLabel).hasAttribute('aria-current')).toBe(false)
      expect(currentSidebarLinks(container)).not.toContain('Thumbnail preview')
    },
  )

  test('shows no header beside it', async () => {
    installFakeApi()
    const { container } = await render()

    expect(sidebarIn(container)).not.toBeNull()
    expect(container.querySelector('header')).toBeNull()
  })

  test('a creator with no channel has no sidebar, and keeps the header with its wordmark and avatar', async () => {
    const api = installFakeApi()
    api.channels = []
    const { container } = await render()
    const header = container.querySelector<HTMLElement>('header')
    if (!header) throw new Error('No header')

    expect(sidebarIn(container)).toBeNull()
    expect(header.querySelector('a.wordmark')).not.toBeNull()
    expect(buttonLabelled(header, settingsName)).toBeTruthy()
  })

  // 46rem is 736px at happy-dom's 16px root (sidebar-column.ts, stillstats#677).
  test("a window too short for the column's rows keeps the header, with its Menu, and no sidebar (creator-analytics#891)", async () => {
    setViewport({ width: 1024, height: 735 })
    try {
      const api = installFakeApi()
      api.channels = [fakeChannel, anotherChannel]
      const { container } = await render()
      const header = container.querySelector<HTMLElement>('header')
      if (!header) throw new Error('No header')

      expect(header.querySelector('a.wordmark')).not.toBeNull()
      expect(buttonLabelled(header, settingsName)).toBeTruthy()
      expect(menuStateIn(container)).toEqual(menuClosed)
      expect(sidebarIn(container)).toBeNull()
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test("a window as tall as the column's rows need shows the column, and no header", async () => {
    setViewport({ width: 1024, height: 736 })
    try {
      const api = installFakeApi()
      api.channels = [fakeChannel, anotherChannel]
      api.support = { link: sidebarSupportLink, prompt: true }
      const { container } = await render()

      expect(container.querySelector('header')).toBeNull()
      expect(sidebarToggleIn(container)).toBeTruthy()
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test('the support item hides with an x of no visible text, named for what it hides', async () => {
    const api = installFakeApi()
    api.support = { link: sidebarSupportLink, prompt: true }
    const { container } = await render()
    const sidebar = sidebarIn(container)
    if (!sidebar) throw new Error('No sidebar')

    const hide = buttonLabelled(sidebar, hideSupportLabel)
    expect(hide.textContent).toBe('')
    expect(hide.type).toBe('button')
  })

  test('collapsed, the support link keeps its name and no x shows', async () => {
    const api = installFakeApi({ sidebarOpen: false })
    api.support = { link: sidebarSupportLink, prompt: true }
    const { container } = await render()
    const sidebar = sidebarIn(container)
    if (!sidebar) throw new Error('No sidebar')

    expect(linkNamed(sidebar, supportHeading).getAttribute('href')).toBe(sidebarSupportLink)
    expect(
      [...sidebar.querySelectorAll('button')].filter(
        (each) => each.getAttribute('aria-label') === hideSupportLabel,
      ),
    ).toEqual([])
  })

  test('collapsed, the channel icon stands for the picker; a click on it opens the sidebar, saves that, and moves focus to the picker', async () => {
    const api = installFakeApi({ sidebarOpen: false })
    api.channels = [fakeChannel, anotherChannel]
    const { container } = await render()
    expect(sidebarPickersIn(container)).toEqual([])
    const before = api.requests.length

    await click(buttonNamed(container, channelIconLabelOf(fakeChannel)))

    expect(sidebarStateIn(container)).toEqual(sidebarOpen)
    expect(savesSince(api, before)).toEqual([{ sidebarOpen: true }])
    expect(document.activeElement).toBe(sidebarPickerIn(container))
  })

  test('collapsed, the account menu shows the avatar and not the email; open, the email beside it', async () => {
    installFakeApi({ sidebarOpen: false })
    const { container } = await render()
    const email = 'nick@example.com'
    const footer = () => sidebarIn(container)?.querySelector('[data-slot="sidebar-footer"]')

    expect(footer()?.textContent).not.toContain(email)
    await click(sidebarToggleIn(container))
    expect(footer()?.textContent).toContain(email)
  })

  describe('the channel picker, a two-line button (creator-analytics#531)', () => {
    const second: ListedChannel = {
      ...fakeChannel,
      id: 'c-2',
      title: 'Second channel',
      handle: '@second_channel',
    }

    /** The text of each line a picker's button or option shows, in order. */
    function linesOf(element: Element): string[] {
      return [...element.querySelectorAll('.picker-lines > span')].map(
        (line) => line.textContent ?? '',
      )
    }

    test("the button shows the channel's handle over its name, and is named Channel and the channel", async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel, second]
      const { container } = await render()
      const picker = sidebarPickerIn(container)

      expect(linesOf(picker)).toEqual(['@example_creator', 'Example Creator'])
      expect(accessibleNameOf(picker, true)).toBe(channelIconLabelOf(fakeChannel))
      expect(accessibleNameOf(picker, true)).toBe('Channel: Example Creator (@example_creator)')
    })

    test('no Channel label shows above the button', async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel, second]
      const { container } = await render()
      const footer = sidebarIn(container)?.querySelector('[data-slot="sidebar-footer"]')
      if (!footer) throw new Error('No footer in the sidebar')

      expect(footer.querySelector('label')).toBeNull()
      expect(footer.textContent).not.toContain(pickerLabel)
    })

    test('a click opens the list of channels, each option on the same two lines', async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel, second]
      const { container } = await render()

      await click(sidebarPickerIn(container))

      expect(sidebarPickerIn(container).getAttribute('aria-expanded')).toBe('true')
      expect(pickerOptions().map(linesOf)).toEqual([
        ['@example_creator', 'Example Creator'],
        ['@second_channel', 'Second channel'],
      ])
    })

    test('picking the second channel puts it in the address, and the button shows it', async () => {
      const api = installFakeApi()
      api.channels = [fakeChannel, second]
      const shown = await render()

      await pickInSidebar(shown.container, 'Second channel')

      expect(new URLSearchParams(shown.address()).get('channel')).toBe(second.id)
      expect(linesOf(sidebarPickerIn(shown.container))).toEqual([
        '@second_channel',
        'Second channel',
      ])
      expect(accessibleNameOf(sidebarPickerIn(shown.container), true)).toBe(
        channelIconLabelOf(second),
      )
    })

    test('a channel with no handle shows its name alone, on one line', async () => {
      const api = installFakeApi()
      api.channels = [{ ...fakeChannel, handle: null }, second]
      const { container } = await render()

      expect(linesOf(sidebarPickerIn(container))).toEqual(['Example Creator'])
    })

    test('a channel with no title shows its YouTube channel id alone, on one line', async () => {
      const api = installFakeApi()
      api.channels = [{ ...fakeChannel, title: null }, second]
      const { container } = await render()

      expect(linesOf(sidebarPickerIn(container))).toEqual([fakeChannel.youtubeChannelId])
    })
  })

  describe('the account row, one button (creator-analytics#531, #590)', () => {
    const email = 'nick@example.com'

    /** The footer's buttons that open the account menu. */
    function accountButtonsIn(container: HTMLElement): HTMLButtonElement[] {
      const footer = sidebarIn(container)?.querySelector('[data-slot="sidebar-footer"]')
      return [...(footer?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter(
        (each) => each.getAttribute('aria-haspopup') === 'menu',
      )
    }

    test('open, the row shows Settings over the email and is one button named Settings, and the email, which opens the menu', async () => {
      installFakeApi()
      const { container } = await render()
      const buttons = accountButtonsIn(container)

      expect(buttons.map((each) => accessibleNameOf(each, true))).toEqual([
        accountRowLabelOf(email),
      ])
      const lines = buttons[0]?.querySelector('.account-lines')?.children ?? []
      expect([...lines].map((each) => [each.className, each.textContent])).toEqual([
        ['account-heading', settingsName],
        ['sidebar-email', email],
      ])
      expect(buttons[0]?.getAttribute('aria-haspopup')).toBe('menu')

      await click(buttons[0] as HTMLButtonElement)

      expect(accountMenu()).not.toBeNull()
      expect(buttons[0]?.getAttribute('aria-expanded')).toBe('true')
    })

    test('collapsed, the button is the avatar alone, named Settings', async () => {
      installFakeApi({ sidebarOpen: false })
      const { container } = await render()
      const buttons = accountButtonsIn(container)

      expect(buttons.map((each) => accessibleNameOf(each, true))).toEqual([settingsName])
      expect([...(buttons[0]?.children ?? [])].map((each) => each.className)).toEqual(['avatar'])
    })
  })
})

/** The sidebar's part `slot`: its header, content or footer. */
function sidebarPartIn(container: HTMLElement, slot: string): HTMLElement {
  const part = sidebarIn(container)?.querySelector<HTMLElement>(`[data-slot="sidebar-${slot}"]`)
  if (!part) throw new Error(`No sidebar ${slot}`)
  return part
}

/** Whether `part` holds a placeholder, each hidden from a screen reader. */
function holdsPlaceholders(part: HTMLElement): boolean {
  const placeholders = [...part.querySelectorAll('.placeholder')]
  return (
    placeholders.length > 0 &&
    placeholders.every((each) => each.getAttribute('aria-hidden') === 'true')
  )
}

describe('the sidebar while the session is read (creator-analytics#507)', () => {
  test('from 48rem, holds the wordmark and the places of its links and footer from the first paint, and becomes the sidebar with no header at any point', async () => {
    const api = installFakeApi()
    const session = holdBoth(api, 'GET /api/me')
    const { container } = await render()
    const sidebar = sidebarIn(container)
    if (!sidebar) throw new Error('No sidebar while the session is read')
    const wordmark = sidebarPartIn(container, 'header').querySelector('a.wordmark')

    expect(container.querySelector('header')).toBeNull()
    expect(sidebar.getAttribute('aria-busy')).toBe('true')
    expect(wordmark?.textContent).toBe('stillstats')
    expect(holdsPlaceholders(sidebarPartIn(container, 'content'))).toBe(true)
    // One place for each of the nav's eight items, "Year report" (stillstats#677) and "Layout"
    // (stillstats#210) among them and "Get more views" last (stillstats#100).
    expect(
      sidebarPartIn(container, 'content').querySelectorAll('.placeholder-sidebar-row'),
    ).toHaveLength(8)
    const footer = sidebarPartIn(container, 'footer')
    expect(holdsPlaceholders(footer)).toBe(true)
    expect(footer.querySelector('.placeholder-avatar')).not.toBeNull()
    expect(container.querySelectorAll('nav')).toHaveLength(0)
    expect(container.querySelectorAll('button')).toHaveLength(0)

    act(() => session.release())
    await settle()

    expect(container.querySelector('header')).toBeNull()
    expect(sidebarIn(container)?.getAttribute('aria-busy')).toBeNull()
    expect(sidebarLink(container, videosLinkText)).toBeTruthy()
    expect(sidebarLink(container, audienceLinkText)).toBeTruthy()
    expect(
      buttonLabelled(sidebarPartIn(container, 'footer'), accountRowLabelOf('nick@example.com')),
    ).toBeTruthy()
    expect(sidebarToggleIn(container)).toBeTruthy()
    expect(sidebarPartIn(container, 'header').querySelector('a.wordmark')).toBe(wordmark)
  })

  test('a creator with no channel sees the same place, then ends on the header with its wordmark and avatar, and no sidebar', async () => {
    const api = installFakeApi()
    api.channels = []
    const session = holdBoth(api, 'GET /api/me')
    const { container } = await render()

    expect(container.querySelector('header')).toBeNull()
    expect(sidebarIn(container)?.getAttribute('aria-busy')).toBe('true')
    expect(holdsPlaceholders(sidebarPartIn(container, 'footer'))).toBe(true)

    act(() => session.release())
    await settle()
    const header = container.querySelector<HTMLElement>('header')
    if (!header) throw new Error('No header')

    expect(sidebarIn(container)).toBeNull()
    expect(header.querySelector('a.wordmark')).not.toBeNull()
    expect(buttonLabelled(header, settingsName)).toBeTruthy()
  })

  test.each([
    ['375px wide', { width: 375, height: 812 }],
    ["too short for the column's rows", { width: 1024, height: 455 }],
  ])(
    '%s, the header holds the wait with its avatar placeholder, and no sidebar or Menu shows',
    async (_window, viewport) => {
      setViewport(viewport)
      try {
        const api = installFakeApi()
        holdBoth(api, 'GET /api/me')
        const { container } = await render()
        const header = container.querySelector<HTMLElement>('header')
        if (!header) throw new Error('No header')

        expect(header.getAttribute('aria-busy')).toBe('true')
        expect(header.querySelector('a.wordmark')).not.toBeNull()
        expect(header.querySelector('.placeholder-avatar')).not.toBeNull()
        expect(sidebarIn(container)).toBeNull()
        expect(menuButtonOrNullIn(container)).toBeNull()
      } finally {
        setViewport({ width: 1024, height: 768 })
      }
    },
  )
})

/** Sends a `pointerdown` to `target`, as the start of a press there does. */
async function pointerDownOn(target: Element): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))
  })
  await settle()
}

describe("the header's Menu below 48rem (creator-analytics#891)", () => {
  beforeEach(() => setViewport({ width: 375, height: 812 }))
  afterEach(() => setViewport({ width: 1024, height: 768 }))

  // The row's layout is the browser walk's ("state: the header's Menu at 375px", with two
  // channels listed): at 375px the row has no room for the picker beside the Menu button and the
  // avatar (creator-analytics#891 review pass 1 finding 1).
  test("the header holds the wordmark, the Menu button, closed, and the avatar, in that order; with two channels the picker sits in the Menu panel, not in the header's row; and no sidebar or collapse button shows", async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel]
    const { container } = await render()
    const header = container.querySelector<HTMLElement>('header')
    const wordmark = header?.querySelector('a.wordmark')
    if (!header || !wordmark) throw new Error('No header or no wordmark')

    expect(
      inDocumentOrder([wordmark, menuButtonIn(container), buttonLabelled(header, settingsName)]),
    ).toBe(true)
    expect(selectNamed(header, pickerLabel).closest('.header-menu-panel')).toBe(
      menuPanelIn(container),
    )
    expect(menuStateIn(container)).toEqual(menuClosed)
    expect(sidebarIn(container)).toBeNull()
    expect(sidebarToggleOrNullIn(container)).toBeNull()
  })

  // An arrow key on a focused, closed select changes its value at once in Chrome and Firefox on
  // Windows and Linux, so a pick that closed the panel would stop a keyboard user from stepping
  // through the channels (review pass 2 finding 1).
  test("with two channels, a pick in the panel's picker opens that channel's screen, and the panel stays open with focus on the picker", async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, anotherChannel]
    const shown = await render()
    const panel = await openMenuPanel(shown.container)
    selectNamed(panel, pickerLabel).focus()

    await choose(panel, pickerLabel, anotherChannel.id)

    expect(shown.address()).toBe(`?channel=${anotherChannel.id}`)
    expect(menuStateIn(shown.container)).toEqual(menuOpen)
    expect(document.activeElement).toBe(selectNamed(menuPanelIn(shown.container), pickerLabel))
  })

  test('a press opens the panel and a second press closes it', async () => {
    installFakeApi()
    const { container } = await render()

    await click(menuButtonIn(container))
    expect(menuStateIn(container)).toEqual(menuOpen)

    await click(menuButtonIn(container))
    expect(menuStateIn(container)).toEqual(menuClosed)
  })

  test('the panel holds the channel screens, "Thumbnail preview" and "Get more views" in its nav, then a rule, then "Layout", "Send feedback" and the support item with its Hide, each item with its icon', async () => {
    const api = installFakeApi()
    api.support = { link: sidebarSupportLink, prompt: true }
    const { container } = await render()
    const panel = await openMenuPanel(container)
    const nav = menuNavIn(panel)
    const rule = panel.querySelector('hr')
    if (!rule) throw new Error('No rule in the Menu panel')
    const links = [...panel.querySelectorAll('a')]

    expect(links.map((each) => each.textContent)).toEqual([
      videosLinkText,
      audienceLinkText,
      retentionLinkText,
      yearReportLinkText,
      whatsNewLinkText,
      'Thumbnail preview',
      'Get more views',
      sendFeedbackText,
      supportHeading,
    ])
    expect(links.map((each) => nav.contains(each))).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ])
    const layoutItem = buttonNamed(panel, layoutItemText)
    expect(inDocumentOrder([nav, rule, layoutItem, linkNamed(panel, sendFeedbackText)])).toBe(true)
    expect(links.every((each) => each.querySelector('svg[aria-hidden="true"]'))).toBe(true)
    expect(layoutItem.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(buttonLabelled(panel, hideSupportLabel).textContent).toBe(hideSupportText)
  })

  test('its nav holds the Year report right after Retention (stillstats#677)', async () => {
    installFakeApi()
    const { container } = await render()
    const links = [...menuNavIn(await openMenuPanel(container)).querySelectorAll('a')]
    const texts = links.map(({ textContent }) => textContent)

    expect(texts[texts.indexOf(retentionLinkText) + 1]).toBe(yearReportLinkText)
  })

  test('its "Thumbnail preview" item opens the tool page in a new tab, named so, with the external link icon after its own', async () => {
    installFakeApi()
    const { container } = await render()
    const link = linkLabelled(await openMenuPanel(container), thumbnailPreviewLabel)

    expect({
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
      rel: link.getAttribute('rel'),
      name: accessibleNameOf(link, true),
      icons: link.querySelectorAll('svg[aria-hidden="true"]').length,
    }).toEqual({
      href: '/tools/thumbnail-preview',
      target: '_blank',
      rel: 'noopener',
      name: thumbnailPreviewLabel,
      icons: 2,
    })
  })

  test('its "Get more views" item opens YouTube\'s upload screen in a new tab, named so, with the external link icon after its own, and is never the current page (stillstats#100)', async () => {
    installFakeApi()
    const { container } = await render()
    const link = linkLabelled(await openMenuPanel(container), getMoreViewsLabel)

    expect({
      text: link.textContent,
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
      rel: link.getAttribute('rel'),
      name: accessibleNameOf(link, true),
      icons: link.querySelectorAll('svg[aria-hidden="true"]').length,
      current: link.hasAttribute('aria-current'),
    }).toEqual({
      text: 'Get more views',
      href: 'https://www.youtube.com/upload',
      target: '_blank',
      rel: 'noopener',
      name: getMoreViewsLabel,
      icons: 2,
      current: false,
    })
  })

  test.each([
    ['the channel screen', '', [videosLinkText]],
    ["a video's page", `videos/${fakeVideo.id}`, [videosLinkText]],
    ['the Audience screen', 'audience', [audienceLinkText]],
    ['the retention comparison', 'retention', [retentionLinkText]],
    ['"What\'s new"', 'whats-new', [whatsNewLinkText]],
    ['the feedback form', 'feedback', [sendFeedbackText]],
    ['Settings', 'settings', []],
  ])('on %s, the panel marks the current screen alone', async (_screen, address, current) => {
    installFakeApi()
    const { container } = await render(address)
    const panel = await openMenuPanel(container)

    expect(
      [...panel.querySelectorAll('a[aria-current="page"]')].map((each) => each.textContent),
    ).toEqual(current)
  })

  test.each([
    [audienceLinkText, 'audience', audienceHeading],
    [sendFeedbackText, 'feedback', sendFeedbackText],
  ])(
    'choosing %s closes the panel, opens the screen in place, and leaves focus on the Menu button',
    async (name, address, heading) => {
      installFakeApi()
      const shown = await render()
      const panel = await openMenuPanel(shown.container)

      await click(linkNamed(panel, name))

      expect(menuStateIn(shown.container)).toEqual(menuClosed)
      expect(shown.address()).toBe(address)
      expect(topHeadingIn(shown.container)).toBe(heading)
      expect(document.activeElement).toBe(menuButtonIn(shown.container))
    },
  )

  test('a modified click on a channel screen leaves the click to the browser and the panel open', async () => {
    installFakeApi()
    const shown = await render()
    const panel = await openMenuPanel(shown.container)

    expect(await modifiedClick(linkNamed(panel, audienceLinkText), 'metaKey')).toBe(true)
    expect(menuStateIn(shown.container)).toEqual(menuOpen)
    expect(shown.address()).toBe('')
  })

  test.each([
    ['a link in the panel', (panel: HTMLElement) => linkNamed(panel, audienceLinkText)],
    ['the Menu button', (_panel: HTMLElement, button: HTMLButtonElement) => button],
  ])(
    'Escape with focus on %s closes the panel and leaves focus on the Menu button',
    async (_where, focused) => {
      installFakeApi()
      const { container } = await render()
      const panel = await openMenuPanel(container)
      const button = menuButtonIn(container)
      focused(panel, button).focus()

      await press('Escape')

      expect(menuStateIn(container)).toEqual(menuClosed)
      expect(document.activeElement).toBe(button)
    },
  )

  test('a press outside the panel closes it, and a press inside it does not', async () => {
    installFakeApi()
    const { container } = await render()
    const panel = await openMenuPanel(container)

    await pointerDownOn(menuNavIn(panel))
    expect(menuStateIn(container)).toEqual(menuOpen)

    await pointerDownOn(document.body)
    expect(menuStateIn(container)).toEqual(menuClosed)
  })

  test('a click on "Thumbnail preview" sends tool_link_clicked from the menu alone and leaves the click to the browser', async () => {
    installFakeApi()
    const { container } = await render()
    const link = linkLabelled(await openMenuPanel(container), thumbnailPreviewLabel)
    vi.mocked(track).mockClear()
    // happy-dom follows a link no handler prevented, so the test prevents it, after it records
    // whether the app, which React listens for below the document, left the default to the browser.
    let leftToTheBrowser = false
    const keepPage = (event: Event) => {
      leftToTheBrowser = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener('click', keepPage)
    try {
      await click(link)
    } finally {
      document.removeEventListener('click', keepPage)
    }

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'tool_link_clicked', tool: 'thumbnail-preview', source: 'menu' }],
    ])
    expect(leftToTheBrowser).toBe(true)
  })

  test('a click on "Get more views" sends studio_link_opened from the sidebar, as the Menu holds the sidebar\'s items, leaves the click to the browser and the panel open (stillstats#100)', async () => {
    installFakeApi()
    const { container } = await render()
    const link = linkLabelled(await openMenuPanel(container), getMoreViewsLabel)
    vi.mocked(track).mockClear()

    const leftToTheBrowser = await clickLeftToTheBrowser(link)

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'upload', place: 'sidebar', view: 'everything' }],
    ])
    expect(leftToTheBrowser).toBe(true)
    expect(menuStateIn(container)).toEqual(menuOpen)
  })

  test("the support item's Hide removes it and tracks support_prompt_dismissed, and the panel stays open with focus on its nav", async () => {
    const api = installFakeApi()
    api.support = { link: sidebarSupportLink, prompt: true }
    const { container } = await render()
    const panel = await openMenuPanel(container)
    const hide = buttonLabelled(panel, hideSupportLabel)
    hide.focus()
    vi.mocked(track).mockClear()

    await click(hide)

    expect(panel.textContent).not.toContain(supportHeading)
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'support_prompt_dismissed' }]])
    expect(menuStateIn(container)).toEqual(menuOpen)
    expect(document.activeElement).toBe(menuNavIn(panel))
  })

  test('a creator with no channel has no Menu button', async () => {
    const api = installFakeApi()
    api.channels = []
    const { container } = await render()

    expect(container.querySelector('header a.wordmark')).not.toBeNull()
    expect(menuButtonOrNullIn(container)).toBeNull()
  })
})

// Revenue only (stillstats#101) leaves Audience and Retention out of the sidebar's nav and the
// header's Menu, and both screens still open from their addresses.
describe('the sidebar and the Menu in Revenue only (stillstats#101)', () => {
  const revenueOnlyNav = [
    videosLinkText,
    yearReportLinkText,
    whatsNewLinkText,
    'Thumbnail preview',
    'Get more views',
  ]
  const linkTextsIn = (nav: HTMLElement | null) =>
    [...(nav?.querySelectorAll('a') ?? [])].map((each) => each.textContent)

  test('the column\'s nav holds Videos, "Year report", "What\'s new", "Thumbnail preview" and "Get more views", and no Audience or Retention', async () => {
    installFakeApi(revenueOnlySaved)
    const { container } = await render()

    expect(linkTextsIn(sidebarNavIn(container))).toEqual(revenueOnlyNav)
  })

  // The page carries no bootstrap here, as when the server's read of it failed (`web-entry.ts`), so
  // the app reads the preferences itself.
  test('before the preferences read lands, the nav and the summary placeholder hold nothing Revenue only then takes away (stillstats#107)', async () => {
    const api = installFakeApi(revenueOnlySaved)
    const preferences = api.hold('GET /api/me/preferences')
    const summary = holdBoth(api, 'GET /api/channels/c-1/summary')
    const { container } = await render()
    const onView = () => ({
      nav: linkTextsIn(sidebarNavIn(container)),
      cardPlaces: container.querySelectorAll(`.placeholders ${cardPlace}`).length,
    })
    const before = onView()

    await act(async () => preferences.release())
    await settle()
    const after = onView()
    await act(async () => summary.release())
    await settle()

    expect(after).toEqual({ nav: revenueOnlyNav, cardPlaces: 1 })
    expect({
      linksTakenAway: before.nav.filter((text) => !after.nav.includes(text)),
      cardPlacesTakenAway: Math.max(0, before.cardPlaces - after.cardPlaces),
    }).toEqual({ linksTakenAway: [], cardPlacesTakenAway: 0 })
  })

  test('before the preferences read lands, the nav holds the places of Audience and Retention with no text, so in Everything every link lands where its place was (stillstats#107)', async () => {
    const api = installFakeApi(everythingSaved)
    const preferences = api.hold('GET /api/me/preferences')
    const { container } = await render()
    const rowsIn = () =>
      [...(sidebarNavIn(container)?.querySelectorAll('li') ?? [])].map(
        ({ textContent }) => textContent,
      )
    const before = rowsIn()

    await act(async () => preferences.release())
    await settle()
    const after = rowsIn()

    expect(after.slice(0, 5)).toEqual([
      'Videos',
      'Audience',
      'Retention',
      'Year report',
      "What's new",
    ])
    expect(before).toEqual(
      after.map((text) => (text === 'Audience' || text === 'Retention' ? '' : text)),
    )
  })

  test("before the preferences read lands, a video's address holds the head's place and no section's, as Revenue only then takes most of them away (stillstats#107)", async () => {
    const api = installFakeApi(revenueOnlySaved)
    const preferences = api.hold('GET /api/me/preferences')
    const list = holdBoth(api, 'GET /api/channels/c-1/videos')
    const detail = holdBoth(api, 'GET /api/channels/c-1/videos/video-1')
    const { container } = await render('videos/video-1')
    const placesIn = () => [
      container.querySelectorAll('.video-detail-head .placeholder-thumbnail').length,
      container.querySelectorAll('.placeholders > :not(.video-detail-head)').length,
    ]
    const before = placesIn()

    await act(async () => preferences.release())
    await settle()
    const after = placesIn()
    await act(async () => {
      list.release()
      detail.release()
    })
    await settle()

    expect(before).toEqual([1, 0])
    // The one revenue card's row, as the channel has no revenue consent and so no chart.
    expect(after).toEqual([1, 1])
  })

  test("below 48rem, the Menu panel's nav holds the same items, and no Audience or Retention", async () => {
    setViewport({ width: 375, height: 812 })
    try {
      installFakeApi(revenueOnlySaved)
      const { container } = await render()

      expect(linkTextsIn(menuNavIn(await openMenuPanel(container)))).toEqual(revenueOnlyNav)
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test.for([
    ['the Audience screen', 'audience', audienceHeading],
    ['the retention comparison', 'retention?window=lifetime', comparisonText.heading],
  ])(
    '%s still opens from its address, with neither link in the nav',
    async ([, address, heading]) => {
      installFakeApi(revenueOnlySaved)
      const { container } = await render(address)

      expect(topHeadingIn(container)).toBe(heading)
      expect(linkTextsIn(sidebarNavIn(container))).toEqual(revenueOnlyNav)
    },
  )

  test('Everything applied from the layout dialog brings Audience and Retention back, with no reload', async () => {
    installFakeApi(revenueOnlySaved)
    const { container } = await render()
    expect(linkTextsIn(sidebarNavIn(container))).toEqual(revenueOnlyNav)

    await applyLayout(container, 'Everything')

    expect(linkTextsIn(sidebarNavIn(container))).toEqual([
      videosLinkText,
      audienceLinkText,
      retentionLinkText,
      yearReportLinkText,
      whatsNewLinkText,
      'Thumbnail preview',
      'Get more views',
    ])
  })

  test('a click on "Get more views" sends studio_link_opened with the view Revenue only', async () => {
    installFakeApi(revenueOnlySaved)
    const { container } = await render()
    const nav = sidebarNavIn(container)
    if (!nav) throw new Error('No nav in the sidebar')
    const link = linkLabelled(nav, getMoreViewsLabel)
    vi.mocked(track).mockClear()

    await clickLeftToTheBrowser(link)

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'upload', place: 'sidebar', view: 'revenue' }],
    ])
  })
})
