// Finding 1 of pre-pr-review-1.md: the desktop picker stacks vertically at 640 px (40rem) and
// overflows its scroll container horizontally from 641 px to 654 px wide.
//
//   pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-499/repro/narrow-desktop-overflow.mjs
//
// Exits 1 while any desktop load stacks vertically or overflows horizontally, and 0 once all fit.
import { FIELD, stagingFlags, withBrowser } from '../../stillstats-498/repro/chrome-harness.mjs'

const address = '/app/?window=custom&from=2026-09-01&to=2026-09-30'
const widths = [640, 641, 645, 650, 655, 1440]

const panelLayout = `(() => {
  const panel = document.querySelector('[data-slot="date-range-panel"]')
  if (!panel) return null
  const scroll = panel.querySelector('[data-slot="picker-scroll"]')
  const recent = panel.querySelector('[data-slot="picker-recent"]')
  const year = panel.querySelector('[data-slot="picker-year"]')
  const pr = panel.getBoundingClientRect()
  const sr = scroll.getBoundingClientRect()
  const rr = recent.getBoundingClientRect()
  const yr = year.getBoundingClientRect()
  return {
    panelW: Math.round(pr.width * 10) / 10,
    scrollClientW: scroll.clientWidth,
    scrollScrollW: scroll.scrollWidth,
    recentW: Math.round(rr.width * 10) / 10,
    yearW: Math.round(yr.width * 10) / 10,
    beside: yr.left >= rr.right - 0.5 && Math.abs(yr.top - rr.top) < 2,
    yearPastScroll: Math.round((yr.right - sr.right) * 10) / 10,
  }
})()`

let failures = 0

await withBrowser(await stagingFlags(), async (browser) => {
  for (const locale of ['en-GB', 'en-US']) {
    console.log(`\nFlag on, ${locale}: desktop panel at ${address}`)
    for (const width of widths) {
      await browser.load(address, width, 800, { phone: false, locale })
      await browser.click(FIELD)
      const state = await browser.evaluate(panelLayout)
      if (!state) throw new Error(`No desktop date-range-panel at ${width}x800`)
      const overflowX =
        state.scrollScrollW > state.scrollClientW + 0.5 || state.yearPastScroll > 0.5
      const bad = !state.beside || overflowX
      if (bad) failures += 1
      const reason = !state.beside
        ? 'STACKED '
        : overflowX
          ? `OVERFLOW (${state.scrollScrollW} > ${state.scrollClientW}, +${state.yearPastScroll} px)`
          : 'ok      '
      console.log(
        `  ${String(width).padStart(4)}x800  ${reason}  panel ${state.panelW} px, recent ${state.recentW} px, year ${state.yearW} px`,
      )
    }
  }
})

console.log(`\n${failures} of ${widths.length * 2} desktop loads failed.`)
process.exit(failures === 0 ? 0 : 1)
