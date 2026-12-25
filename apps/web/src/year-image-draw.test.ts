// @vitest-environment happy-dom
// Limits: happy-dom has no canvas and loads no fonts, so a stand-in takes the marks and measures
// each letter alike. It keeps the color and the place of each shape, but how a picture looks, in
// which fonts, only the browser walk shows (`pnpm test:browser`), and it draws no circle or number
// line.

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { type YearImage, yearImageOf } from './year-image.ts'
import { drawYearImage } from './year-image-draw.ts'
import { answer, running, totals } from './year-image-fixture.ts'
import { yearImageLayoutOf } from './year-image-layout.ts'
import { type Box, type BoxMark, bodyStyle, type Ruler } from './year-image-text.ts'

const png = `data:image/png;base64,${btoa('picture')}`
const nothing = () => {}

const ruler: Ruler = { widthOf: (text) => text.length * 8, riseOf: () => 10 }

interface Look {
  color: string
  /** Whether it is drawn see-through. */
  faint: boolean
}

/** A round shape from its middle, and how much of a full turn it makes from where, both in turns. */
interface Arc {
  x: number
  y: number
  /** Out to the edge of its line, where it has one. */
  radius: number
  from: number
  turn: number
}

/** What a drawing put on the stand-in canvas, each list in its order. */
let boxes: (Look & Box)[]
let fills: (Look & Arc)[]
let strokes: (Look & Arc)[]

function standIn(): CanvasRenderingContext2D {
  const plain = { fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1 }
  const saved: (typeof plain)[] = []
  let arc: Arc = { x: 0, y: 0, radius: 0, from: 0, turn: 0 }
  const lookOf = (color: string): Look => ({ color, faint: context.globalAlpha < 1 })
  const context = {
    ...plain,
    measureText: (text: string) => ({
      width: ruler.widthOf(text, bodyStyle(1)),
      actualBoundingBoxAscent: ruler.riseOf(bodyStyle(1)),
    }),
    createRadialGradient: () => ({ addColorStop: nothing }),
    ...Object.fromEntries(
      ['scale', 'strokeRect', 'beginPath', 'rect', 'clip', 'fillText'].map((name) => [
        name,
        nothing,
      ]),
    ),
    save: () => {
      const { fillStyle, strokeStyle, globalAlpha, lineWidth } = context
      saved.push({ fillStyle, strokeStyle, globalAlpha, lineWidth })
    },
    restore: () => Object.assign(context, saved.pop()),
    fillRect: (x: number, y: number, width: number, height: number) => {
      boxes.push({ ...lookOf(context.fillStyle), x, y, width, height })
    },
    arc: (x: number, y: number, radius: number, from: number, to: number) => {
      const turnOf = (angle: number) => angle / (Math.PI * 2)
      arc = { x, y, radius, from: turnOf(from), turn: turnOf(to - from) }
    },
    fill: () => fills.push({ ...lookOf(context.fillStyle), ...arc }),
    stroke: () => {
      const radius = arc.radius + context.lineWidth / 2
      strokes.push({ ...lookOf(context.strokeStyle), ...arc, radius })
    },
  }
  return context as unknown as CanvasRenderingContext2D
}

let image: YearImage

function setFonts(load: () => Promise<unknown>): void {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
}

/** Draws net subscribers over three years, one below zero, and gives its marks as they were placed. */
async function drawnNumberLine() {
  const net = { subscribersGained: 0, subscribersLost: 30 }
  const report = answer(running, 2026, [totals(12, net), totals(15), totals(6)])
  const image = yearImageOf(report, 'Sample channel', ['netSubscribers'], 'en-US')
  await drawYearImage(image, 'chat')
  const { marks } = yearImageLayoutOf(image, 'chat', ruler)
  return {
    dots: marks.filter((mark) => mark.kind === 'dot'),
    parts: marks.filter((mark): mark is BoxMark => ['axis', 'zero', 'stem'].includes(mark.kind)),
  }
}

beforeEach(() => {
  ;[boxes, fills, strokes] = [[], [], []]
  // Each token's color is its own name.
  for (const name of ['line', 'accent', 'bg', 'ink-soft']) {
    document.documentElement.style.setProperty(`--${name}`, name)
  }
  const context = standIn()
  const report = answer(running, 2026, [totals(12), totals(15)])
  image = yearImageOf(report, 'Sample channel', ['engagedViews'], 'en-US')
  setFonts(() => Promise.resolve([]))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(png)
})

afterEach(() => {
  Reflect.deleteProperty(document, 'fonts')
  document.documentElement.removeAttribute('style')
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
  const { dots } = await drawnNumberLine()
  expect(dots).toHaveLength(3)
  const [selected, ...earlier] = dots.map(({ x, y, radius }) => {
    return { x, y, radius: expect.closeTo(radius), turn: 1, faint: false }
  })
  expect(fills).toMatchObject([
    { ...selected, color: 'accent' },
    // The ground inside an open dot, which its edge then goes round.
    ...earlier.map((dot) => ({ ...dot, color: 'bg', radius: expect.any(Number) })),
  ])
  expect(strokes).toMatchObject(earlier.map((dot) => ({ ...dot, color: 'accent' })))
})

test('a number line, its mark at zero and the way to its dot are drawn where they belong', async () => {
  const { parts } = await drawnNumberLine()
  expect(parts).toHaveLength(9)
  // The ground and its glow come first.
  expect(boxes.slice(2)).toEqual(
    parts.map(({ kind, ...place }) => {
      return { ...place, color: kind === 'stem' ? 'accent' : 'ink-soft', faint: kind === 'axis' }
    }),
  )
})

test('a circle goes all the way round, then its share over that clockwise from the top', async () => {
  const report = answer(running, 2026, [
    totals(12, { averageViewPercentage: 134.2 }),
    totals(15, { averageViewPercentage: 25 }),
    totals(6, { averageViewPercentage: 0 }),
    totals(3, { averageViewPercentage: 50 }),
  ])
  const image = yearImageOf(report, 'Sample channel', ['averageViewPercentage'], 'en-US')
  await drawYearImage(image, 'chat')
  const circles = yearImageLayoutOf(image, 'chat', ruler).marks.filter(
    (mark) => mark.kind === 'circle',
  )
  // A year over 100% goes round once, and one at zero has no share to draw.
  const shares = [1, 0.25, 0, 0.5]
  expect(circles).toHaveLength(shares.length)
  expect(strokes).toEqual(
    circles.flatMap(({ x, y, radius }, index) => {
      const share = shares[index] ?? 0
      const place = { x, y, radius: expect.closeTo(radius), from: -0.25 }
      const whole = { ...place, turn: 1, color: 'line', faint: false }
      const part = { ...place, turn: expect.closeTo(share), color: 'accent', faint: index > 0 }
      return share > 0 ? [whole, part] : [whole]
    }),
  )
})
