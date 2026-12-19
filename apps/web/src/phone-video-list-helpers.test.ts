// Pure unit tests for the phone video list helper functions in `phone-video-list.ts`.

import type { VideoRow } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { fakeVideo } from './fake-api.ts'
import { revenueOnlySaved } from './layout-seeds.ts'
import {
  phoneColumnsShownOf,
  phoneRowDisclosureNameOf,
  phoneRowViewOf,
  phoneSortOptionsOf,
} from './phone-video-list.ts'
import { metricSetOf } from './preferences.ts'
import { defaultRoute, type Route } from './route.ts'

const fullSwitches = { views: true, watchTime: true, revenue: true }
const fullVideo: VideoRow = {
  ...fakeVideo,
  id: 'v-1',
  title: 'Folding a paper boat',
  publishedAt: '2026-10-12T12:00:00Z',
  engagedViews: 1_234,
  views: 2_345,
  estimatedMinutesWatched: 744,
  averageViewPercentage: 41.3,
  subscribersGained: 12,
  estimatedRevenue: 45.2,
  estimatedAdRevenue: 30,
  estimatedRedPartnerRevenue: 10.2,
  impressions: 12_340,
  ctr: 0.046,
}

describe('phone video list helpers (stillstats#573)', () => {
  test('phoneSortOptionsOf lists descending and ascending options for every visible sortable column', () => {
    const shown = phoneColumnsShownOf(
      fullSwitches,
      { window: 'last28', history: true, sources: false },
      '-publishedAt',
    )
    const options = phoneSortOptionsOf(shown, 'last28', '-publishedAt')

    expect(options.slice(0, 6)).toEqual([
      { value: '-publishedAt', label: 'Published, newest first' },
      { value: 'publishedAt', label: 'Published, oldest first' },
      { value: '-engagedViews', label: 'Engaged views, highest first' },
      { value: 'engagedViews', label: 'Engaged views, lowest first' },
      { value: '-impressions', label: 'Impressions, highest first' },
      { value: 'impressions', label: 'Impressions, lowest first' },
    ])
    expect(options.map((option) => option.value)).not.toContain('-estimatedAdRevenue')
    expect(options.map((option) => option.value)).toContain('-rpm')
    expect(options.map((option) => option.value)).toContain('-averageViewPercentage')
  })

  test('phoneColumnsShownOf honours the Views switch unless the route is actively sorted by views', () => {
    const off = { ...fullSwitches, views: false }
    expect(
      phoneColumnsShownOf(off, { window: 'last28' }, '-publishedAt').map((c) => c.label),
    ).not.toContain('Views')
    expect(phoneColumnsShownOf(off, { window: 'last28' }, '-views').map((c) => c.label)).toContain(
      'Views',
    )
  })

  test('phoneSortOptionsOf omits Average viewed after publish and keeps a loading sort available', () => {
    const shown = phoneColumnsShownOf(
      fullSwitches,
      { window: 'first7', history: false },
      '-impressions',
    )
    const options = phoneSortOptionsOf(shown, 'first7', '-impressions')

    expect(options.map((option) => option.value)).not.toContain('-averageViewPercentage')
    expect(options.find((option) => option.value === '-impressions')).toEqual({
      value: '-impressions',
      label: 'Impressions, highest first',
    })
  })

  test('phoneRowViewOf places the sorted figure beside the title, date and impressions underneath without duplication, and remaining figures in order', () => {
    const route: Route = { ...defaultRoute, sort: '-engagedViews' }
    const view = phoneRowViewOf(fullVideo, {
      route,
      switches: fullSwitches,
      columnConditions: { window: 'last28', history: true, sources: false },
      currency: 'USD',
      locale: 'en-US',
    })

    expect(view.sortFigure).toEqual({ label: 'Engaged views', text: '1,234' })
    expect(view.published).toBe('Oct 12, 2026')
    expect(view.impressions).toEqual({ label: 'Impressions', text: '12,340' })
    expect(view.notProcessedUnderTitle).toBe(false)
    expect(view.remaining.map(({ label, text }) => [label, text])).toEqual([
      ['Format', 'Video'],
      ['CTR', '4.6%'],
      ['Views', '2,345'],
      ['Watch hours', '12.4'],
      ['Revenue', '$45.20'],
      ['RPM', '$36.63'],
      ['Average viewed', '41.3%'],
      ['Subscribers gained', '12'],
    ])
  })

  test('phoneRowViewOf does not duplicate Published when sorted by Published, or Impressions when sorted by Impressions', () => {
    const byPublished = phoneRowViewOf(fullVideo, {
      route: { ...defaultRoute, sort: '-publishedAt' },
      switches: fullSwitches,
      columnConditions: { window: 'last28', history: true },
      currency: 'USD',
      locale: 'en-US',
    })
    expect(byPublished.sortFigure).toEqual({ label: 'Published', text: 'Oct 12, 2026' })
    expect(byPublished.published).toBeNull()
    expect(byPublished.impressions).toEqual({ label: 'Impressions', text: '12,340' })
    expect(byPublished.remaining.map((f) => f.label)).not.toContain('Published')
    expect(byPublished.remaining.map((f) => f.label)).not.toContain('Impressions')

    const byImpressions = phoneRowViewOf(fullVideo, {
      route: { ...defaultRoute, sort: '-impressions' },
      switches: fullSwitches,
      columnConditions: { window: 'last28', history: true },
      currency: 'USD',
      locale: 'en-US',
    })
    expect(byImpressions.sortFigure).toEqual({ label: 'Impressions', text: '12,340' })
    expect(byImpressions.published).toBe('Oct 12, 2026')
    expect(byImpressions.impressions).toBeNull()
    expect(byImpressions.remaining.map((f) => f.label)).not.toContain('Impressions')
    expect(byImpressions.remaining.map((f) => f.label)).toContain('Engaged views')
  })

  test('phoneRowViewOf handles awaitingProcessing and Revenue-only layouts with no remaining figures', () => {
    const unprocessed: VideoRow = { ...fullVideo, awaitingProcessing: true }
    const byPublished = phoneRowViewOf(unprocessed, {
      route: { ...defaultRoute, sort: '-publishedAt' },
      switches: fullSwitches,
      columnConditions: { window: 'last28', history: true },
      currency: 'USD',
      locale: 'en-US',
    })
    expect(byPublished.sortFigure).toEqual({ label: 'Published', text: 'Oct 12, 2026' })
    expect(byPublished.notProcessedUnderTitle).toBe(true)
    expect(byPublished.impressions).toBeNull()
    expect(byPublished.remaining.map((f) => f.label)).toEqual(['Format'])

    const revenueOnlyMetrics = metricSetOf(revenueOnlySaved)
    const revenueOnly = phoneRowViewOf(fullVideo, {
      route: { ...defaultRoute, sort: '-estimatedRevenue' },
      switches: { views: false, watchTime: false, revenue: true },
      columnConditions: {
        window: 'last28',
        history: false,
        sources: false,
        metrics: revenueOnlyMetrics,
      },
      currency: 'USD',
      locale: 'en-US',
    })
    expect(revenueOnly.sortFigure).toEqual({ label: 'Revenue', text: '$45.20' })
    expect(revenueOnly.published).toBe('Oct 12, 2026')
    expect(revenueOnly.remaining).toEqual([])
  })

  test('phoneRowDisclosureNameOf includes the video title verbatim with no em-dash', () => {
    const name = phoneRowDisclosureNameOf('Folding a paper boat')
    expect(name).toContain('Folding a paper boat')
    expect(name).not.toContain('\u2014')
  })
})
