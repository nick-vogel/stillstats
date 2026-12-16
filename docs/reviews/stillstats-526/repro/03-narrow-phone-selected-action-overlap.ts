// Proof for Finding 3: selected Custom range or After publish label overlaps its chevron on
// narrow phone viewports (320px..340px) because white-space: nowrap overflows the flex box.
// Run from repo root: node docs/reviews/stillstats-526/repro/03-narrow-phone-selected-action-overlap.ts
import assert from 'node:assert/strict'
import { withPickerChrome } from './chrome-helper.ts'

type ActionMeasure = {
  text: string
  selected: string | null
  labelCut: boolean
  textOverlapsChevPx: number
}

await withPickerChrome(async (h) => {
  const measureActions = () =>
    h.evaluate<ActionMeasure[]>(`(() => {
      return [...document.querySelectorAll('[data-slot="picker-actions"] button')].map((b) => {
        const lbl = b.querySelector('[data-slot="picker-row-label"]')
        const chev = b.querySelector('.date-picker-action-chevron').getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(lbl)
        const textRect = range.getBoundingClientRect()
        return {
          text: lbl.textContent || '',
          selected: b.getAttribute('aria-pressed'),
          labelCut: lbl.scrollWidth > lbl.clientWidth + 0.5,
          textOverlapsChevPx: Number((textRect.right - chev.left).toFixed(1)),
        }
      })
    })()`)

  const failures: string[] = []
  await h.setViewport(320, 812, true, 'light')

  // 1. Custom range selected (non-pinned)
  await h.openPicker('/app/?window=custom&from=2026-10-01&to=2026-10-10')
  const customSel = await measureActions()
  for (const row of customSel) {
    if (row.textOverlapsChevPx > 0.5 || row.labelCut) {
      failures.push(`320px custom selected: ${JSON.stringify(row)}`)
    }
  }

  // 2. After publish selected -> Back to main
  await h.openPicker('/app/?window=first7', false)
  await h.evaluate(`document.querySelector('button[aria-label="Back to date ranges"]').click()`)
  await h.waitFor(`document.querySelector('[data-slot="picker-actions"]') !== null`, 'back to main')
  const afterPubSel = await measureActions()
  for (const row of afterPubSel) {
    if (row.textOverlapsChevPx > 0.5 || row.labelCut) {
      failures.push(`320px after-publish selected: ${JSON.stringify(row)}`)
    }
  }

  assert.equal(failures.length, 0, failures.join('\n'))
  console.log('PASS: selected action labels do not overlap their chevrons at 320px')
})
