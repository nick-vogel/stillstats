// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom, which has no canvas, clipboard, share sheet or
// layout, so a stand-in draws each picture as a line of text and the browser's own ways out are
// stand-ins too. The browser walk (`pnpm test:browser`) draws the real picture in Chrome, pastes it
// from the real clipboard, saves it and drives the panel at 1280, 728 and 390 pixels. Only a phone
// shows its real share sheet, and only Discord its real preview: Nick tries both on staging.

import type {
  ListedChannel,
  YearReportMetric,
  YearRevenue,
  YearTotals,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { click, type FakeApi, fakeChannel, installFakeApi, renderApp, settle } from './fake-api.ts'
import type { YearImage, YearImageSize } from './year-image.ts'
import { drawYearImage, type YearPicture } from './year-image-draw.ts'
import { dollars, totals } from './year-image-fixture.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./year-image-draw.ts', () => ({ drawYearImage: vi.fn() }))

const otherChannel: ListedChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }

/** A drawing the test holds back, to land it when it says. */
interface HeldDrawing {
  land(): Promise<void>
  fail(): Promise<void>
}

/** The next drawings, once `holdDrawings` is called. */
let held: HeldDrawing[] | null = null

/** What a stand-in's file holds: the size, the year and the metrics it was asked to draw. */
function textOf(image: YearImage, size: YearImageSize): string {
  return `${size} ${image.year}: ${image.metrics.map(({ label }) => label).join(', ')}`
}

function holdDrawings(): HeldDrawing[] {
  held = []
  return held
}

const unmounts: (() => void)[] = []
const desk = { width: window.innerWidth, height: window.innerHeight }

function setWindow(size: { width: number; height: number }): void {
  const { happyDOM } = window as unknown as { happyDOM: { setViewport(size: object): void } }
  happyDOM.setViewport(size)
}

/** Stands in for one of the browser's own ways out, or takes it away with `undefined`. */
function setNavigator(name: 'clipboard' | 'share' | 'canShare', value: unknown): void {
  Object.defineProperty(navigator, name, { configurable: true, value })
}

beforeEach(() => {
  vi.mocked(track).mockClear()
  vi.mocked(drawYearImage).mockImplementation((image, size) => {
    const text = textOf(image, size)
    const picture: YearPicture = {
      blob: new Blob([text], { type: 'image/png' }),
      url: `data:image/png,${encodeURIComponent(text)}`,
      width: size === 'chat' ? 1650 : 1080,
      height: size === 'chat' ? 1050 : 1920,
    }
    if (!held) return Promise.resolve(picture)
    const { promise, resolve, reject } = Promise.withResolvers<YearPicture>()
    held.push({
      land: () => act(async () => resolve(picture)),
      fail: () => act(async () => reject(new Error('No canvas'))),
    })
    return promise
  })
  vi.stubGlobal(
    'ClipboardItem',
    class {
      items: Record<string, Promise<Blob>>
      constructor(items: Record<string, Promise<Blob>>) {
        this.items = items
      }
    },
  )
})

afterEach(() => {
  for (const unmount of unmounts.splice(0)) unmount()
  held = null
  setWindow(desk)
  for (const name of ['clipboard', 'share', 'canShare'] as const) setNavigator(name, undefined)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** A channel on its running year, with the flag on whatever the suite's flags say. */
function apiWithYears(more: Partial<YearTotals> = {}): FakeApi {
  const api = installFakeApi()
  const { flags } = api.clientSettings
  api.clientSettings = { ...api.clientSettings, flags: { ...flags, release_year_report: true } }
  api.creationDay = '2023-05-12'
  api.lastProcessedDay = '2026-12-28'
  api.yearTotals = {
    2026: totals(12, more),
    2025: totals(15, more),
    2024: totals(6, more),
    2023: totals(3, more),
  }
  return api
}

async function render(address = 'year-report'): Promise<HTMLElement> {
  const { container, unmount } = await renderApp(address)
  unmounts.push(unmount)
  return container
}

function named<T extends HTMLElement>(selector: string, name: string, within: ParentNode): T {
  const found = [...within.querySelectorAll<T>(selector)].find(
    (each) => (each.getAttribute('aria-label') ?? each.textContent) === name,
  )
  if (!found) throw new Error(`No "${name}"`)
  return found
}

function shareButton(): HTMLButtonElement {
  return named('.year-actions button', 'Share image', document)
}

/** The open panel, or null. */
function panel(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"].year-image')
}

function openPanel(): HTMLElement {
  const open = panel()
  if (!open) throw new Error('The panel is not open')
  return open
}

/** Opens the panel, whose code loads on the first press. */
async function open(): Promise<void> {
  await click(shareButton())
  await vi.waitFor(openPanel)
  await settle()
}

async function press(name: string): Promise<void> {
  await click(named('button', name, openPanel()))
  await settle()
}

function box(name: string): HTMLInputElement {
  const found = [...openPanel().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(
    ({ labels }) => labels?.[0]?.textContent === name,
  )
  if (!found) throw new Error(`No box "${name}"`)
  return found
}

function boxes(): HTMLInputElement[] {
  return [...openPanel().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
}

function namesOf(some: HTMLInputElement[]) {
  return some.map(({ labels }) => labels?.[0]?.textContent)
}

async function toggle(name: string): Promise<void> {
  await click(box(name))
  await settle()
}

async function chooseSize(name: 'Chat' | 'Story'): Promise<void> {
  await click(named('[role="radio"]', name, openPanel()))
  await settle()
}

/** What the picture on screen holds, as its stand-in wrote it. */
function shown(): string | null {
  const image = document.querySelector<HTMLImageElement>('.year-image img')
  return image && decodeURIComponent(image.src.replace('data:image/png,', ''))
}

function message(): string | null | undefined {
  return openPanel().querySelector('[role="status"]')?.textContent
}

/** The order list's places from the top, a free one its number alone. */
function places(): (string | null)[] {
  return [...openPanel().querySelectorAll('.year-image-order li')].map((each) => each.textContent)
}

/** The buttons of the order list by their spoken names, with those that do nothing in brackets. */
function movers(): string[] {
  return [...openPanel().querySelectorAll('.year-image-order button')].map((each) => {
    const name = each.getAttribute('aria-label') ?? ''
    return each.getAttribute('aria-disabled') === 'true' ? `(${name})` : name
  })
}

/** Presses a button of the order list as a click does, which gives it the focus first. */
async function move(name: string): Promise<HTMLButtonElement> {
  const button = named<HTMLButtonElement>('button', name, openPanel())
  button.focus()
  await click(button)
  await settle()
  return button
}

/** What the panel's live regions that are read whole say from now on, a line for each change. */
function heard(): string[] {
  const lines: string[] = []
  const regions = openPanel().querySelectorAll('[aria-live][aria-atomic="true"], [role="status"]')
  for (const region of regions) {
    const watch = new MutationObserver(() => {
      if (region.textContent) lines.push(region.textContent)
    })
    watch.observe(region, { characterData: true, childList: true, subtree: true })
    unmounts.unshift(() => watch.disconnect())
  }
  return lines
}

function buttons(): (string | null)[] {
  return [...openPanel().querySelectorAll('.year-image-footer button')].map(
    (each) => each.textContent,
  )
}

/** The Year image's own events, each as it was sent. */
function events() {
  return vi
    .mocked(track)
    .mock.calls.map(([event]) => event)
    .filter(({ name }) => name.startsWith('year_report_image'))
}

const opened = { name: 'year_report_image_opened' }

/** A clipboard that reads what it is given, as the browser does, before it says the copy is done. */
function clipboard(): string[] {
  const copied: string[] = []
  setNavigator('clipboard', {
    async write([item]: { items: Record<string, Promise<Blob>> }[]) {
      const blob = await item?.items['image/png']
      if (blob) copied.push(await blob.text())
    },
  })
  return copied
}

function refuse(name: string) {
  return () => Promise.reject(new DOMException('Refused', name))
}

/** The files the page hands the browser to save, by name, with what each holds. */
function downloads(): { name: string; text: string }[] {
  const saved: { name: string; text: string }[] = []
  const files = new Map<string, Blob>()
  vi.spyOn(URL, 'createObjectURL').mockImplementation((file) => {
    const url = `blob:${files.size}`
    files.set(url, file as Blob)
    return url
  })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const file = files.get(this.href)
    const name = this.download
    void file?.text().then((text) => saved.push({ name, text }))
  })
  return saved
}

describe('what the panel opens with (stillstats#688)', () => {
  const defaults = ['Engaged views', 'Estimated revenue']
  test.for([
    { channel: 'with revenue', ticked: defaults, offered: 12 },
    {
      channel: 'with revenue unticked on the page',
      choice: ['engagedViews', 'likes'] as YearReportMetric[],
      ticked: ['Engaged views'],
      offered: 12,
    },
    {
      channel: 'with no revenue consent',
      more: { revenue: { refusal: 'consent_missing' as const } },
      ticked: ['Engaged views'],
      offered: 10,
    },
    {
      channel: 'outside the Partner Program',
      more: { revenue: { refusal: 'not_monetized' as const } },
      ticked: ['Engaged views'],
      offered: 10,
    },
  ])('a channel $channel', async ({ choice, more, ticked, offered }) => {
    const api = apiWithYears(more)
    if (choice) api.yearReportChoices = { [fakeChannel.id]: choice }
    await render()
    await open()
    // The checklist keeps the page's order, in which revenue is the first.
    expect(namesOf(boxes().filter(({ checked }) => checked))).toEqual([...ticked].reverse())
    expect(boxes()).toHaveLength(offered)
    expect(shown()).toBe(`chat 2026: ${ticked.join(', ')}`)
    expect(openPanel().querySelector('img')?.alt).toMatch(
      /^Nick Vogel, 2026 through .*28.*\. Engaged views 12,000\. Down 20\.0%, 3,000 fewer than 2025 through /,
    )
    expect(events()).toEqual([opened])
  })

  describe('RPM (stillstats#698)', () => {
    const revenue: YearRevenue = {
      currency: 'USD',
      estimatedRevenue: 60,
      estimatedAdRevenue: 30,
      estimatedRedPartnerRevenue: 6,
    }

    test.for([
      { switched: 'off', rpm: 'RPM $5.00.' },
      { switched: 'on', rpm: 'RPM $3.00.' },
    ])(
      "is drawn as the reader's RPM switch counts it, here $switched",
      async ({ switched, rpm }) => {
        const api = apiWithYears({ revenue })
        api.preferences = { rpmAdsAndPremiumOnly: switched === 'on' }
        await render()
        await open()
        await toggle('RPM')
        expect(shown()).toBe('chat 2026: Engaged views, Estimated revenue, RPM')
        expect(openPanel().querySelector('img')?.alt).toContain(rpm)
      },
    )

    test.for<{ name: string; year: Partial<YearTotals>; adsAndPremiumOnly: boolean }>([
      {
        name: 'a year with no engaged views',
        year: { engagedViews: 0, revenue },
        adsAndPremiumOnly: false,
      },
      {
        name: 'an answer that lacks the amounts the switch counts',
        year: { revenue: dollars(60) },
        adsAndPremiumOnly: true,
      },
    ])('is not offered for $name, where revenue still is', async ({ year, adsAndPremiumOnly }) => {
      const api = apiWithYears(year)
      api.preferences = { rpmAdsAndPremiumOnly: adsAndPremiumOnly }
      await render()
      await open()
      expect(namesOf(boxes()).slice(0, 4)).toEqual([
        'Estimated revenue',
        'Engaged views',
        'Watch hours',
        'Views',
      ])
    })
  })

  test('a pick here is the picture alone: the page keeps its metrics, and nothing is kept or read', async () => {
    const api = apiWithYears()
    const container = await render()
    const labels = () =>
      [...container.querySelectorAll('.year-cards dt')].map((dt) => dt.textContent)
    const before = { labels: labels(), requests: api.requests.length, stored: { ...localStorage } }
    await open()
    await toggle('Estimated revenue')
    await toggle('Shares')
    await chooseSize('Story')
    expect(shown()).toBe('story 2026: Engaged views, Shares')
    await press('Close share image')
    expect(panel()).toBeNull()
    expect({
      labels: labels(),
      requests: api.requests.length,
      stored: { ...localStorage },
    }).toEqual(before)
    await open()
    expect(shown()).toBe('chat 2026: Engaged views, Estimated revenue')
    expect(events()).toEqual([opened, opened])
  })

  test('three metrics are the most, and the last one stays ticked', async () => {
    apiWithYears()
    await render()
    await open()
    await toggle('Watch hours')
    expect(boxes().filter(({ disabled }) => !disabled)).toHaveLength(3)
    await toggle('Watch hours')
    expect(boxes().filter(({ disabled }) => !disabled)).toHaveLength(12)
    await toggle('Estimated revenue')
    expect(box('Engaged views').getAttribute('aria-disabled')).toBe('true')
    await toggle('Engaged views')
    expect(box('Engaged views').checked).toBe(true)
    expect(shown()).toBe('chat 2026: Engaged views')
  })
})

describe("the order of the picture's metrics (stillstats#695)", () => {
  test('a ticked metric takes the first free place, and those after one that leaves move up', async () => {
    const api = apiWithYears()
    await render()
    await open()
    const [checklist, requests] = [namesOf(boxes()), api.requests.length]
    expect(places()).toEqual(['1Engaged views', '2Estimated revenue', '3'])
    await toggle('Likes')
    expect(places()).toEqual(['1Engaged views', '2Estimated revenue', '3Likes'])
    expect(shown()).toBe('chat 2026: Engaged views, Estimated revenue, Likes')
    await toggle('Engaged views')
    expect(places()).toEqual(['1Estimated revenue', '2Likes', '3'])
    await toggle('Engaged views')
    expect(places()).toEqual(['1Estimated revenue', '2Likes', '3Engaged views'])
    expect(shown()).toBe('chat 2026: Estimated revenue, Likes, Engaged views')
    expect(namesOf(boxes())).toEqual(checklist)
    expect(api.requests).toHaveLength(requests)
    expect(events()).toEqual([opened])
  })

  test('a press moves its metric one place, in the list, the picture and its description', async () => {
    apiWithYears()
    await render()
    await open()
    await toggle('Watch hours')
    expect(movers()).toEqual([
      '(Move Engaged views up)',
      'Move Engaged views down',
      'Move Estimated revenue up',
      'Move Estimated revenue down',
      'Move Watch hours up',
      '(Move Watch hours down)',
    ])
    await move('Move Estimated revenue up')
    expect(places()).toEqual(['1Estimated revenue', '2Engaged views', '3Watch hours'])
    expect(shown()).toBe('chat 2026: Estimated revenue, Engaged views, Watch hours')
    expect(openPanel().querySelector('img')?.alt).toMatch(
      /28.*\. Estimated revenue \$1,080\.00\..* Engaged views 12,000\..* Watch hours /,
    )
    await chooseSize('Story')
    await move('Move Engaged views down')
    expect(shown()).toBe('story 2026: Estimated revenue, Watch hours, Engaged views')
    expect(movers()[0]).toBe('(Move Estimated revenue up)')
    expect(movers().at(-1)).toBe('(Move Engaged views down)')
    expect(events()).toEqual([opened])
  })

  test('one metric alone has its place and no button to move it', async () => {
    apiWithYears()
    await render()
    await open()
    await toggle('Estimated revenue')
    expect(places()).toEqual(['1Engaged views', '2', '3'])
    expect(movers()).toEqual([])
  })

  test('the pressed button keeps the focus and never leaves the page, at the ends of the list too', async () => {
    apiWithYears()
    await render()
    await open()
    await toggle('Likes')
    const list = openPanel().querySelector('.year-image-order ol') as HTMLElement
    const moves = ['Engaged views down', 'Engaged views down', 'Engaged views up', 'Likes up']
    for (const name of [...moves, 'Estimated revenue down', 'Estimated revenue up']) {
      const button = named<HTMLButtonElement>('button', `Move ${name}`, openPanel())
      const taken: Node[] = []
      const watch = new MutationObserver((records) => {
        for (const { removedNodes } of records) taken.push(...removedNodes)
      })
      watch.observe(list, { childList: true })
      const before = places()
      await move(`Move ${name}`)
      watch.disconnect()
      expect({ name, moved: places().join() !== before.join() }).toEqual({ name, moved: true })
      expect(taken.some((each) => each.contains(button))).toBe(false)
      expect(document.activeElement).toBe(button)
    }
  })

  test('a press on a faded button moves nothing, draws nothing, says nothing and keeps the focus', async () => {
    clipboard()
    apiWithYears()
    await render()
    await open()
    await press('Copy image')
    const [before, drawings, lines] = [
      places(),
      vi.mocked(drawYearImage).mock.calls.length,
      heard(),
    ]
    for (const name of ['Move Engaged views up', 'Move Estimated revenue down']) {
      const button = await move(name)
      expect(button.disabled).toBe(false)
      expect(document.activeElement).toBe(button)
    }
    expect(places()).toEqual(before)
    expect(vi.mocked(drawYearImage).mock.calls).toHaveLength(drawings)
    expect(lines).toEqual([])
    expect(message()).toBe('Image copied. Paste it into your chat.')
  })

  test('each move is heard once, with the new place, one back and forth and one after a tick too', async () => {
    apiWithYears()
    await render()
    await open()
    const lines = heard()
    const hears = async (name: string, line: string) => {
      await move(name)
      expect(lines.splice(0)).toEqual([line])
    }
    await hears('Move Estimated revenue up', 'Estimated revenue, 1 of 2')
    await hears('Move Estimated revenue down', 'Estimated revenue, 2 of 2')
    await toggle('Likes')
    await hears('Move Estimated revenue up', 'Estimated revenue, 1 of 3')
    await hears('Move Estimated revenue down', 'Estimated revenue, 2 of 3')
    await hears('Move Estimated revenue up', 'Estimated revenue, 1 of 3')
    await hears('Move Estimated revenue down', 'Estimated revenue, 2 of 3')
    // A tick is no move, so it is not heard, and the same place after it is news again.
    await toggle('Engaged views')
    await toggle('Engaged views')
    expect(places()).toEqual(['1Estimated revenue', '2Likes', '3Engaged views'])
    expect(lines).toEqual([])
    await hears('Move Estimated revenue down', 'Estimated revenue, 2 of 3')
  })
})

describe('the way out on a computer (stillstats#688)', () => {
  test('a copy says so until a metric, their order or the size changes', async () => {
    const copied = clipboard()
    apiWithYears()
    await render()
    await open()
    expect(buttons()).toEqual(['Save image', 'Copy image'])
    await press('Copy image')
    expect(message()).toBe('Image copied. Paste it into your chat.')
    await toggle('Likes')
    expect(message()).toBe('')
    await press('Copy image')
    expect(message()).toBe('Image copied. Paste it into your chat.')
    await chooseSize('Story')
    expect(message()).toBe('')
    await press('Copy image')
    expect(message()).toBe('Image copied. Paste it into your chat.')
    await move('Move Likes up')
    expect(message()).toBe('')
    await press('Copy image')
    expect(copied).toEqual([
      'chat 2026: Engaged views, Estimated revenue',
      'chat 2026: Engaged views, Estimated revenue, Likes',
      'story 2026: Engaged views, Estimated revenue, Likes',
      'story 2026: Engaged views, Likes, Estimated revenue',
    ])
    expect(events().slice(1)).toEqual([
      { name: 'year_report_image_copied', size: 'chat', metrics: 2 },
      { name: 'year_report_image_copied', size: 'chat', metrics: 3 },
      { name: 'year_report_image_copied', size: 'story', metrics: 3 },
      { name: 'year_report_image_copied', size: 'story', metrics: 3 },
    ])
  })

  test('a copy pressed before the new picture lands takes the new one, as the screen then shows', async () => {
    const copied = clipboard()
    apiWithYears()
    await render()
    await open()
    const drawings = holdDrawings()
    await toggle('Likes')
    expect(shown()).toBe('chat 2026: Engaged views, Estimated revenue')
    await press('Copy image')
    expect(copied).toEqual([])
    expect(message()).toBe('')
    await drawings[0]?.land()
    await settle()
    expect(copied).toEqual(['chat 2026: Engaged views, Estimated revenue, Likes'])
    expect(shown()).toBe(copied[0])
    expect(message()).toBe('Image copied. Paste it into your chat.')
  })

  test('a copy of a picture no longer on screen says nothing, and an older drawing never lands over a newer', async () => {
    clipboard()
    apiWithYears()
    await render()
    await open()
    const drawings = holdDrawings()
    await toggle('Likes')
    await press('Copy image')
    await chooseSize('Story')
    await drawings[1]?.land()
    await drawings[0]?.land()
    await settle()
    expect(shown()).toBe('story 2026: Engaged views, Estimated revenue, Likes')
    expect(message()).toBe('')
  })

  test.for([
    {
      name: 'a browser with no way to copy',
      setUp: () => setNavigator('clipboard', undefined),
      presses: [],
      says: 'This browser cannot copy an image. Save it, then add the file to your chat.',
      shows: ['Save image'],
    },
    {
      name: 'a browser that refuses the copy',
      setUp: () => setNavigator('clipboard', { write: refuse('NotAllowedError') }),
      presses: ['Copy image'],
      says: 'The image was not copied. Save it, then add the file to your chat.',
      shows: ['Save image', 'Copy image'],
    },
  ])('$name says so, and still saves', async ({ setUp, presses, says, shows }) => {
    setUp()
    const saved = downloads()
    apiWithYears()
    await render()
    await open()
    for (const name of presses) await press(name)
    expect(message()).toBe(says)
    expect(buttons()).toEqual(shows)
    await press('Save image')
    expect(saved).toEqual([
      { name: 'stillstats-2026.png', text: 'chat 2026: Engaged views, Estimated revenue' },
    ])
    expect(events()).toEqual([
      opened,
      { name: 'year_report_image_saved', size: 'chat', metrics: 2 },
    ])
  })

  test('an older copy that fails after a newer one is done says nothing over it', async () => {
    const copies: PromiseWithResolvers<void>[] = []
    setNavigator('clipboard', {
      write() {
        const copy = Promise.withResolvers<void>()
        copies.push(copy)
        return copy.promise
      },
    })
    apiWithYears()
    await render()
    await open()
    await press('Copy image')
    await press('Copy image')
    await act(async () => copies[1]?.resolve())
    expect(message()).toBe('Image copied. Paste it into your chat.')
    await act(async () => copies[0]?.reject(new DOMException('Refused', 'NotAllowedError')))
    expect(message()).toBe('Image copied. Paste it into your chat.')
  })

  test('a save pressed on a drawing that then fails saves no file and sends nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const saved = downloads()
    apiWithYears()
    await render()
    await open()
    const drawings = holdDrawings()
    await toggle('Likes')
    await press('Save image')
    await drawings[0]?.fail()
    await settle()
    expect(saved).toEqual([])
    expect(events()).toEqual([opened])
  })

  test('a saved story is named for its size, and is the picture on screen', async () => {
    clipboard()
    const saved = downloads()
    apiWithYears()
    await render('year-report?year=2025')
    await open()
    await chooseSize('Story')
    await press('Save image')
    expect(saved).toEqual([{ name: 'stillstats-2025-story.png', text: shown() }])
    expect(shown()).toBe('story 2025: Engaged views, Estimated revenue')
  })
})

describe('the way out on a phone (stillstats#688)', () => {
  beforeEach(() => setWindow({ width: 390, height: 844 }))

  /** A share sheet that takes files, and ends as `end` says. */
  function shareSheet(end: () => Promise<void>): { name: string; type: string; text: string }[] {
    const shared: { name: string; type: string; text: string }[] = []
    setNavigator('canShare', ({ files }: { files?: File[] }) => files?.[0]?.type === 'image/png')
    setNavigator('share', async (data: { files: File[] }) => {
      await end()
      const [file] = data.files
      // A picture and never a link: the sheet gets the file and nothing else.
      if (file && Object.keys(data).join() === 'files') {
        shared.push({ name: file.name, type: file.type, text: await file.text() })
      }
    })
    return shared
  }

  test('one button hands the picture to the share sheet, which needs no message', async () => {
    const shared = shareSheet(() => Promise.resolve())
    apiWithYears()
    await render()
    await open()
    expect(buttons()).toEqual(['Share'])
    await press('Share')
    expect(shared).toEqual([
      {
        name: 'stillstats-2026.png',
        type: 'image/png',
        text: 'chat 2026: Engaged views, Estimated revenue',
      },
    ])
    expect(message()).toBe('')
    expect(events()).toEqual([
      opened,
      { name: 'year_report_image_shared', size: 'chat', metrics: 2 },
    ])
  })

  test('a share the creator cancels says nothing and sends nothing', async () => {
    shareSheet(refuse('AbortError'))
    apiWithYears()
    await render()
    await open()
    await press('Share')
    expect(message()).toBe('')
    expect(buttons()).toEqual(['Share'])
    expect(events()).toEqual([opened])
  })

  test('a second press while the sheet is open leaves no message once that share is done', async () => {
    const first = Promise.withResolvers<void>()
    const ends = [() => first.promise, refuse('InvalidStateError')]
    shareSheet(() => ends.shift()?.() ?? Promise.resolve())
    apiWithYears()
    await render()
    await open()
    await press('Share')
    await press('Share')
    await act(async () => first.resolve())
    await settle()
    expect(message()).toBe('')
    expect(events()).toEqual([
      opened,
      { name: 'year_report_image_shared', size: 'chat', metrics: 2 },
    ])
  })

  test('a share that fails says so and offers the file, which stays through a pick', async () => {
    shareSheet(refuse('NotAllowedError'))
    const saved = downloads()
    apiWithYears()
    await render()
    await open()
    await press('Share')
    expect(message()).toBe(
      'The image was not shared. Save it, then add the file to your chat or story.',
    )
    await chooseSize('Story')
    expect(message()).toBe('')
    expect(buttons()).toEqual(['Save image', 'Share'])
    await press('Save image')
    expect(saved.map(({ name }) => name)).toEqual(['stillstats-2026-story.png'])
  })

  test('a browser that cannot share a file says so and offers it', async () => {
    const saved = downloads()
    apiWithYears()
    await render()
    await open()
    expect(message()).toBe(
      'This browser cannot share an image. Save it, then add the file to your chat or story.',
    )
    expect(buttons()).toEqual(['Save image'])
    await press('Save image')
    expect(saved).toHaveLength(1)
  })
})

describe('the panel as a dialog (stillstats#688)', () => {
  test('is modal and named, starts on the size, and Escape gives the focus back to the button', async () => {
    apiWithYears()
    await render()
    await open()
    const dialog = openPanel()
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')
    expect(title?.textContent).toBe('Share image')
    expect(document.activeElement?.textContent).toBe('Chat')
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      )
    })
    await settle()
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(shareButton())
  })

  test.for([
    { name: 'another year', address: '/year-report?year=2024', shows: 'chat 2024: ' },
    { name: 'another channel', address: '/year-report?channel=c-2', shows: 'chat 2026: ' },
  ])('$name closes it, and the next opening shows that one', async ({ address, shows }) => {
    const api = apiWithYears()
    api.channels = [fakeChannel, otherChannel]
    await render()
    const drawings = holdDrawings()
    await open()
    await act(async () => {
      window.history.pushState(null, '', address)
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
    expect(panel()).toBeNull()
    await drawings.at(-1)?.land()
    await settle()
    expect(panel()).toBeNull()
    held = null
    await open()
    expect(shown()).toBe(`${shows}Engaged views, Estimated revenue`)
    expect(openPanel().querySelector('img')?.alt).toContain(
      address.includes('c-2') ? 'Second channel, 2026' : 'Nick Vogel, 2024',
    )
  })

  test('the button waits for the report, and keeps the focus while it does', async () => {
    const api = apiWithYears()
    api.channels = [fakeChannel]
    await render()
    shareButton().focus()
    const { release } = api.hold(`GET /api/channels/${fakeChannel.id}/year-report`)
    await act(async () => {
      window.history.pushState(null, '', '/year-report?year=2024')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
    expect(shareButton().getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(shareButton())
    await click(shareButton())
    await settle()
    expect(panel()).toBeNull()
    expect(events()).toEqual([])
    release()
    await settle()
    await open()
    expect(shown()).toBe('chat 2024: Engaged views, Estimated revenue')
  })

  test('a picture the browser cannot make leaves the page standing, with the way to try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    apiWithYears({ revenue: dollars(90) })
    const container = await render()
    const drawings = holdDrawings()
    await open()
    // StrictMode draws the first picture twice and keeps the second.
    await drawings.at(-1)?.fail()
    await settle()
    expect(panel()).toBeNull()
    expect(container.querySelector('.year-actions [role="alert"] button')?.textContent).toBe(
      'Reload',
    )
    expect(container.querySelectorAll('.year-cards > .card')).toHaveLength(3)
  })
})
