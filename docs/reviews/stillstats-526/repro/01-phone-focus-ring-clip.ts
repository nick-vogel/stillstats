// Proof for Finding 1: phone sheet .date-picker-scroll clips the top 3px of the 5px :focus-visible
// ring (2px outline + 3px offset) in After publish and Custom range views.
// Run from repo root: node docs/reviews/stillstats-526/repro/01-phone-focus-ring-clip.ts
import assert from 'node:assert/strict'
import { withPickerChrome } from './chrome-helper.ts'

type Clip = { el: string; clippedTopPx: number }

await withPickerChrome(async (h) => {
  const failures: string[] = []

  // Guard: 375x812 main view must still fit without scrolling.
  await h.setViewport(375, 812, true, 'light')
  await h.openPicker('/app/?window=last28')
  const mainFit = await h.evaluate<{ scrollHeight: number; clientHeight: number }>(`(() => {
    const s = document.querySelector('[data-slot="picker-scroll"]')
    return { scrollHeight: s.scrollHeight, clientHeight: s.clientHeight }
  })()`)
  assert.ok(
    mainFit.scrollHeight <= mainFit.clientHeight,
    `375x812 main view must fit without scrolling: ${JSON.stringify(mainFit)}`,
  )

  const checkClips = () =>
    h.evaluate<Clip[]>(`(() => {
      const scroll = document.querySelector('[data-slot="picker-scroll"]')
      const sr = scroll.getBoundingClientRect()
      const outlineExtent = 5
      return [...scroll.querySelectorAll('button:not(:disabled)')]
        .map((btn) => {
          btn.focus({ preventScroll: false })
          const r = btn.getBoundingClientRect()
          const clippedTopPx = Number((sr.top - (r.top - outlineExtent)).toFixed(1))
          return { el: (btn.getAttribute('aria-label') || btn.textContent || '').trim(), clippedTopPx }
        })
        .filter((entry) => entry.clippedTopPx > 0.5)
    })()`)

  for (const height of [812, 667]) {
    await h.setViewport(375, height, true, 'light')

    // After publish view
    await h.openPicker('/app/?window=first7', false)
    const afterPubClips = await checkClips()
    if (afterPubClips.length > 0) {
      failures.push(
        `375x${height} after-publish clipped focus rings: ${JSON.stringify(afterPubClips)}`,
      )
    }

    // Custom range view
    await h.openPicker('/app/?window=last28')
    await h.evaluate(`document.querySelector('[data-slot="picker-actions"] button').click()`)
    await h.waitFor(
      `document.querySelector('.date-picker-custom button') !== null`,
      'custom calendar',
    )
    const customClips = await checkClips()
    if (customClips.length > 0) {
      failures.push(
        `375x${height} custom-range clipped focus rings: ${JSON.stringify(customClips)}`,
      )
    }
  }

  assert.equal(failures.length, 0, failures.join('\n'))
  console.log(
    'PASS: all phone focus rings fit inside .date-picker-scroll and 375x812 main fits without scrolling',
  )
})
