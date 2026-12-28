// Limits: these tests cover the admin screen's strings, addresses and reads as values, the reads over
// a stubbed `fetch`. app-*.test.ts renders the screen over the fake API, and the browser walk opens it
// in Chrome. Every expected text is written out here, never taken from the module.
import { feedbackScreens } from '@creator-analytics/api-types'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { readAdminFeedback, screenTextOf, sentTextOf, typeTextOf } from './admin-feedback.ts'

function answering(status: number, body: unknown) {
  const fetch = vi.fn(async () => ({ ok: status < 400, status, json: async () => body }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("the admin screen's words for a message", () => {
  test.each([
    ['something_wrong', 'Something is wrong'],
    ['idea', 'An idea'],
    ['other', 'Other'],
  ] as const)('the type %s reads as the form names it, %o', (type, text) => {
    expect(typeTextOf(type)).toBe(text)
  })

  test('every screen a message can come from reads as a name of its own', () => {
    const names = feedbackScreens.map(screenTextOf)

    for (const name of names) expect(name).toMatch(/\S/)
    expect(new Set(names).size).toBe(feedbackScreens.length)
  })

  test('the time sent reads as a medium date and a short time in the locale', () => {
    expect(sentTextOf('2026-11-15T12:05:00.000Z', 'en-GB', 'UTC')).toBe('15 Nov 2026, 12:05')
    expect(sentTextOf('2026-11-15T12:05:00.000Z', 'en-US', 'America/Los_Angeles')).toBe(
      'Nov 15, 2026, 4:05 AM',
    )
  })
})

describe("the admin screen's reads", () => {
  test('a refusal alerts that the messages did not load', async () => {
    answering(500, { error: 'internal' })

    expect(await readAdminFeedback(1, false)).toEqual({
      kind: 'failed',
      alert: 'The messages did not load. Try again.',
    })
  })

  test('a dropped connection alerts that the messages did not load', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })

    expect(await readAdminFeedback(1, false)).toEqual({
      kind: 'failed',
      alert: 'The messages did not load. Try again.',
    })
  })
})
