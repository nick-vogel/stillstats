import type { VideoRow } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { sectionNoteName } from './card-notes.ts'
import { fakeVideo } from './fake-api.ts'
import { revenueOnlySaved } from './layout-seeds.ts'
import {
  phoneColumnsOf,
  phoneListNoteOf,
  phoneRowDisclosureNameOf,
  phoneRowViewOf,
  phoneSortOptionsOf,
} from './phone-video-list.ts'
import { metricSetOf } from './preferences.ts'
import { revenueText } from './revenue.ts'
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
  test('phoneSortOptionsOf lists descending then ascending options for every visible sortable column', () => {
    const shown = phoneColumnsOf(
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

  test('phoneSortOptionsOf names the Other source column to match sortLabelOf even without headingNotes', () => {
    const shown = phoneColumnsOf(
      fullSwitches,
      { window: 'last28', history: false, sources: true },
      '-otherSources',
    )
    const options = phoneSortOptionsOf(shown, 'last28', '-otherSources')
    expect(options.find((option) => option.value === '-otherSources')).toEqual({
      value: '-otherSources',
      label: 'Other, highest first',
    })
  })

  test('phoneColumnsOf hides Views when its switch is off unless the route actively sorts by views', () => {
    const off = { ...fullSwitches, views: false }
    expect(
      phoneColumnsOf(off, { window: 'last28' }, '-publishedAt').map((c) => c.label),
    ).not.toContain('Views')
    expect(phoneColumnsOf(off, { window: 'last28' }, '-views').map((c) => c.label)).toContain(
      'Views',
    )
  })

  test('phoneSortOptionsOf omits Average viewed after publish', () => {
    const shown = phoneColumnsOf(fullSwitches, { window: 'first7', history: true }, '-publishedAt')
    const options = phoneSortOptionsOf(shown, 'first7', '-publishedAt')
    expect(options.map((option) => option.value)).not.toContain('-averageViewPercentage')
  })

  test('phoneSortOptionsOf keeps an active loading sort selectable before its column arrives', () => {
    const shown = phoneColumnsOf(fullSwitches, { window: 'last28', history: false }, '-impressions')
    const options = phoneSortOptionsOf(shown, 'last28', '-impressions')
    expect(options.find((option) => option.value === '-impressions')).toEqual({
      value: '-impressions',
      label: 'Impressions, highest first',
    })
  })

  test('phoneRowViewOf places the sorted figure beside the title, date and impressions underneath, and remaining figures in column order', () => {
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

  test('phoneRowViewOf omits publish date under the title when sorted by Published', () => {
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
  })

  test('phoneRowViewOf omits impressions under the title when sorted by Impressions', () => {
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

  test('phoneRowViewOf marks an unprocessed video under the title when sorted by Published and drops metric rows from remaining', () => {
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
  })

  test('phoneRowViewOf leaves remaining empty when Revenue-only hides every other column', () => {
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

  test('phoneRowViewOf falls back to all columns when the active sort column is not yet shown', () => {
    const view = phoneRowViewOf(fullVideo, {
      route: { ...defaultRoute, sort: '-impressions' },
      switches: fullSwitches,
      columnConditions: { window: 'last28', history: false },
      currency: 'USD',
      locale: 'en-US',
    })
    expect(view.sortFigure).toEqual({ label: 'Impressions', text: '12,340' })
  })

  test('phoneRowDisclosureNameOf includes the video title verbatim with no em-dash', () => {
    const name = phoneRowDisclosureNameOf('Folding a paper boat')
    expect(name).toContain('Folding a paper boat')
    expect(name).not.toContain('\u2014')
  })

  test('phoneListNoteOf merges column notes in column order under About these numbers (stillstats#593)', () => {
    const historyNote = 'Impressions and click-through rate are stored up to October 4, 2026.'
    const shown = phoneColumnsOf(
      fullSwitches,
      { window: 'last28', history: true, sources: false },
      '-estimatedRevenue',
    )
    expect(
      phoneListNoteOf(shown, {
        otherSources: true,
        sourcesShown: false,
        history: { text: historyNote, impressionsShown: true },
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [historyNote, revenueText.otherSourcesNote],
    })

    // With revenue sources shown, the Other column holds the revenue note after Impressions.
    const withSources = phoneColumnsOf(
      fullSwitches,
      { window: 'last28', history: true, sources: true },
      '-publishedAt',
    )
    expect(
      phoneListNoteOf(withSources, {
        otherSources: true,
        sourcesShown: true,
        history: { text: historyNote, impressionsShown: true },
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [historyNote, revenueText.otherSourcesNote],
    })

    // With Impressions hidden and CTR shown, CTR carries the history note ahead of Revenue.
    const withoutImpressions = shown.filter((column) => column.sortKey !== 'impressions')
    expect(
      phoneListNoteOf(withoutImpressions, {
        otherSources: true,
        sourcesShown: false,
        history: { text: historyNote, impressionsShown: false },
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [historyNote, revenueText.otherSourcesNote],
    })

    // Column order decides paragraph order.
    const revenueColumn = shown.find((column) => column.sortKey === 'estimatedRevenue')
    const impressionsColumn = shown.find((column) => column.sortKey === 'impressions')
    if (!revenueColumn || !impressionsColumn) throw new Error('Expected Revenue and Impressions')
    expect(
      phoneListNoteOf([revenueColumn, impressionsColumn], {
        otherSources: true,
        sourcesShown: false,
        history: { text: historyNote, impressionsShown: true },
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [revenueText.otherSourcesNote, historyNote],
    })
  })

  test('phoneListNoteOf returns one note for a single source and null when no column has a note (stillstats#593)', () => {
    const historyNote = 'Impressions and click-through rate are stored up to October 4, 2026.'
    const withSources = phoneColumnsOf(
      fullSwitches,
      { window: 'last28', history: true, sources: true },
      '-publishedAt',
    )
    expect(
      phoneListNoteOf(withSources, {
        otherSources: true,
        sourcesShown: true,
        history: null,
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [revenueText.otherSourcesNote],
    })

    expect(
      phoneListNoteOf(withSources, {
        otherSources: false,
        sourcesShown: true,
        history: { text: historyNote, impressionsShown: true },
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [historyNote],
    })

    expect(
      phoneListNoteOf(withSources, {
        otherSources: false,
        sourcesShown: true,
        history: null,
      }),
    ).toBeNull()
  })

  test('phoneListNoteOf does not repeat identical note text across columns (stillstats#593)', () => {
    const withSources = phoneColumnsOf(
      fullSwitches,
      { window: 'last28', history: false, sources: true },
      '-publishedAt',
    )
    expect(
      phoneListNoteOf(withSources, {
        otherSources: true,
        sourcesShown: false,
        history: null,
      }),
    ).toEqual({
      name: sectionNoteName,
      texts: [revenueText.otherSourcesNote],
    })
  })
})
