// @vitest-environment happy-dom
// Limits: the fake controls response order and subscriber totals. Only a live channel can
// show how often two reads differ. Check the summary while switching ranges on a slow connection.

import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { fakeChannel, installFakeApi, type RenderedApp, renderApp, settle } from '@/fake-api.ts'

vi.mock('@/analytics.ts', () => ({ track: vi.fn() }))

let api: ReturnType<typeof installFakeApi>
let rendered: RenderedApp | null = null

beforeEach(() => {
  api = installFakeApi()
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** Follows the browser's Back or Forward to `address`. */
async function goTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', `/${address}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

const summary = `GET /api/channels/${fakeChannel.id}/summary`

test.each(['pending', 'answered'] as const)(
  'an old comparison refresh cannot replace the %s read on return',
  async (state) => {
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    api.summarySubscriberTotal = 456
    rendered = await renderApp('?window=last28')
    const { container } = rendered
    expect(container.textContent).toContain('Subscribers456')
    const compare = [...container.querySelectorAll('label')]
      .find(({ textContent }) => textContent?.startsWith('Compare to the previous'))
      ?.querySelector('input')
    if (!compare) throw new Error('No change switch')
    const refresh = api.hold(summary, { answerAt: 'request' })
    await act(async () => compare.click())
    await settle()
    api.summarySubscriberTotal = 457
    await goTo('?window=last7')
    const returning = state === 'pending' ? api.hold(summary) : null
    await goTo('?window=last28')
    if (returning) expect(container.textContent).not.toMatch(/Subscribers45[67]/)
    else expect(container.textContent).toContain('Subscribers457')
    await act(async () => refresh.release())
    await settle()
    const seen = container.textContent?.match(/Subscribers45[67]/g) ?? []
    if (returning) {
      await act(async () => returning.release())
      await settle()
      expect(container.textContent).toContain('Subscribers457')
    }
    expect(seen).toEqual(returning ? [] : ['Subscribers457'])
  },
)
