// Proof for Finding 4: .date-picker-title sits 8.5px above the Back and Close buttons whenever
// .date-picker-subtitle is absent (Custom range view at all sizes, and main view without bounds).
// Run from repo root: node docs/reviews/stillstats-526/repro/04-header-title-alignment-without-subtitle.ts
import assert from 'node:assert/strict'
import { withPickerChrome } from './chrome-helper.ts'

await withPickerChrome(async (h) => {
  const failures: string[] = []

  for (const cfg of [
    { name: '1440x900', w: 1440, h: 900, mobile: false },
    { name: '375x812', w: 375, h: 812, mobile: true },
  ]) {
    await h.setViewport(cfg.w, cfg.h, cfg.mobile, 'light')
    await h.openPicker('/app/?window=last28')
    await h.evaluate(`document.querySelector('[data-slot="picker-actions"] button').click()`)
    await h.waitFor(`document.querySelector('.date-picker-custom button') !== null`, 'custom view')

    const offsets = await h.evaluate<{
      titleVsClosePx: number
      titleVsBackPx: number
    }>(`(() => {
      const center = (el) => {
        const r = el.getBoundingClientRect()
        return (r.top + r.bottom) / 2
      }
      const title = center(document.querySelector('.date-picker-title'))
      const close = center(document.querySelector('.date-picker-close'))
      const back = center(document.querySelector('button[aria-label="Back to date ranges"]'))
      return {
        titleVsClosePx: Number((title - close).toFixed(1)),
        titleVsBackPx: Number((title - back).toFixed(1)),
      }
    })()`)

    if (Math.abs(offsets.titleVsClosePx) > 1.5 || Math.abs(offsets.titleVsBackPx) > 1.5) {
      failures.push(`${cfg.name} Custom range header misaligned: ${JSON.stringify(offsets)}`)
    }
  }

  assert.equal(failures.length, 0, failures.join('\n'))
  console.log(
    'PASS: header title is vertically centred with Back and Close when no subtitle is shown',
  )
})
