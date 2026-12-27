import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import { morePagePills } from '../../../../apps/extension/src/surfaces/more-page-pills.ts'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-26T12:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

test('morePagePills re-asks the background after the system clock steps backward', async () => {
  let flagValue = true
  let asks = 0
  const ask = (async (request: BackgroundRequest) => {
    if (request.type === 'more-page-pills') {
      asks += 1
      return flagValue
    }
    return false
  }) as AskBackground

  const released = morePagePills({ ask })

  expect(released(() => {})).toBe('off')
  await vi.advanceTimersByTimeAsync(0)
  expect(asks).toBe(1)
  expect(released(() => {})).toBe('on')

  // System clock steps back 10 minutes while the flag turns off in the background.
  flagValue = false
  vi.setSystemTime(new Date('2026-12-26T11:50:00Z'))
  // 2 minutes later (well past 30 s), the tab must re-ask rather than serving the future-dated answer.
  vi.setSystemTime(new Date('2026-12-26T11:52:00Z'))

  const release = released(() => {})
  await vi.advanceTimersByTimeAsync(0)

  expect(asks).toBe(2)
  expect(release).toBe('refreshing')
})
