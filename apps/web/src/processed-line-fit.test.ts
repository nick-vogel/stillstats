// Limits: these tests run the fit against fakes of the widths and of ResizeObserver, with no
// layout. They show which widths keep the text and what the hold writes as they change, not the
// widths Chrome gives the bar; the browser walk's stillstats#385 step reads those at 1440px, 1280px,
// 768px and 375px.
import { describe, expect, test } from 'vitest'
import {
  holdProcessedTextFitOn,
  type ProcessedLineWidths,
  processedTextFitsIn,
} from './processed-line-fit.ts'

/** A date range at its 12rem basis, then the line: a 180px text and the 24px button. */
const widths: ProcessedLineWidths = {
  item: 0,
  basis: 192,
  itemGap: 8,
  text: 180,
  lineGap: 8,
  button: 24,
}
const needed = 192 + 8 + 180 + 8 + 24

describe('whether the processed line has room for its text', () => {
  test('it has, where its item holds the date range at its basis beside the text and the button', () => {
    expect(processedTextFitsIn({ ...widths, item: needed })).toBe(true)
    expect(processedTextFitsIn({ ...widths, item: needed + 300 })).toBe(true)
  })

  test('it has not, a pixel short of that', () => {
    expect(processedTextFitsIn({ ...widths, item: needed - 1 })).toBe(false)
    expect(processedTextFitsIn({ ...widths, item: 192 })).toBe(false)
  })

  test('an item nothing has laid out, as in a test renderer, keeps the text', () => {
    expect(processedTextFitsIn({ ...widths, item: 0 })).toBe(true)
  })
})

/** A hold over widths the test sets, recording what it writes and the observers it makes. */
function held(item: number) {
  const now = { ...widths, item }
  const writes: boolean[] = []
  const observers: { onResize: () => void; targets: unknown[]; connected: boolean }[] = []
  const release = holdProcessedTextFitOn(
    ['item', 'text'],
    () => now,
    class {
      private readonly observer: (typeof observers)[number]
      constructor(onResize: () => void) {
        this.observer = { onResize, targets: [], connected: true }
        observers.push(this.observer)
      }
      observe(target: unknown) {
        this.observer.targets.push(target)
      }
      disconnect() {
        this.observer.connected = false
      }
    },
    (fits) => writes.push(fits),
  )
  const resize = () => {
    for (const observer of observers.filter(({ connected }) => connected)) observer.onResize()
  }
  return { now, writes, observers, release, resize }
}

describe('holding the fit of the processed line', () => {
  test('writes at once whether the text fits, and watches the item and the text', () => {
    const { writes, observers } = held(needed - 1)
    expect(writes).toEqual([false])
    expect(observers.flatMap(({ targets }) => targets)).toEqual(['item', 'text'])
  })

  test('writes again when a resize changes the fit, as a wider window gives the text room', () => {
    const { now, writes, resize } = held(needed - 1)
    now.item = needed
    resize()
    now.item = 300
    resize()
    expect(writes).toEqual([false, true, false])
  })

  test('writes nothing when a resize leaves the fit as it was', () => {
    const { now, writes, resize } = held(needed)
    now.item = needed + 40
    resize()
    expect(writes).toEqual([true])
  })

  test('stops on cleanup: no observer left to write', () => {
    const { now, writes, observers, release, resize } = held(needed)
    release()
    now.item = 200
    resize()
    expect(observers.every(({ connected }) => !connected)).toBe(true)
    expect(writes).toEqual([true])
  })
})
