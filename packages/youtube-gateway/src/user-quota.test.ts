import { describe, expect, test } from 'vitest'
import { createUserQuota } from './user-quota.ts'

const user = '5d1f5c1e-6c0b-4b8e-9051-0f6a1a1d3c01'
const otherUser = '7a2e6d2f-7d1c-4c9f-8162-1a7b2b2e4d02'

describe("a user's daily share of the quota", () => {
  test('a user refused at the limit is granted again on the next quota day', () => {
    const quota = createUserQuota({ analytics: 10 })

    const today = [8, 3].map((want) => quota.reserve(user, 'analytics', '2026-10-07', want, false))
    const tomorrow = quota.reserve(user, 'analytics', '2026-10-08', 3, false)

    expect(today).toEqual([8, 0])
    expect(tomorrow).toBe(3)
  })

  test("a wave gets what is left, a refund gives units back, and one user's spend leaves another's", () => {
    const quota = createUserQuota({ analytics: 10 })

    const wave = quota.reserve(user, 'analytics', '2026-10-07', 25, true)
    quota.refund(user, 'analytics', '2026-10-07', 4)
    const afterRefund = quota.reserve(user, 'analytics', '2026-10-07', 25, true)
    const other = quota.reserve(otherUser, 'analytics', '2026-10-07', 10, false)

    expect([wave, afterRefund, other]).toEqual([10, 4, 10])
  })

  test("a reservation still on the day before, after the next day began, leaves the new day's counts", () => {
    const quota = createUserQuota({ analytics: 10 })

    const spentToday = quota.reserve(user, 'analytics', '2026-10-08', 10, false)
    const late = quota.reserve(otherUser, 'analytics', '2026-10-07', 1, false)
    const again = quota.reserve(user, 'analytics', '2026-10-08', 10, false)

    expect([spentToday, late, again]).toEqual([10, 0, 0])
  })
})
