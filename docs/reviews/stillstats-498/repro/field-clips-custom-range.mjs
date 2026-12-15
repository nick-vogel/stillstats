// Finding 1 of pre-pr-review-1.md: the picker's closed field cuts off the applied custom range.
//
//   pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-498/repro/field-clips-custom-range.mjs
//
// Exits 1 while the field cuts the dates at any size below, and 0 once it shows them whole. The
// range runs from 28 December 2025 to the stub channel's last processed day, 13 October 2026, so it
// carries both years and shares its row with the info button of the processed line. The last block
// loads the same address with the flag off, where the compact button shows the range.
import { FIELD, stagingFlags, withBrowser } from './chrome-harness.mjs'

const address = '/app?window=custom&from=2025-12-28&to=2026-10-13'
const sizes = [
  [1440, 900],
  [834, 1112],
  [768, 1024],
  [640, 800],
  [375, 812],
  [375, 667],
  [360, 740],
]

// Whether an ancestor of the field's text, up to the field, hides part of it, or the text's own box
// leaves the field's box.
const fieldState = `(() => {
  const field = ${FIELD}
  if (!field) return null
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT)
  const text = walker.nextNode()
  const range = document.createRange()
  range.selectNodeContents(text)
  const box = range.getBoundingClientRect()
  const within = field.getBoundingClientRect()
  let cut = box.left < within.left || box.right > within.right || box.top < within.top || box.bottom > within.bottom
  for (let node = text.parentElement; node && field.contains(node); node = node.parentElement) {
    const style = getComputedStyle(node)
    if (style.overflowX !== 'visible' && node.scrollWidth > node.clientWidth) cut = true
    if (style.overflowY !== 'visible' && node.scrollHeight > node.clientHeight + 1) cut = true
  }
  const span = text.parentElement
  return { text: text.textContent, room: span.clientWidth, needs: span.scrollWidth, cut, name: field.getAttribute('aria-label') }
})()`

const compactState = `(() => {
  const compact = document.querySelector('.controls-bar button[aria-label^="Custom range,"]')
  if (!compact) return null
  const box = compact.getBoundingClientRect()
  return { text: compact.textContent, cut: compact.scrollWidth > compact.clientWidth || box.right > innerWidth }
})()`

let cuts = 0

await withBrowser(await stagingFlags(), async (browser) => {
  for (const locale of ['en-GB', 'en-US']) {
    console.log(`\nFlag on, ${locale}: the field at ${address}`)
    for (const [width, height] of sizes) {
      await browser.load(address, width, height, { phone: width < 640, locale })
      const state = await browser.evaluate(fieldState)
      if (!state)
        throw new Error('No picker field: is release_date_range_picker on in staging.json?')
      if (state.cut) cuts += 1
      console.log(
        `  ${width}x${height}  ${state.cut ? 'CUT  ' : 'whole'}  "${state.text}"  room ${state.room} px, needs ${state.needs} px`,
      )
    }
  }
})

await withBrowser(
  { ...(await stagingFlags()), release_date_range_picker: false },
  async (browser) => {
    console.log(`\nFlag off, en-GB: the compact button at ${address}`)
    for (const [width, height] of sizes) {
      await browser.load(address, width, height, { phone: width < 640 })
      const state = await browser.evaluate(compactState)
      console.log(`  ${width}x${height}  ${state?.cut ? 'CUT  ' : 'whole'}  "${state?.text}"`)
    }
  },
)

console.log(`\n${cuts} of ${2 * sizes.length} flag-on loads cut the applied range.`)
process.exit(cuts === 0 ? 0 : 1)
