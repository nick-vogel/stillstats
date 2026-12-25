// @vitest-environment happy-dom
// Limits: happy-dom has no canvas and loads no fonts, so a stand-in takes the marks and measures
// each letter alike. What is drawn, in which fonts and at which size only the browser walk shows
// (`pnpm test:browser`).

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { type YearImage, yearImageOf } from './year-image.ts'
import { drawYearImage } from './year-image-draw.ts'
import { answer, running, totals } from './year-image-fixture.ts'

const png = `data:image/png;base64,${btoa('picture')}`
const nothing = () => {}

const context = {
  measureText: (text: string) => ({ width: text.length * 8, actualBoundingBoxAscent: 10 }),
  createRadialGradient: () => ({ addColorStop: nothing }),
  ...Object.fromEntries(
    ['save', 'restore', 'scale', 'fillRect', 'strokeRect', 'beginPath', 'rect', 'clip']
      .concat('fillText', 'arc', 'fill', 'stroke')
      .map((name) => [name, nothing]),
  ),
} as unknown as CanvasRenderingContext2D

let image: YearImage

function setFonts(load: () => Promise<unknown>): void {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
}

beforeEach(() => {
  const report = answer(running, 2026, [totals(12), totals(15)])
  image = yearImageOf(report, 'Sample channel', ['engagedViews'], 'en-US')
  setFonts(() => Promise.resolve([]))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(png)
})

afterEach(() => {
  Reflect.deleteProperty(document, 'fonts')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('fonts that never come hold the picture for five seconds and no longer', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  setFonts(() => new Promise(nothing))
  const drawn = vi.fn()
  const drawing = drawYearImage(image, 'chat').then(drawn)
  await vi.advanceTimersByTimeAsync(4999)
  expect(drawn).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await drawing
  expect(drawn.mock.calls[0]?.[0]).toMatchObject({ url: png, width: 1650, height: 1050 })
})

test('a browser that gives no canvas makes the drawing fail', async () => {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
  await expect(drawYearImage(image, 'chat')).rejects.toThrow('no canvas')
})

test('a browser that makes no PNG makes the drawing fail, and hands on no empty file', async () => {
  vi.mocked(HTMLCanvasElement.prototype.toDataURL).mockReturnValue('data:,')
  await expect(drawYearImage(image, 'chat')).rejects.toThrow('no file')
})

test("a number line's dot is filled for the selected year and open for an earlier one", async () => {
  const net = { subscribersGained: 0, subscribersLost: 30 }
  const report = answer(running, 2026, [totals(12, net), totals(15)])
  const filled = vi.spyOn(context, 'fill')
  const edged = vi.spyOn(context, 'stroke')
  await drawYearImage(yearImageOf(report, 'Sample channel', ['netSubscribers'], 'en-US'), 'chat')
  expect([filled.mock.calls.length, edged.mock.calls.length]).toEqual([2, 1])
})

test('a circle at zero draws its full circle alone, and any other its share over that', async () => {
  const report = answer(running, 2026, [
    totals(12, { averageViewPercentage: 134.2 }),
    totals(15, { averageViewPercentage: 25 }),
    totals(6, { averageViewPercentage: 0 }),
  ])
  const arcs = vi.spyOn(context, 'arc')
  const image = yearImageOf(report, 'Sample channel', ['averageViewPercentage'], 'en-US')
  await drawYearImage(image, 'chat')
  // How far each goes round from the top.
  const turns = arcs.mock.calls.map(([, , , from, to]) => (to - from) / (Math.PI * 2))
  expect(turns).toEqual([1, 1, 1, 0.25, 1].map((turn) => expect.closeTo(turn)))
})
