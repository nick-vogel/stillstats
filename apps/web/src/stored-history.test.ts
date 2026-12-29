import type { RangeBounds, WindowChoice } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { historyExpectedIn, rememberHistoryOf } from './stored-history.ts'

const bounds: RangeBounds = { creationDay: '2019-03-12', lastProcessedDay: '2026-10-08' }
const customRange = (from: string, to: string): WindowChoice => ({
  window: 'custom',
  range: { from, to },
})
const last7: WindowChoice = { window: 'last7' }

describe('whether the summary is expected to carry the stored history (stillstats#623)', () => {
  test('before an answer, as the entitlements say, and expected while they are not in', () => {
    const expectedWhen = (readable: boolean | null) =>
      historyExpectedIn(last7, 'c-unanswered', readable, bounds)

    expect([expectedWhen(true), expectedWhen(false), expectedWhen(null)]).toEqual([
      true,
      false,
      true,
    ])
  })

  test('after an answer with a history, only in a window that holds one of its days', () => {
    rememberHistoryOf('c-held', { firstDay: '2026-08-10', newestDay: '2026-10-05' })
    const expectedIn = (choice: WindowChoice, known: RangeBounds | null = bounds) =>
      historyExpectedIn(choice, 'c-held', true, known)

    expect(expectedIn(customRange('2025-01-01', '2025-12-31'))).toBe(false)
    expect(expectedIn(customRange('2026-08-01', '2026-08-09'))).toBe(false)
    expect(expectedIn(customRange('2026-08-01', '2026-08-10'))).toBe(true)
    expect(expectedIn(customRange('2026-10-05', '2026-10-08'))).toBe(true)
    expect(expectedIn(customRange('2026-10-06', '2026-10-08'))).toBe(false)
    expect(expectedIn(last7)).toBe(true)
    // With no bounds yet, the page cannot place the window's days.
    expect(expectedIn(last7, null)).toBe(true)
  })

  test('after an answer with none, in no window, though the channel is paid', () => {
    rememberHistoryOf('c-empty', undefined)

    expect(historyExpectedIn(last7, 'c-empty', true, bounds)).toBe(false)
  })
})
