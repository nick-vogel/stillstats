// Proof for Finding 5: at exact 640px (40rem), matchMedia('(min-width: 40rem)') renders the
// desktop Popover (.date-picker-panel), while @media (max-width: 40rem) also matches and applies
// phone-sheet styles (stacking columns and hiding the desktop action icons).
// Run from repo root: node docs/reviews/stillstats-526/repro/05-exact-40rem-breakpoint-overlap.ts
import assert from 'node:assert/strict'
import { withPickerChrome } from './chrome-helper.ts'

await withPickerChrome(async (h) => {
  await h.setViewport(640, 900, false, 'light')
  await h.openPicker('/app/?window=last28')

  const state = await h.evaluate<{
    slot: string | null
    columnsLayout: 'beside' | 'stacked'
    iconsVisible: boolean[]
  }>(`(() => {
    const panel = document.querySelector('[data-slot="date-range-panel"], [data-slot="date-range-sheet"]')
    const recent = panel.querySelector('[data-slot="picker-recent"]').getBoundingClientRect()
    const year = panel.querySelector('[data-slot="picker-year"]').getBoundingClientRect()
    const icons = [...panel.querySelectorAll('.date-picker-action-icon')]
    return {
      slot: panel.getAttribute('data-slot'),
      columnsLayout: year.left >= recent.right - 1 ? 'beside' : 'stacked',
      iconsVisible: icons.map((el) => getComputedStyle(el).display !== 'none'),
    }
  })()`)

  assert.equal(state.slot, 'date-range-panel', '640px renders the desktop panel')
  assert.equal(
    state.columnsLayout,
    'beside',
    `At 640px the desktop panel should keep Recent beside the year: ${JSON.stringify(state)}`,
  )
  assert.ok(
    state.iconsVisible.length === 2 && state.iconsVisible.every(Boolean),
    `At 640px the desktop panel should keep both action icons visible: ${JSON.stringify(state)}`,
  )
  console.log('PASS:', JSON.stringify(state))
})
