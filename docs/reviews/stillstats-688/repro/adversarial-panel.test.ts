// @vitest-environment happy-dom
import type { YearTotals } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { track } from '../../../../apps/web/src/analytics.ts'
import {
  click,
  type FakeApi,
  installFakeApi,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import type { YearImage, YearImageSize } from '../../../../apps/web/src/year-image.ts'
import { drawYearImage, type YearPicture } from '../../../../apps/web/src/year-image-draw.ts'
import { totals } from '../../../../apps/web/src/year-image-fixture.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))
vi.mock('../../../../apps/web/src/year-image-draw.ts', () => ({ drawYearImage: vi.fn() }))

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

function message(): string | null | undefined {
  return openPanel().querySelector('[role="status"]')?.textContent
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

const alerts = () => document.querySelectorAll('.year-actions [role="alert"]').length

async function goTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', address)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

test('after a drawing fails, another year still opens the panel', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  clipboard()
  apiWithYears()
  await render()
  const drawings = holdDrawings()
  await open()
  await drawings.at(-1)?.fail()
  await settle()
  held = null
  await goTo('/year-report?year=2024')
  await click(shareButton())
  await settle()
  expect({ open: panel() !== null, alerts: alerts(), events: events() }).toEqual({
    open: true,
    alerts: 0,
    events: [opened, opened],
  })
})

test('a phone on its side that can share a file has Share', async () => {
  setWindow({ width: 844, height: 390 })
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    matchMedia(query === '(pointer: coarse)' ? 'all' : query),
  )
  clipboard()
  setNavigator('canShare', () => true)
  setNavigator('share', () => Promise.resolve())
  apiWithYears()
  await render()
  await open()
  expect(buttons()).toContain('Share')
})

test('a second tap on Share while the sheet is opening does not swallow the first one failing', async () => {
  setWindow({ width: 390, height: 844 })
  const first = Promise.withResolvers<void>()
  let calls = 0
  setNavigator('canShare', () => true)
  setNavigator('share', () => {
    calls += 1
    return calls === 1
      ? first.promise
      : Promise.reject(new DOMException('Already sharing', 'InvalidStateError'))
  })
  apiWithYears()
  await render()
  await open()
  await press('Share')
  await press('Share')
  await act(async () => first.reject(new DOMException('Failed', 'DataError')))
  await settle()
  expect(message()).toBe(
    'The image was not shared. Save it, then add the file to your chat or story.',
  )
})
