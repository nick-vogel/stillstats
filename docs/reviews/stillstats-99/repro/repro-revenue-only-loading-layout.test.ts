// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API (`fake-api.ts`), which lays nothing out, so
// it shows which placeholders and nav items are in the page while a read is held, not how far the
// page moves when the read lands. Pre-PR review 1 of stillstats#99, findings 1 and 2. Copy it into
// apps/web/src/ to run it.
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { fakeChannel, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
})

const navTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('nav a')].map((link) => link.textContent?.trim())

describe('finding 1: Revenue only while the preferences read is held', () => {
  test('the nav leaves out Audience and Retention, and the summary holds one card place', async () => {
    const api = installFakeApi({ view: 'revenue' })
    const read = api.hold('GET /api/me/preferences')
    rendered = await renderApp()
    const { container } = rendered

    const heldNav = navTexts(container)
    const heldCards = container.querySelectorAll('.placeholder-card').length
    await act(async () => read.release())
    await settle()

    expect({ heldNav, heldCards }).toEqual({
      heldNav: expect.not.arrayContaining(['Audience', 'Retention']),
      heldCards: 1,
    })
  })
})

describe('finding 2: Revenue only on a channel without revenue consent while the summary read is held', () => {
  test('the placeholder holds no chart place, as the landed summary draws no chart', async () => {
    const api = installFakeApi({ view: 'revenue' })
    expect(fakeChannel.revenueConsentedAt).toBeNull()
    const read = api.hold(`GET /api/channels/${fakeChannel.id}/summary`)
    rendered = await renderApp()
    const { container } = rendered

    const heldCharts = container.querySelectorAll('.metric-charts').length
    await act(async () => read.release())
    await settle()
    const landedCharts = container.querySelectorAll('.metric-charts').length

    expect({ heldCharts, landedCharts }).toEqual({ heldCharts: 0, landedCharts: 0 })
  })
})
