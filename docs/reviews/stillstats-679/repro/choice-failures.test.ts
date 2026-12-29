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

const otherChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }
const choiceRoute = (id: string) => `/api/channels/${id}/year-report-metrics`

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
  api.channels = [fakeChannel, otherChannel]
  return api
}

async function goTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', address)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

const alertIn = () => document.querySelector('.year-report [role="alert"]')?.textContent ?? null

test('a save that fails after the page is left says so when the page opens again', async () => {
  const api = apiWithReport()
  rendered = await renderApp('year-report')
  await settle()
  const held = api.hold(`PUT ${choiceRoute(fakeChannel.id)}`)
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[data-slot="year-metrics-trigger"]')?.click(),
  )
  await settle()
  await act(async () =>
    document.querySelector<HTMLInputElement>('input[type="checkbox"]:not(:checked)')?.click(),
  )
  await settle()
  await goTo('/')
  expect(document.querySelector('.year-report')).toBeNull()
  held.fail()
  await settle()
  await goTo('/year-report')
  expect(document.querySelectorAll('.year-cards > .card').length).toBeGreaterThan(0)
  expect(alertIn()).toBe('Your change did not save. Try again.')
})

test('a choice read again after a refusal shows the page loading, not the old refusal', async () => {
  const api = apiWithReport()
  rendered = await renderApp('year-report')
  await settle()
  api.failNext(`GET ${choiceRoute(otherChannel.id)}`)
  await goTo(`/year-report?channel=${otherChannel.id}`)
  expect(alertIn()).toBe('Reading the year report failed: internal')
  await goTo(`/year-report?channel=${fakeChannel.id}`)
  expect(alertIn()).toBeNull()
  const held = api.hold(`GET ${choiceRoute(otherChannel.id)}`)
  await goTo(`/year-report?channel=${otherChannel.id}`)
  expect(alertIn()).toBeNull()
  held.release()
})
