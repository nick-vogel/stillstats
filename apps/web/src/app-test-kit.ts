// Test only: what the app-*.test.ts files share. No production file imports it.
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), and drive it by
// its controls. happy-dom evaluates no stylesheet and no media query beyond its default 1024 by
// 768 viewport, and draws nothing, so none shows the toast's look, or what VoiceOver reads for it,
// and the channel h1's test sees only its class, not that the class hides it. Nick checks those at
// /app in a real browser. The toast is Base UI's, portalled to the document's body, so its tests
// find it there, by its landmark and role: its text is the status in the "Notifications" region,
// and its close button is found by its name. happy-dom lays nothing out and finds no element under
// a pointer, so a hover is a dispatched `mouseover`, and an upload tile's hover is the `pointerover`
// and the `mouseenter` Base UI's popover listens for, its leaving the `mouseleave` and a `mousemove`
// far from the card, so no test here shows a real pointer crossing from a tile to its card through
// Base UI's safe polygon; no test shows that a real pointer on the
// toast reaches Base UI's hold, or the toast's place at the bottom of the screen above the account
// menu's open popup; the browser walk checks both in Chrome, and that the close button is on Chrome's
// accessibility tree. The focus hold test focuses the close button after a dispatched Tab, without
// a browser's focus model. Swipe to dismiss, Base UI's own, shows in no test. A sign-in after
// "Sign out" or "Delete me" goes through Google and loads the app anew, so no test reaches a
// second session in one render. The signed-out screen shows no toast whatever the notice holds, so
// its tests pin only that rule; that "Sign out" clears the toasts (`clearToasts`) only once it
// succeeds is pinned from the other side, by a failed sign-out, which keeps the signed-in screen
// and its toasts. The account menu is Base UI's Menu, its popup portalled to the document's body,
// so its tests find it there, by role. happy-dom lays nothing out, so no test sees where the menu
// sits. It moves no focus on a press and finds no element under a press, so the press outside
// tests send the press's events to their target and move focus themselves, as a browser does: off
// the item on a press on nothing focusable, and onto the control a press lands on; no test sees
// that a press reaches the control under it, which a modal menu would stop. The tests open the menu
// with a click, not a real press, or from the focused avatar on ArrowDown, Enter and Space, with
// the key events and the click of detail 0 a browser sends for each, since happy-dom activates no
// button from a key. Those and the arrow key and Escape tests send keys without a browser's focus
// model. The browser walk opens the menu with a real press in Chrome, checks that it sits under
// the avatar at its end, moves focus onto an item with a real arrow key, closes it with a real
// Escape and a real press on nothing, each with focus back on the avatar, closes it with a real
// press on the wordmark, which keeps focus, and opens it with a real Enter, Space and ArrowDown on
// the focused avatar, each with focus on Settings. It walks the menu's items in order with real
// arrow keys, the Theme items among them, and chooses Dark there with a real press on a light
// system: the page changes at once and Settings then checks Dark (creator-analytics#692). The tool
// link test records at the document whether the app left the link's default alone, then prevents
// it, so no test sees the tool open in a new tab. The modified click tests record at the document whether the app left the default
// alone, of the Settings item and of each in-place link (the wordmark, the sidebar, a list title,
// the pager, "Back to videos", a step, a publish day top title), then prevent it, so no test sees a
// page open in a new tab, and each dispatches the click alone, with no press before it. A select is
// found by its role and accessible name, and that name is computed from `aria-label` and `<label>`
// only, a subset of the browser's computation; the browser walk's find of "Date range" in Chrome's
// accessibility tree reads the real one. The Format group and its radios are found the same way,
// their names computed from `aria-labelledby`, `aria-label` and a radio's own text only; the walk's
// find of the "Shorts" radio reads the real one. happy-dom moves focus and sends keys without a
// browser's focus model, so the arrow key test is the only keyboard check of the Format. The charts
// are TanStack Charts', which needs a real layout that happy-dom never gives it, so no test here
// checks how a chart draws, which point a tap on a chart selects, or where its card sits. A test
// that needs a pointer's point sends a mouse move to the library's svg in its own coordinates,
// which happy-dom's identity `getScreenCTM` resolves, as cursor-plot.test.ts does. The browser walk (apps/site/test/screenshot/browser-walk.ts, `pnpm test:browser`) drives
// every chart in Chrome: the stacked metric charts, the audience retention pair and the launch
// chart, under a pointer, the keys, Escape and a tap, with which live region speaks and the content
// security policy held. The chart tests here drive the app's own handlers, which need no layout:
// the keys, the blur rule, the value text and the live region, and the list rows that mark the
// launch chart's lines. The pager's landing tests stub the list table's place, the controls bar's
// height and the page's scroll: they show the scroll worked out from those sizes and where focus
// goes, not where a browser draws the list under the bar or what VoiceOver reads for the table's
// caption. Nick's walk of #236 (#342) covers both. happy-dom focuses an element with no tabindex,
// which a browser does not, so the refused page read and refused sort read tests read the refusal
// message's tabindex as well as where focus is; the browser walk refuses no list read.

import type {
  ChannelEntitlement,
  EntitlementsAnswer,
  ListedChannel,
  Preferences,
  StoredRetentionCurve,
  VideoRow,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, vi } from 'vitest'
import { accountRowLabelOf } from './account-menu.ts'
import { track } from './analytics.ts'
import { pickerLabel } from './channel-picker.ts'
import { formatLabel } from './controls-bar.ts'
import {
  choosePickerWindow,
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import {
  currentLayoutMark,
  layoutItemText,
  layoutNameLabel,
  renameLayoutTitle,
} from './layout-dialog.ts'
import { saveAsNewLayoutText } from './layout-edit.ts'
import { themeLabel } from './settings.ts'
import { settingsName } from './settings-name.ts'
import {
  collapseSidebarLabel,
  expandSidebarLabel,
  menuButtonText,
  sidebarLabel,
} from './sidebar.ts'
import { themeCopyKey } from './theme.ts'
import { bannerLabel } from './whats-new.ts'

export { setViewport } from './fake-api.ts'

/** The app on view, or null with none. */
export let rendered: RenderedApp | null = null

export async function render(address = ''): Promise<RenderedApp> {
  rendered = await renderApp(address)
  return rendered
}

/** For a test that unmounted the app on view itself, so the hook after it unmounts nothing twice. */
export function forgetRendered(): void {
  rendered = null
}

/** The hooks every app test file sets, called once at its top. */
export function setAppHooks(): void {
  beforeEach(() => {
    vi.stubGlobal('confirm', () => true)
    vi.mocked(track).mockClear()
  })

  afterEach(() => {
    rendered?.unmount()
    rendered = null
    vi.unstubAllGlobals()
    vi.useRealTimers()
    // The theme's copy and attribute outlive a render, so no test leaks its theme into the next.
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })
}

export const savePreferences = 'PUT /api/me/preferences'

/**
 * An entitlements answer with Pro offered and the user's fields as given, else no blocks and
 * nothing to subscribe or manage. Each channel is the user's own, picked when it is paid, with no
 * purge date and nothing to subscribe or manage, unless given.
 */
export function entitlementsOf(
  user: Partial<Omit<EntitlementsAnswer, 'channels'>>,
  ...channels: (Pick<ChannelEntitlement, 'channelId' | 'tier'> & Partial<ChannelEntitlement>)[]
): EntitlementsAnswer {
  return {
    paidTierOffered: true,
    canSubscribe: false,
    canManage: false,
    canAddBlock: false,
    canRemoveBlock: false,
    removal: null,
    cancelsAt: null,
    blocks: 0,
    grants: [],
    slotsInUse: 0,
    ...user,
    channels: channels.map((channel) => ({
      owner: true,
      picked: channel.tier === 'paid',
      purgeDate: null,
      canSubscribe: false,
      canManage: false,
      leavesAt: null,
      ...channel,
    })),
  }
}

/** The user's live subscription of one block, its slot taken by the channel. */
export const subscribedToOneBlock = { canManage: true, blocks: 1, slotsInUse: 1 }

/** The fake channel as the user's own, paid, on that subscription. */
export const paidChannelEntitlements = entitlementsOf(subscribedToOneBlock, {
  channelId: fakeChannel.id,
  tier: 'paid',
  canManage: true,
})

/**
 * The toasts' landmark, which Base UI portals to the document's body, outside the app's container,
 * or null before the toaster mounts.
 */
export function notifications(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="region"][aria-label="Notifications"]')
}

/**
 * The text the toast shows, or null with no toast on view. Read in the landmark, as the signed-out
 * screen and a placeholder show a status of their own.
 */
export function toastText(): string | null {
  return notifications()?.querySelector('[role="status"]')?.textContent ?? null
}

export function switchNamed(container: HTMLElement, name: string): HTMLInputElement {
  const label = [...container.querySelectorAll('label.list-switch')].find(
    (each) => each.textContent === name,
  )
  const input = label?.querySelector('input')
  if (!input) throw new Error(`No switch named ${name}`)
  return input
}

export function headingNamed(container: HTMLElement, name: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button.sortable-heading')].find(
    (each) => each.textContent?.startsWith(name),
  )
  if (!button) throw new Error(`No heading named ${name}`)
  return button
}

/**
 * The text a label gives the control inside it: the label's text with the control's own subtree
 * left out, so a select's option texts are no part of its name.
 */
export function labelTextOf(label: HTMLLabelElement, control: Element): string {
  const walker = label.ownerDocument.createTreeWalker(label, NodeFilter.SHOW_TEXT)
  let text = ''
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!control.contains(node)) text += node.textContent ?? ''
  }
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * A select's accessible name: its `aria-label`, else the text of the labels that name it. No
 * `aria-labelledby` and no `title` is read (see the Limits at the top). Each label counts once:
 * happy-dom lists a label that both holds the select and names it with `for` twice.
 */
export function selectNameOf(select: HTMLSelectElement): string {
  const label = select.getAttribute('aria-label')?.trim()
  if (label) return label
  return [...new Set(select.labels)]
    .map((each) => labelTextOf(each, select))
    .join(' ')
    .trim()
}

/**
 * The one combobox whose accessible name is `name`: a select with no `multiple` and a `size` of at
 * most 1, as its implicit ARIA role says. It throws with none, or with more than one, on view.
 */
export function selectNamed(container: HTMLElement, name: string): HTMLSelectElement {
  const found = comboboxesNamed(container, name)
  const [select] = found
  if (!select || found.length > 1) {
    throw new Error(`${found.length} comboboxes named ${name}, not 1`)
  }
  return select
}

/**
 * Every combobox on view whose accessible name is `name`. The size is read from its attribute, as
 * the role is, because happy-dom has no `size` property.
 */
export function comboboxesNamed(container: HTMLElement, name: string): HTMLSelectElement[] {
  return [...container.querySelectorAll('select')].filter(
    (select) =>
      !select.multiple &&
      Number(select.getAttribute('size') ?? 0) <= 1 &&
      selectNameOf(select) === name,
  )
}

export async function choose(container: HTMLElement, label: string, value: string): Promise<void> {
  if (label === 'Date range') return choosePickerWindow(container, value)
  const select = selectNamed(container, label)
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}

/**
 * The sidebar's channel pickers on view: Base UI's Select, whose button is a combobox named "Channel:
 * " and the channel's name (`channelIconLabelOf`). Below 48rem the native select in the header's
 * Menu panel is the picker, which `selectNamed` finds.
 */
export function sidebarPickersIn(container: HTMLElement): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('button[role="combobox"]')].filter(
    (each) => each.getAttribute('aria-label')?.startsWith(`${pickerLabel}: `),
  )
}

/** The sidebar's one channel picker button. It throws with none, or with more than one. */
export function sidebarPickerIn(container: HTMLElement): HTMLButtonElement {
  const found = sidebarPickersIn(container)
  const [picker] = found
  if (!picker || found.length > 1) throw new Error(`${found.length} sidebar pickers, not 1`)
  return picker
}

/**
 * The open sidebar picker's options, in order. Its list is portalled to the document's body, as
 * the account menu is, so they are found in the document.
 */
export function pickerOptions(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')]
}

/**
 * Picks a channel in the sidebar's picker: opens its list with a click, then clicks the option
 * that holds `text`, as `choose` picks in a native select.
 */
export async function pickInSidebar(container: HTMLElement, text: string): Promise<void> {
  await click(sidebarPickerIn(container))
  const option = pickerOptions().find((each) => each.textContent?.includes(text))
  if (!option) throw new Error(`No picker option holding ${text}`)
  await click(option)
}

export function buttonNamed(container: HTMLElement, name: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (each) => each.textContent?.trim() === name,
  )
  if (!button) throw new Error(`No button named ${name}`)
  return button
}

/** Every button with this name, in the order the screen shows them. */
export function buttonsNamed(container: HTMLElement, name: string): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('button')].filter(
    (each) => each.textContent?.trim() === name,
  )
}

/** The text the alert shows, or null with no alert on view. */
export function alertOf(container: HTMLElement): string | null {
  return container.querySelector('p[role="alert"]')?.textContent ?? null
}

export function buttonLabelled(container: HTMLElement, label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (each) => each.getAttribute('aria-label') === label,
  )
  if (!button) throw new Error(`No button labelled ${label}`)
  return button
}

export function linkNamed(container: HTMLElement, name: string): HTMLAnchorElement {
  const link = [...container.querySelectorAll('a')].find((each) => each.textContent === name)
  if (!link) throw new Error(`No link named ${name}`)
  return link
}

/** The first link with this accessible name: the stepper shows its links twice. */
export function linkLabelled(container: HTMLElement, label: string): HTMLAnchorElement {
  const link = container.querySelector<HTMLAnchorElement>(`a[aria-label="${label}"]`)
  if (!link) throw new Error(`No link labelled ${label}`)
  return link
}

/**
 * Stands in for a browser whose language is `locale`: the app passes no locale to Intl, so Intl
 * falls back to the browser's own language. Every other part of Intl stays as it is.
 */
export function defaultNumbersTo(locale: string): void {
  class Defaulted extends Intl.NumberFormat {
    constructor(locales?: string | string[], options?: Intl.NumberFormatOptions) {
      super(locales ?? locale, options)
    }
  }
  const intl = Object.create(Intl) as typeof Intl
  Object.defineProperty(intl, 'NumberFormat', { value: Defaulted })
  vi.stubGlobal('Intl', intl)
}

/** The y axis labels of the charts under `selector`, each chart's top then its bottom. */
export function chartLabels(container: HTMLElement, selector: string): (string | null)[] {
  return [...container.querySelectorAll(`${selector} .chart > .chart-label`)].map(
    (each) => each.textContent,
  )
}

/** Clicks `element`, and lets the requests the click starts, and their renders, land. */
export async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

/**
 * Clicks `element` with `modifier` held, the click alone with no press before it, lets what it
 * starts land, and returns whether the app left the click's default to the browser. happy-dom
 * follows a link no handler prevented, where a browser would open a new tab, so a listener on the
 * document prevents the default to keep the page where it is. React listens on the render
 * container, and on a portal's container, both below the document, so the app has handled the
 * click by the time that listener sees it, and it first records whether the default is still there.
 */
export async function modifiedClick(
  element: HTMLElement,
  modifier: 'metaKey' | 'ctrlKey' | 'shiftKey',
): Promise<boolean> {
  let leftToTheBrowser = false
  const keepPage = (event: Event) => {
    leftToTheBrowser = !event.defaultPrevented
    event.preventDefault()
  }
  document.addEventListener('click', keepPage)

  try {
    await act(async () => {
      element.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, [modifier]: true }),
      )
    })
    await settle()
  } finally {
    document.removeEventListener('click', keepPage)
  }
  return leftToTheBrowser
}

/**
 * Holds the next two reads of `route`: App renders under StrictMode, which mounts each effect twice,
 * so the screen sends each of its reads twice and the second is the one it shows.
 */
export function holdBoth(api: FakeApi, route: string) {
  const reads = [api.hold(route), api.hold(route)]
  return {
    release() {
      for (const read of reads) read.release()
    },
  }
}

/**
 * The channel summary's "Get more views" (stillstats#123), the one link so named outside the
 * sidebar and the header's Menu.
 */
export function summaryUploadLinkIn(container: HTMLElement): HTMLAnchorElement {
  const links = [
    ...container.querySelectorAll<HTMLAnchorElement>(`a[aria-label="${getMoreViewsLabel}"]`),
  ].filter((link) => !link.closest('nav, [role="dialog"]'))
  if (links.length !== 1) throw new Error(`${links.length} summary links labelled Get more views`)
  return links[0] as HTMLAnchorElement
}

/** A card's gray place on the summary: a plain one, or one that holds the card's sentence (stillstats#309). */
export const cardPlace = ':is(.placeholder-card, .placeholder-message)'

/** The list row of the video titled `title`. */
export function rowOf(container: HTMLElement, title: string): HTMLTableRowElement {
  const row = [...container.querySelectorAll<HTMLTableRowElement>('tr.video-list-row')].find(
    (each) => each.querySelector('a')?.textContent === title,
  )
  if (!row) throw new Error(`No row for ${title}`)
  return row
}

export async function pointer(target: Element, type: string, relatedTarget: Element | null = null) {
  await act(async () => {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerType: 'mouse', relatedTarget }),
    )
  })
}

/**
 * The fake API for a video that earned $5.48 over its 1,200 engaged views, an RPM of $4.57, on a
 * channel with revenue consent, with the revenue on both days, half of it from ads, and the
 * preferences `saved`.
 */
export function earningDetailApi(saved: Preferences = {}) {
  const api = installFakeApi(saved)
  api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
  const amounts = (estimatedRevenue: number) => ({
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue / 2,
    estimatedRedPartnerRevenue: 0,
  })
  api.days = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      ...amounts(3),
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      ...amounts(2.48),
    },
  ]
  api.detailRevenue = { ...amounts(5.48), currency: 'USD' }
  return api
}

// The theme (creator-analytics#691). happy-dom runs no head script and evaluates no stylesheet, so
// these tests read the root's `data-theme` and the browser's copy, not the tokens drawn; the browser
// walk checks the first frame and the tokens in Chrome. The copy stands in for the one the head
// script read at load.
/** The theme on the page: the root's attribute and the browser's copy. */
export function pageTheme() {
  return {
    attribute: document.documentElement.getAttribute('data-theme'),
    copy: localStorage.getItem(themeCopyKey),
  }
}

/** The bodies of the preference saves the app sent, in order. */
export function savesOf(api: FakeApi) {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === savePreferences)
    .map(({ body }) => body)
}

/** Settings' Theme radio group, found by its role and name. */
export function settingsThemeGroup(container: HTMLElement): HTMLElement {
  return groupNamed(container, 'radiogroup', themeLabel)
}

/** The names of the checked radios in Settings' Theme group. */
export function checkedTheme(container: HTMLElement): string[] {
  return radiosIn(settingsThemeGroup(container))
    .filter((radio) => radio.getAttribute('aria-checked') === 'true')
    .map((radio) => accessibleNameOf(radio, true))
}

/**
 * The open dialog named "Layout", which Base UI portals to the document's body, or null with none
 * open. It throws with more than one.
 */
export function layoutDialogOrNull(): HTMLElement | null {
  const found = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].filter(
    (each) => accessibleNameOf(each, false) === layoutItemText,
  )
  if (found.length > 1) throw new Error(`${found.length} dialogs named ${layoutItemText}, not 1`)
  return found[0] ?? null
}

/** The open layout dialog. It throws with none open. */
export function layoutDialog(): HTMLElement {
  const dialog = layoutDialogOrNull()
  if (!dialog) throw new Error('No layout dialog open')
  return dialog
}

/** A button's name with its aria-hidden parts left out, as a browser computes it. */
export function nameWithoutHiddenOf(button: HTMLElement): string {
  const named = button.cloneNode(true) as HTMLElement
  for (const hidden of named.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
  return (named.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** The layout dialog's buttons, one per layout, in order. */
export function layoutButtonsIn(dialog: HTMLElement): HTMLButtonElement[] {
  return [...dialog.querySelectorAll<HTMLButtonElement>('li button.layout-choice')]
}

/** The layout dialog's button for the layout named `name`. */
export function layoutButtonNamed(dialog: HTMLElement, name: string): HTMLButtonElement {
  const button = layoutButtonsIn(dialog).find((each) => nameWithoutHiddenOf(each) === name)
  if (!button) throw new Error(`No layout named ${name} in the dialog`)
  return button
}

/**
 * What the dialog lists: each layout's name, whether it is marked current, to assistive technology
 * and on sight, and the text that describes it.
 */
export function layoutChoicesIn(dialog: HTMLElement) {
  return layoutButtonsIn(dialog).map((button) => ({
    name: nameWithoutHiddenOf(button),
    current: button.getAttribute('aria-current') === 'true',
    marked: button.textContent?.includes(currentLayoutMark) ?? false,
    description: (button.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim(),
  }))
}

/** The sidebar's "Layout" item, in its nav (stillstats#210). */
export function sidebarLayoutItemIn(container: HTMLElement): HTMLButtonElement {
  const nav = sidebarNavIn(container)
  if (!nav) throw new Error('No nav in the sidebar')
  return buttonNamed(nav, layoutItemText)
}

/**
 * Opens the layout dialog from the screen on view: the sidebar's "Layout" item from 48rem, else
 * the header Menu's. Returns the dialog.
 */
export async function openLayoutDialogFrom(container: HTMLElement): Promise<HTMLElement> {
  const item = sidebarIn(container)
    ? sidebarLayoutItemIn(container)
    : buttonNamed(await openMenuPanel(container), layoutItemText)
  await click(item)
  return layoutDialog()
}

/**
 * Applies the built-in layout named `name` from the screen on view, as a creator does: opens the
 * layout dialog, then clicks the layout, and the global `confirm` stub answers yes.
 */
export async function applyLayout(container: HTMLElement, name: string): Promise<void> {
  await click(layoutButtonNamed(await openLayoutDialogFrom(container), name))
}

export const listRoute = `GET /api/channels/${fakeChannel.id}/videos`

/**
 * The button that opens the account menu, found by its name: in the open sidebar's column the
 * account row, the avatar, "Settings" over the email and a chevron, named "Settings, " and the
 * email; collapsed, and in the header, the avatar alone, named "Settings". It throws with none, or
 * with more than one.
 */
export function avatarIn(container: HTMLElement): HTMLButtonElement {
  const names = [accountRowLabelOf('nick@example.com'), settingsName]
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].filter((each) =>
    names.includes(each.getAttribute('aria-label') ?? ''),
  )
  const [avatar] = found
  if (!avatar || found.length > 1) throw new Error(`${found.length} account menu buttons, not 1`)
  return avatar
}

/**
 * The open account menu, found by its role. Its popup is portalled to the document's body, outside
 * the app's container, so it is found in the document. Null with the menu closed.
 */
export function accountMenu(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="menu"]')
}

export function openAccountMenu(): HTMLElement {
  const menu = accountMenu()
  if (!menu) throw new Error('No account menu open')
  return menu
}

/** The open account menu's items, in order. */
export function menuItems(): HTMLElement[] {
  return [...openAccountMenu().querySelectorAll<HTMLElement>('[role="menuitem"]')]
}

/** The open account menu's item with this accessible name. */
export function menuItemNamed(name: string): HTMLElement {
  const item = menuItems().find((each) => accessibleNameOf(each, true) === name)
  if (!item) throw new Error(`No menu item named ${name}`)
  return item
}

/** Opens the account menu from its avatar, and returns the menu. */
export async function openMenuFrom(container: HTMLElement): Promise<HTMLElement> {
  await click(avatarIn(container))
  return openAccountMenu()
}

/** Sends `key` to the focused element, as a keyboard does. */
export async function press(key: string): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await settle()
}

/**
 * Sends `key` to the focused button as a keyboard does, with the click whose detail is 0 that a
 * browser activates the button with (on Enter's keydown, on Space's keyup) unless a handler
 * prevents the key. happy-dom activates no button from a key, so this sends that click itself.
 */
export async function pressToActivate(key: 'Enter' | ' '): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    const keptDown = target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    )
    const activate = () =>
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }))
    if (key === 'Enter' && keptDown) activate()
    const keptUp = target.dispatchEvent(
      new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }),
    )
    if (key === ' ' && keptDown && keptUp) activate()
  })
  await settle()
}

/** The sidebar, or null with none in the page. */
export function sidebarIn(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('.sidebar')
}

/** The sidebar's nav, which holds its links, or null with no sidebar in the page. */
export function sidebarNavIn(container: HTMLElement): HTMLElement | null {
  return (
    sidebarIn(container)?.querySelector<HTMLElement>(`nav[aria-label="${sidebarLabel}"]`) ?? null
  )
}

export function sidebarLink(container: HTMLElement, name: string): HTMLAnchorElement {
  const sidebar = sidebarIn(container)
  if (!sidebar) throw new Error('No sidebar')
  return linkNamed(sidebar, name)
}

/** The text of each sidebar link marked as the current page. */
export function currentSidebarLinks(container: HTMLElement): (string | null)[] {
  return [...(sidebarIn(container)?.querySelectorAll('a[aria-current="page"]') ?? [])].map(
    (each) => each.textContent,
  )
}

/** The accessible name of each `nav` in the page, from `aria-label` or `aria-labelledby`. */
export function navNamesIn(container: HTMLElement): string[] {
  return [...container.querySelectorAll('nav')].map((nav) => {
    const labelledBy = nav.getAttribute('aria-labelledby')
    const name = labelledBy
      ? labelledBy
          .split(' ')
          .map((id) => container.ownerDocument.getElementById(id)?.textContent ?? '')
          .join(' ')
      : (nav.getAttribute('aria-label') ?? '')
    return name.trim()
  })
}

/** The sidebar's toggle, the one button in it named for collapsing or expanding it, or null. */
export function sidebarToggleOrNullIn(container: HTMLElement): HTMLButtonElement | null {
  const names = [collapseSidebarLabel, expandSidebarLabel]
  return (
    [...(sidebarIn(container)?.querySelectorAll('button') ?? [])].find((each) =>
      names.includes(accessibleNameOf(each, true)),
    ) ?? null
  )
}

export function sidebarToggleIn(container: HTMLElement): HTMLButtonElement {
  const toggle = sidebarToggleOrNullIn(container)
  if (!toggle) throw new Error('No toggle in the sidebar')
  return toggle
}

export const sidebarOpen = { button: collapseSidebarLabel, state: 'expanded' }

/** The bodies of the preference saves made since request number `before`. */
export function savesSince(api: FakeApi, before: number): unknown[] {
  return api.requests
    .slice(before)
    .filter(({ method, path }) => `${method} ${path}` === savePreferences)
    .map(({ body }) => body)
}

/** The sidebar's "Get more views" item's accessible name, approved word for word (stillstats#100). */
export const getMoreViewsLabel =
  'Get more views. Upload a video in YouTube Studio. Opens in a new tab.'

/**
 * Clicks a link, and answers whether the app, which React listens for below the document, left the
 * default to the browser. happy-dom follows a link no handler prevented, so the click is prevented
 * after that is recorded.
 */
export async function clickLeftToTheBrowser(link: HTMLElement): Promise<boolean> {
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
  return leftToTheBrowser
}

export const anotherChannel: ListedChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }

/** Two videos of three processed days each, for the launch chart. */
export const videoA = {
  ...fakeVideo,
  id: 'video-a',
  title: 'Video A',
  engagedViewsByDay: [10, 20, 30],
}
export const videoB = {
  ...fakeVideo,
  id: 'video-b',
  title: 'Video B',
  engagedViewsByDay: [90, 5, 60],
}

/** $5.48 over the channel's 1,200 engaged views, `noFormatRevenue` of it tied to no format. */
export const summaryRevenueOf = (noFormatRevenue: number) => ({
  estimatedRevenue: 5.48,
  estimatedAdRevenue: 2.74,
  estimatedRedPartnerRevenue: 0,
  currency: 'USD' as const,
  noFormatRevenue,
  everyFormatRevenue: 5.48,
})

/** The channel summary's days, two of them, with no stored history. */
export const fakeDays = [
  { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
  { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
]

/** Whether each element comes after the one before it in the document. */
export function inDocumentOrder(elements: Element[]): boolean {
  return elements.every((each, index) => {
    const before = elements[index - 1]
    return (
      !before || Boolean(before.compareDocumentPosition(each) & Node.DOCUMENT_POSITION_FOLLOWING)
    )
  })
}

/** The header's Menu button, or null with none in the page (creator-analytics#891). */
export function menuButtonOrNullIn(container: HTMLElement): HTMLButtonElement | null {
  const header = container.querySelector<HTMLElement>('header')
  return header ? (buttonsNamed(header, menuButtonText)[0] ?? null) : null
}

export function menuButtonIn(container: HTMLElement): HTMLButtonElement {
  const button = menuButtonOrNullIn(container)
  if (!button) throw new Error('No Menu button in the header')
  return button
}

/** The panel the header's Menu button controls, found through its `aria-controls`. */
export function menuPanelIn(container: HTMLElement): HTMLElement {
  const id = menuButtonIn(container).getAttribute('aria-controls')
  const panel = id ? document.getElementById(id) : null
  if (!panel) throw new Error('No element the Menu button controls')
  return panel
}

/** Whether the header's Menu says it is open, and whether its panel is on view. */
export function menuStateIn(container: HTMLElement) {
  return {
    expanded: menuButtonIn(container).getAttribute('aria-expanded'),
    hidden: menuPanelIn(container).hidden,
  }
}

export const menuOpen = { expanded: 'true', hidden: false }

export const menuClosed = { expanded: 'false', hidden: true }

/** Opens the header's Menu with a press of its button, and returns its panel. */
export async function openMenuPanel(container: HTMLElement): Promise<HTMLElement> {
  await click(menuButtonIn(container))
  const panel = menuPanelIn(container)
  if (panel.hidden) throw new Error('The Menu panel did not open')
  return panel
}

/** The Menu panel's nav, which holds the channel screens' links. */
export function menuNavIn(panel: HTMLElement): HTMLElement {
  const nav = panel.querySelector<HTMLElement>(`nav[aria-label="${sidebarLabel}"]`)
  if (!nav) throw new Error('No nav in the Menu panel')
  return nav
}

/**
 * The channel summary grid's cards in order, each its card type, its width and height in columns
 * and rows, and its start column and row, from the custom properties the stylesheet places it by:
 * happy-dom lays nothing out, and the browser walk checks the widths Chrome draws (stillstats#127).
 */
export function summaryGridIn(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>('.summary-grid > [data-card-type]')].map(
    (child) => ({
      type: child.dataset.cardType,
      width: Number(child.style.getPropertyValue('--card-width')),
      rows: Number(child.style.getPropertyValue('--card-rows')),
      column: Number(child.style.getPropertyValue('--card-column')),
      row: Number(child.style.getPropertyValue('--card-row')),
    }),
  )
}

/** The grid row after the last row the cards take, so the first row of the next. */
export function rowAfter(...cards: ReturnType<typeof summaryGridIn>): number {
  return Math.max(...cards.map(({ row, rows }) => row + rows))
}

/** The headings of the columns of the table in `place`, the video list's by default, without their sort marks. */
export function columnHeadingsIn(container: HTMLElement, place = '.video-list'): string[] {
  return [...container.querySelectorAll(`${place} thead th`)].map(({ textContent }) =>
    (textContent ?? '').replace(/[↑↓]/g, ''),
  )
}

/** The headings of the metric charts on view, in order. */
export function chartHeadingsIn(container: HTMLElement) {
  return [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
}

/** The texts of the notes on the page, in order. */
export function notesIn(container: HTMLElement) {
  return [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent)
}

/** The texts of the links in `nav`, in order, none with no nav. */
export function linkTextsIn(nav: HTMLElement | null) {
  return [...(nav?.querySelectorAll('a') ?? [])].map((each) => each.textContent)
}

/** The types of the summary grid's cards, in order. */
export function summaryTypesIn(container: HTMLElement) {
  return summaryGridIn(container).map(({ type }) => type)
}

/** Each type and width of the summary grid's cards, in order. */
export function summaryWidthsIn(container: HTMLElement) {
  return summaryGridIn(container).map(({ type, width }) => [type, width])
}

/** The edit mode bar above the summary's grid (stillstats#129), or null outside edit mode. */
export function editBarOrNullIn(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('section[aria-label="Editing layout"]')
}

export function editBarIn(container: HTMLElement): HTMLElement {
  const bar = editBarOrNullIn(container)
  if (!bar) throw new Error('No edit mode bar on view')
  return bar
}

/** The summary grid's focusable cards in order. */
export function editCardsIn(container: HTMLElement) {
  return [
    ...container.querySelectorAll<HTMLElement>('.summary-grid > [data-card-type][tabindex="0"]'),
  ]
}

/** The focusable card of `type` in edit mode. */
export function editCardOf(container: HTMLElement, type: string): HTMLElement {
  const card = editCardsIn(container).find((each) => each.dataset.cardType === type)
  if (!card) throw new Error(`No focusable ${type} card`)
  return card
}

/** Starts edit mode as a creator does: opens the layout dialog, then presses "Edit layout". */
export async function startEditMode(container: HTMLElement): Promise<void> {
  await click(buttonNamed(await openLayoutDialogFrom(container), 'Edit layout'))
}

/** Sends `key` to the focused element with the modifiers given, as `press` does. */
export async function pressWith(
  key: string,
  modifiers: { shiftKey?: boolean; altKey?: boolean } = {},
) {
  const target = document.activeElement ?? document.body
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers }),
    )
  })
  await settle()
}

/**
 * The open dialog that asks a layout's name (stillstats#131), titled "Save as new layout" or
 * "Rename layout", or null with none open.
 */
export function nameDialogOrNull(): HTMLElement | null {
  const titles = [saveAsNewLayoutText, renameLayoutTitle]
  const found = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].filter((each) =>
    titles.includes(accessibleNameOf(each, false)),
  )
  if (found.length > 1) throw new Error(`${found.length} name dialogs open, not 1`)
  return found[0] ?? null
}

export function nameDialog(): HTMLElement {
  const dialog = nameDialogOrNull()
  if (!dialog) throw new Error('No name dialog open')
  return dialog
}

/** The open name dialog's "Name" field. */
export function nameFieldIn(dialog: HTMLElement): HTMLInputElement {
  return controlLabelled<HTMLInputElement>(dialog, layoutNameLabel)
}

/** Picks `name` from the "Add card" menu `trigger` opens. */
export async function addCardFrom(trigger: HTMLElement, name: string): Promise<void> {
  await click(trigger)
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (each) => each.textContent === name,
  )
  if (!item) throw new Error(`No ${name} item in "Add card"`)
  await click(item)
}

/** The screen's top heading, or null with none. */
export function topHeadingIn(container: HTMLElement): string | null {
  return container.querySelector('h1')?.textContent ?? null
}

/** The "What's new" banner, the region named `bannerLabel`, or null when it is not on view. */
export function bannerIn(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>(`section[aria-label="${bannerLabel}"]`)
}

/**
 * An element's accessible name as these tests compute it: the text of the elements its
 * `aria-labelledby` names, joined, else its `aria-label`, else, with `fromContent`, its own text.
 * A subset of the browser's computation (see the Limits at the top).
 */
export function accessibleNameOf(element: Element, fromContent: boolean): string {
  const ids = element.getAttribute('aria-labelledby')?.trim()
  if (ids) {
    return ids
      .split(/\s+/)
      .map((id) => element.ownerDocument.getElementById(id)?.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  const label = element.getAttribute('aria-label')?.trim()
  if (label) return label
  return fromContent ? (element.textContent ?? '').replace(/\s+/g, ' ').trim() : ''
}

/** The one element on view with this role and accessible name. It throws with none or several. */
export function groupNamed(container: HTMLElement, role: string, name: string): HTMLElement {
  const found = [...container.querySelectorAll<HTMLElement>(`[role="${role}"]`)].filter(
    (each) => accessibleNameOf(each, false) === name,
  )
  const [group] = found
  if (!group || found.length > 1) throw new Error(`${found.length} ${role}s named ${name}, not 1`)
  return group
}

/** The radios in `group`, in order. */
export function radiosIn(group: HTMLElement): HTMLElement[] {
  return [...group.querySelectorAll<HTMLElement>('[role="radio"]')]
}

/** The one radio in `group` with this accessible name. */
export function radioNamed(group: HTMLElement, name: string): HTMLElement {
  const radio = radiosIn(group).find((each) => accessibleNameOf(each, true) === name)
  if (!radio) throw new Error(`No radio named ${name}`)
  return radio
}

/** The controls bar's Format group, found by its role and name. */
export function formatGroup(container: HTMLElement): HTMLElement {
  return groupNamed(container, 'radiogroup', formatLabel)
}

/** Picks the format named `label` in the controls bar. */
export async function chooseFormat(container: HTMLElement, label: string): Promise<void> {
  await click(radioNamed(formatGroup(container), label))
}

/** A stored curve of a video in the list, read on 2026-11-18 at noon UTC. */
export function storedCurveOf(video: VideoRow, top: number): StoredRetentionCurve {
  return {
    video: {
      id: video.id,
      title: video.title,
      durationSeconds: video.durationSeconds,
      publishedAt: video.publishedAt,
    },
    readAt: '2026-11-18T12:00:00.000Z',
    points: [
      { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: top },
      { elapsedVideoTimeRatio: 0.5, audienceWatchRatio: top / 2 },
      { elapsedVideoTimeRatio: 1, audienceWatchRatio: top / 4 },
    ],
  }
}

/** The list's videos, `count` of them, each with an id and a title of its own. */
export function comparedVideos(count: number): VideoRow[] {
  return Array.from({ length: count }, (_, index) => ({
    ...fakeVideo,
    id: `video-${index + 1}`,
    title: `Video ${index + 1}`,
  }))
}

/** The retention comparison's pick box for a video, found by its label's title. */
export function pickBoxOf(container: HTMLElement, title: string): HTMLButtonElement {
  const box = [
    ...container.querySelectorAll<HTMLButtonElement>('.comparison-videos [role="checkbox"]'),
  ].find(
    (each) => each.labels?.[0]?.querySelector('.comparison-video-title')?.textContent === title,
  )
  if (!box) throw new Error(`No pick box for ${title}`)
  return box
}

/** The control a `<label>` with this text names through its `for`. */
export function controlLabelled<E extends HTMLElement>(container: HTMLElement, text: string): E {
  const label = [...container.querySelectorAll('label')].find(
    (each) => each.textContent?.trim() === text,
  )
  const control = label?.htmlFor ? container.ownerDocument.getElementById(label.htmlFor) : null
  if (!control) throw new Error(`No control labelled ${text}`)
  return control as E
}

/**
 * Types `text` into a field as a browser does: through the element's native value setter, which
 * React's change tracking reads, then an input event.
 */
export async function typeInto(field: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const prototype = Object.getPrototypeOf(field) as object
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  await act(async () => {
    setter?.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle()
}

/** Renders the app at `address` for a visitor the API answers 401. */
export async function renderSignedOut(api: FakeApi, address: string) {
  // StrictMode reads the session twice.
  for (let read = 0; read < 2; read += 1) {
    api.failNext('GET /api/me', { status: 401, body: { error: 'unauthenticated' } })
  }
  return render(address)
}
