import { afterEach, describe, expect, test, vi } from 'vitest'
import { readerLocale } from './fake-api.ts'
import { longDateOf, longRangeOf } from './processing.ts'
import { axisLabelOf } from './views-chart.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the date formats the screens keep', () => {
  test('one format serves every range of a list', () => {
    const built = vi.spyOn(Intl, 'DateTimeFormat')
    const ranges = ['01', '02', '03'].map((month) =>
      longRangeOf({ from: `2026-${month}-05`, to: `2026-${month}-09` }, 'en-GB'),
    )
    expect(ranges).toEqual(['5 to 9 January 2026', '5 to 9 February 2026', '5 to 9 March 2026'])
    expect(built).toHaveBeenCalledTimes(1)
  })

  test("a date follows the reader's language, not the one an earlier date was written in", () => {
    readerLocale('en-GB')
    expect(longDateOf('2026-03-12')).toBe('12 March 2026')
    vi.restoreAllMocks()
    readerLocale('de-DE')
    expect(longDateOf('2026-03-12')).toBe('12. März 2026')
  })

  test('two formats of one language stay apart', () => {
    const day = { day: '2026-03-12', views: 0, engagedViews: 0 } as Parameters<
      typeof axisLabelOf
    >[0]
    expect(longDateOf('2026-03-12', 'en-GB')).toBe('12 March 2026')
    expect(axisLabelOf(day, 'en-GB')).toBe('12 Mar 2026')
  })

  test('a day that is no date reads as one, and throws nothing', () => {
    expect(longDateOf('', 'en-GB')).toBe('Invalid Date')
  })
})
