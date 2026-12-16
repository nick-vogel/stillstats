// Proof for Finding 2: desktop panel with no dated choices (a newly created channel awaiting its
// first processed day, creationDay > lastProcessedDay, or bounds === null while loading) leaves
// a 335px blank right half in .date-picker-columns because the 2-column grid reserves the year
// track even when .date-picker-year is absent.
// Run from repo root: node docs/reviews/stillstats-526/repro/02-null-bounds-half-empty-panel.ts
import assert from 'node:assert/strict'
import { withPickerChrome } from './chrome-helper.ts'

await withPickerChrome(async (h) => {
  // Valid API shape for a channel created after the last processed day (no dated choices yet).
  h.setBoundsOverride(true, { lastProcessedDay: '2026-10-13', creationDay: '2026-10-14' })
  await h.setViewport(1440, 900, false, 'light')
  await h.openPicker('/app/?window=last28', false)

  const layout = await h.evaluate<{
    hasYear: boolean
    panelWidth: number
    colsWidth: number
    recentWidth: number
    emptyRightPx: number
  }>(`(() => {
    const panel = document.querySelector('[data-slot="date-range-panel"]')
    const cols = panel.querySelector('[data-slot="picker-columns"]').getBoundingClientRect()
    const recent = panel.querySelector('[data-slot="picker-recent"]').getBoundingClientRect()
    return {
      hasYear: panel.querySelector('[data-slot="picker-year"]') !== null,
      panelWidth: Math.round(panel.getBoundingClientRect().width),
      colsWidth: Math.round(cols.width),
      recentWidth: Math.round(recent.width),
      emptyRightPx: Math.round(cols.right - recent.right),
    }
  })()`)

  assert.equal(layout.hasYear, false)
  assert.ok(
    layout.emptyRightPx <= 1,
    `With no year of months, Recent should fill .date-picker-columns instead of leaving ${layout.emptyRightPx}px blank: ${JSON.stringify(layout)}`,
  )
  console.log('PASS:', JSON.stringify(layout))
})
