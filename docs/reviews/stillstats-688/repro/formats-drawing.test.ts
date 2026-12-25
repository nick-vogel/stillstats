// @vitest-environment happy-dom
// Limits: happy-dom has no canvas, so a stand-in records the arcs and their colors. Only a picture
// from a browser shows how they look.

import { afterEach, expect, test, vi } from 'vitest'
import { yearImageOf } from '../../../../apps/web/src/year-image.ts'
import { drawYearImage } from '../../../../apps/web/src/year-image-draw.ts'
import { answer, running, totals } from '../../../../apps/web/src/year-image-fixture.ts'

const nothing = () => {}

afterEach(() => {
  Reflect.deleteProperty(document, 'fonts')
  document.documentElement.removeAttribute('style')
  vi.restoreAllMocks()
})

test("each circle draws its empty part in the line's color, then its share in the accent", async () => {
  for (const name of ['line', 'accent', 'bg']) {
    document.documentElement.style.setProperty(`--${name}`, name)
  }
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: () => Promise.resolve([]) },
  })
  const drawn: { color: string; alpha: number; from: number; turns: number }[] = []
  const state = { strokeStyle: '', globalAlpha: 1 }
  let arc = { from: 0, turns: 0 }
  const context = {
    ...state,
    measureText: (text: string) => ({ width: text.length * 8, actualBoundingBoxAscent: 10 }),
    createRadialGradient: () => ({ addColorStop: nothing }),
    ...Object.fromEntries(
      ['scale', 'fillRect', 'strokeRect', 'beginPath', 'rect', 'clip', 'fillText', 'fill'].map(
        (name) => [name, nothing],
      ),
    ),
    save: () => Object.assign(context, state),
    restore: () => Object.assign(context, state),
    arc: (_x: number, _y: number, _radius: number, from: number, to: number) => {
      arc = { from: from / Math.PI, turns: (to - from) / (Math.PI * 2) }
    },
    stroke: () => {
      drawn.push({ color: context.strokeStyle, alpha: context.globalAlpha, ...arc })
    },
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
    `data:image/png;base64,${btoa('picture')}`,
  )
  const report = answer(running, 2026, [
    totals(12, { averageViewPercentage: 50 }),
    totals(15, { averageViewPercentage: 25 }),
  ])
  await drawYearImage(
    yearImageOf(report, 'Sample channel', ['averageViewPercentage'], 'en-US'),
    'chat',
  )
  expect(drawn).toMatchObject([
    { color: 'line', from: -0.5, turns: 1 },
    { color: 'accent', from: -0.5, turns: 0.5, alpha: 1 },
    { color: 'line', from: -0.5, turns: 1 },
    { color: 'accent', from: -0.5, turns: 0.25 },
  ])
  expect(drawn[3]?.alpha).toBeLessThan(1)
})
