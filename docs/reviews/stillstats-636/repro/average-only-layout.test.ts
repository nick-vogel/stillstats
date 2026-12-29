// @vitest-environment happy-dom
// Pre-PR review 1 of stillstats#636, finding 1: a layout whose only table-feeding cards are the
// average cards shows no numbers table, though the average view duration chart shows.

import { afterEach, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp } from '../../../../apps/web/src/fake-api.ts'
import { daysOf } from '../../../../apps/web/src/summary-charts-fixture.ts'
import {
  appliedCopyOf,
  type ChannelDay,
  type Layout,
} from '../../../../packages/api-types/src/index.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null
afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

const kept = new Set([
  'subscribersGained',
  'averageViewDuration',
  'averageViewPercentage',
  'charts',
  'numbersTable',
])

test('with only average cards beside the charts, the shown chart puts its column in a numbers table', async () => {
  const everything = appliedCopyOf('everything', new Set())
  const layout: Layout = {
    ...everything,
    cards: everything.cards.filter(({ type }) => kept.has(type)),
  }
  const api = installFakeApi({ layout })
  api.clientSettings = { ...api.clientSettings, flags: { release_average_viewed: true } }
  api.summaryAverageViewPercentage = { all: 97.3, short: 118.9 }
  const days: ChannelDay[] = daysOf('2026-10-03', 2, (i) => ({
    averageViewDuration: i ? 190 : 70,
    averageViewPercentage: i ? 140 : 20,
  }))
  api.summaryDays = days
  rendered = await renderApp('?card=averageViewDuration')
  const container = rendered.container
  expect(
    [...container.querySelectorAll('.metric-charts h2, .metric-charts h3')].map(
      (h) => h.textContent,
    ),
  ).toContain('Average view duration')
  const table = container.querySelector('.numbers-table table')
  const headings = table
    ? [...table.querySelectorAll('thead tr:first-child th')].map((th) => th.textContent)
    : null
  expect(headings).toEqual(['Date', 'Average view duration'])
})
