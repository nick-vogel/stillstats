// @vitest-environment happy-dom
// Limits: App in happy-dom against the fake API; nothing here observes the real API.

import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import {
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

const choicePath = `/api/channels/${fakeChannel.id}/year-report-metrics`
let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

function apiWithReport() {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_year_report: true },
  }
  api.creationDay = '2023-05-12'
  api.lastProcessedDay = '2026-12-28'
  return api
}

async function goTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', address)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

const alerts = () =>
  [...document.querySelectorAll('[role="alert"]')].map(({ textContent }) => textContent)
const cards = () =>
  [...document.querySelectorAll('.year-cards > .card dt')].map(({ textContent }) => textContent)

test('a save that fails after the creator left the page says so when they come back', async () => {
  const api = apiWithReport()
  rendered = await renderApp('year-report')
  await act(async () =>
    document.querySelector<HTMLButtonElement>('button[aria-label^="Metrics,"]')?.click(),
  )
  await settle()
  const save = api.hold(`PUT ${choicePath}`)
  await act(async () =>
    [...document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')]
      .find(({ labels }) => labels?.[0]?.textContent === 'Views')
      ?.click(),
  )
  await settle()
  expect(cards()).toContain('Views')
  await goTo('/audience')
  save.fail()
  await settle()
  await goTo('/year-report')
  expect(cards()).toEqual(['Engaged views', 'Watch hours'])
  expect(alerts()).toEqual(['Your change did not save. Try again.'])
})

test('a year picked again while its choice is read again shows no refusal of the read before', async () => {
  const api = apiWithReport()
  api.yearReportChoices = { [fakeChannel.id]: ['likes'] }
  api.failNext(`GET ${choicePath}`)
  rendered = await renderApp('year-report?year=2026')
  expect(alerts()).toHaveLength(1)
  const second = api.hold(`GET ${choicePath}`)
  await goTo('/year-report?year=2025')
  const third = api.hold(`GET ${choicePath}`)
  await goTo('/year-report?year=2026')
  const shown = alerts()
  second.release()
  third.release()
  await settle()
  expect(cards()).toEqual(['Likes'])
  expect(shown).toEqual([])
})
