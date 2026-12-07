// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), with
// `release_summary_rhythm` on in the client settings unless a test turns it off. happy-dom lays
// nothing out, so no test here sees where a toggletip sits, that it stays inside the window, or that
// the purge note sits 1.5rem under the numbers table; the browser walk checks the toggletip's place
// at 1440px and 375px in Chrome. The toggletip is Base UI's Popover, portalled to the document's
// body, so its tests find it there, by its role and name. happy-dom activates no button from a key
// and moves no focus on a press, so Enter is sent with the click of detail 0 a browser sends, and a
// press outside sends the press's events to the body and takes focus off the popup itself, as a
// browser does (app.test.ts's header holds the same caveats); the walk opens the toggletip with a
// real press and a real Enter in Chrome, and closes it with a real Escape. Base UI gives focus back
// after a press outside only where `focus()` reads its `preventScroll` option, which happy-dom's
// does not, so the press outside lends it a `focus()` that reads it, as a browser's does.

import { appliedCopyOf, type CardType, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'
import { longDateOf } from './processing.ts'
import { revenueText } from './revenue.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const currencyNote = revenueText.currencyNote
const noFormatNote = "YouTube ties $0.50 of this channel's revenue to no video or format."
const historyNote = 'In this range, impressions and click-through rate run to October 4, 2026.'
const purgeNote = `Your subscription has ended. This history is deleted on ${longDateOf('2026-12-17')}.`
const cardNotes = [currencyNote, noFormatNote, historyNote]

/**
 * An ended channel seen by its owner, with revenue consent: it earned $5.48 over two days, $0.50 of
 * it tied to no format, and its stored history covers both days, to be deleted on 2026-12-17. So
 * the note on the currency, the no-format note, the history note and the purge note all show.
 */
function everyNoteApi(saved: Preferences = {}, flag = true): FakeApi {
  const api = installFakeApi(saved)
  if (flag) {
    api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: true } }
  }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  const amounts = (estimatedRevenue: number) => ({
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue / 2,
    estimatedRedPartnerRevenue: 0,
  })
  api.summaryDays = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      impressions: 100,
      ctr: 0.05,
      ...amounts(3),
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      impressions: 100,
      ctr: 0.05,
      ...amounts(2.48),
    },
  ]
  api.summaryRevenue = {
    ...amounts(5.48),
    currency: 'USD',
    noFormatRevenue: 0.5,
    everyFormatRevenue: 5.48,
  }
  api.summaryHistory = {
    impressions: 200,
    ctr: 0.05,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
    purgeDate: '2026-12-17',
  }
  api.entitlements = {
    ...api.entitlements,
    paidTierOffered: true,
    canSubscribe: true,
    channels: [
      {
        channelId: api.channels[0]?.id ?? '',
        tier: 'free',
        owner: true,
        picked: false,
        purgeDate: '2026-12-17',
        canSubscribe: true,
        canManage: false,
        leavesAt: null,
      },
    ],
  }
  return api
}

async function render(): Promise<HTMLElement> {
  rendered = await renderApp('?window=last28')
  return rendered.container
}

/** The summary grid's child of this card type. */
function gridChild(container: HTMLElement, type: CardType): HTMLElement {
  const child = container.querySelector<HTMLElement>(`.summary-grid > [data-card-type="${type}"]`)
  if (!child) throw new Error(`No ${type} card on the grid`)
  return child
}

/** Each button on the summary's cards, as its card type and its accessible name. */
function cardButtonsIn(container: HTMLElement): [string | undefined, string | null][] {
  return [...container.querySelectorAll<HTMLButtonElement>('.summary-grid .card button')].map(
    (button) => [
      button.closest<HTMLElement>('[data-card-type]')?.dataset.cardType,
      button.getAttribute('aria-label') ?? button.textContent,
    ],
  )
}

/** The info button named `name` on the card of this type. */
function infoButton(container: HTMLElement, type: CardType, name: string): HTMLButtonElement {
  const button = gridChild(container, type).querySelector<HTMLButtonElement>(
    `button[aria-label="${name}"]`,
  )
  if (!button) throw new Error(`No "${name}" button on the ${type} card`)
  return button
}

/** The open toggletips, found by their role in the document's body, as their name and texts. */
function openToggletips(): { name: string | null; texts: (string | null)[] }[] {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].map((dialog) => ({
    name: dialog.getAttribute('aria-label'),
    texts: [...dialog.querySelectorAll('p')].map(({ textContent }) => textContent),
  }))
}

/**
 * The open toggletips' accessible descriptions, as a screen reader gets them: the text of each
 * element the dialog's `aria-describedby` names, in its order.
 */
function openToggletipDescriptions(): (string | null | undefined)[][] {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].map((dialog) =>
    (dialog.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent),
  )
}

/** How many times `text` shows in the document. */
function timesShown(text: string): number {
  return document.body.textContent?.split(text).length - 1
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

/** Sends `key` to the focused element, as a keyboard does. */
async function press(key: string): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await settle()
}

/**
 * Sends Enter to the focused button as a keyboard does, with the click whose detail is 0 that a
 * browser activates the button with unless a handler prevents the key.
 */
async function pressEnter(): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    const keptDown = target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
    if (keptDown) {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }))
    }
    target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
  })
  await settle()
}

/**
 * A press on nothing outside the toggletip, as a browser sends it. Base UI gives focus back to the
 * button after a press outside only where `focus()` reads its `preventScroll` option, as Chrome,
 * Safari and Firefox do; happy-dom reads no option, so for the press its `focus()` reads it too.
 */
async function pressOutside(): Promise<void> {
  const focus = HTMLElement.prototype.focus
  const readsOptions = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
    this: HTMLElement,
    options?: FocusOptions,
  ) {
    void options?.preventScroll
    focus.call(this)
  })
  onTestFinished(() => readsOptions.mockRestore())
  await act(async () => {
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    // A browser takes focus off the popup when the press lands on nothing focusable; happy-dom
    // moves no focus on a press, so the test does.
    ;(document.activeElement as HTMLElement | null)?.blur()
    document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  })
  await settle()
}

/** Whether each element comes after the one before it in the document. */
function inDocumentOrder(elements: Element[]): boolean {
  return elements.every((each, index) => {
    const before = elements[index - 1]
    return (
      !before || Boolean(before.compareDocumentPosition(each) & Node.DOCUMENT_POSITION_FOLLOWING)
    )
  })
}

/** The purge note's paragraph, found by its text. */
function purgeNoteIn(container: HTMLElement): HTMLElement {
  const notes = [...container.querySelectorAll<HTMLElement>('p')].filter(({ textContent }) =>
    textContent?.startsWith(purgeNote),
  )
  const [note] = notes
  if (notes.length !== 1 || !note) throw new Error(`${notes.length} purge notes show`)
  return note
}

describe("the summary's notes on their cards (stillstats#255)", () => {
  test("each note's text is in its card's toggletip, word for word and in order, and nowhere else", async () => {
    everyNoteApi()
    const container = await render()

    for (const note of cardNotes) expect(timesShown(note)).toBe(0)

    await click(infoButton(container, 'revenue', 'About this revenue'))
    expect(openToggletips()).toEqual([
      { name: 'About this revenue', texts: [currencyNote, noFormatNote] },
    ])
    expect(cardNotes.map(timesShown)).toEqual([1, 1, 0])
    await press('Escape')

    for (const type of ['impressions', 'ctr'] as const) {
      await click(infoButton(container, type, 'About the stored history'))
      expect(openToggletips()).toEqual([{ name: 'About the stored history', texts: [historyNote] }])
      expect(cardNotes.map(timesShown)).toEqual([0, 0, 1])
      await press('Escape')
    }
    expect(openToggletips()).toEqual([])
  })

  test("each toggletip is described by its note's text, in order, so a screen reader reads the note as it opens", async () => {
    everyNoteApi()
    const container = await render()

    await click(infoButton(container, 'revenue', 'About this revenue'))
    expect(openToggletipDescriptions()).toEqual([[currencyNote, noFormatNote]])
    await press('Escape')

    for (const type of ['impressions', 'ctr'] as const) {
      await click(infoButton(container, type, 'About the stored history'))
      expect(openToggletipDescriptions()).toEqual([[historyNote]])
      await press('Escape')
    }
  })

  test('only the revenue, impressions and CTR cards carry an info button, each with its approved name', async () => {
    everyNoteApi()
    const container = await render()

    expect(cardButtonsIn(container)).toEqual([
      ['revenue', 'About this revenue'],
      ['impressions', 'About the stored history'],
      ['ctr', 'About the stored history'],
    ])
  })

  test('the revenue card carries no info button when no revenue note shows', async () => {
    const api = everyNoteApi()
    api.channels = api.channels.map((channel) => ({ ...channel, revenueConsentedAt: null }))
    api.summaryRevenue = { refusal: 'consent_missing' }
    const container = await render()

    expect(cardButtonsIn(container)).toEqual([
      ['revenue', 'Give revenue consent'],
      ['impressions', 'About the stored history'],
      ['ctr', 'About the stored history'],
    ])
    expect(timesShown(currencyNote)).toBe(0)
  })

  describe('the toggletip opens and closes', () => {
    test.for([
      ['a press', click],
      [
        'Enter',
        async (button: HTMLElement) => {
          button.focus()
          await pressEnter()
        },
      ],
    ] as const)('it opens on %s, with focus in it', async ([, open]) => {
      everyNoteApi()
      const container = await render()
      const button = infoButton(container, 'revenue', 'About this revenue')

      await open(button)

      expect(openToggletips().map(({ name }) => name)).toEqual(['About this revenue'])
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)
    })

    test.for([
      ['Escape', () => press('Escape')],
      ['a press outside it', pressOutside],
      [
        'a second press on its button',
        () => click(infoButton(document.body, 'revenue', 'About this revenue')),
      ],
    ] as const)('it closes on %s, with focus back on its button', async ([, close]) => {
      everyNoteApi()
      const container = await render()
      const button = infoButton(container, 'revenue', 'About this revenue')
      await click(button)
      expect(openToggletips()).toHaveLength(1)

      await close()

      expect(openToggletips()).toEqual([])
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(button)
    })
  })

  test('the purge note and its subscribe-again link follow the numbers table, shown with no press, and no notes row shows', async () => {
    everyNoteApi()
    const container = await render()
    const note = purgeNoteIn(container)
    const link = [...note.querySelectorAll('a')].find(
      ({ textContent }) => textContent === 'Subscribe again',
    )
    if (!link) throw new Error('No subscribe-again link in the purge note')

    expect(inDocumentOrder([gridChild(container, 'numbersTable'), note])).toBe(true)
    expect(container.querySelector('.summary-grid')?.contains(note)).toBe(false)
    expect(link.getAttribute('href')).toBe('/settings')
    expect(container.querySelector('.summary-grid-notes')).toBeNull()
    expect(
      [...(container.querySelector('.summary-grid')?.children ?? [])].every(
        (child) => (child as HTMLElement).dataset.cardType !== undefined,
      ),
    ).toBe(true)
  })

  test.for([
    ['the metric cards and the numbers table', ['charts']],
    ['the metric cards alone', ['charts', 'numbersTable']],
  ] as const)('a layout of %s still shows every note', async ([, dropped]) => {
    const everything = appliedCopyOf('everything')
    everyNoteApi({
      layout: {
        ...everything,
        cards: everything.cards.filter(
          ({ type }) => !(dropped as readonly string[]).includes(type),
        ),
      },
    })
    const container = await render()

    expect(container.querySelector('.summary-grid [data-card-type="charts"]')).toBeNull()
    expect(cardButtonsIn(container).map(([type]) => type)).toEqual([
      'revenue',
      'impressions',
      'ctr',
    ])
    purgeNoteIn(container)
    await click(infoButton(container, 'revenue', 'About this revenue'))
    expect(openToggletips()[0]?.texts).toEqual([currencyNote, noFormatNote])
    await press('Escape')
    await click(infoButton(container, 'ctr', 'About the stored history'))
    expect(openToggletips()[0]?.texts).toEqual([historyNote])
  })

  test("with the flag off, the summary shows today's notes row before the charts, and no info button", async () => {
    everyNoteApi({}, false)
    const container = await render()
    const row = container.querySelector('.summary-grid > .summary-grid-notes')
    if (!row) throw new Error('No notes row')

    expect([...row.querySelectorAll('p.note')].map(({ textContent }) => textContent)).toEqual([
      currencyNote,
      noFormatNote,
      historyNote,
      `${purgeNote} Subscribe again`,
    ])
    expect(inDocumentOrder([row, gridChild(container, 'charts')])).toBe(true)
    expect(cardButtonsIn(container)).toEqual([])
  })
})
