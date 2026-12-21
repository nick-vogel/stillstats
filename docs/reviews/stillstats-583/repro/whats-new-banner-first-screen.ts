// Findings 1 and 2: with the "What's new" banner showing (the sample account has no marker, so it
// shows, as it does for a creator after each release with highlights), on the channel screen with
// phone controls and the default preferences (Change on), Last 28 days and 2025:
// 1. the top of the charted figure's plot is below the first screen at 360x640 (Last 28 days) and
//    at 320x568 (both windows);
// 2. the banner's link and close button above the chart are below 44px.
// The same loads with the banner closed hold, as the control.
// Run from the repository root after `pnpm --filter @creator-analytics/web build`:
//   node docs/reviews/stillstats-583/repro/whats-new-banner-first-screen.ts
// Exits 1 while either holds.
import { delay, landedCheck, openBrowser } from './harness.ts'

const sizes = [
  ['360x640', { width: 360, height: 640, deviceScaleFactor: 1.5 }],
  ['320x568', { width: 320, height: 568, deviceScaleFactor: 2 }],
] as const
const windows = [
  ['Last 28 days', '/app/?window=last28'],
  ['2025', '/app/?window=custom&from=2025-01-01&to=2025-12-31'],
] as const
const read = `(() => {
  const grid = [...document.querySelectorAll('.summary-grid')].find((each) => !each.closest('.placeholders'))
  const plot = grid.querySelector('[data-card-type="charts"] .metric-chart .chart').getBoundingClientRect()
  const small = []
  for (const target of document.querySelectorAll('.whats-new-banner :is(a, button)')) {
    const { width, height, top } = target.getBoundingClientRect()
    if (top < plot.top && (width < 44 || height < 44)) small.push([target.getAttribute('aria-label') ?? target.textContent, Math.round(width), Math.round(height)])
  }
  return { banner: document.querySelector('.whats-new-banner') !== null, plotTop: Math.round(plot.top), height: innerHeight, scrollY, small }
})()`

const browser = await openBrowser()
const failures: string[] = []
try {
  for (const banner of [true, false]) {
    for (const [label, metrics] of sizes) {
      await browser.send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
      for (const [name, path] of windows) {
        await browser.preferences('DELETE')
        await browser.send('Page.navigate', { url: `${browser.stub.origin}${path}` })
        await browser.waitFor(landedCheck, `${name} at ${label}`)
        if (!banner) {
          await browser.evaluate(`document.querySelector('.whats-new-banner button')?.click()`)
          await browser.waitFor(
            `document.querySelector('.whats-new-banner') === null`,
            'the banner to close',
          )
        }
        await delay(400)
        await browser.evaluate('window.scrollTo(0, 0)')
        const now = await browser.evaluate<{
          banner: boolean
          plotTop: number
          height: number
          small: [string, number, number][]
        }>(read)
        const where = `${name} at ${label}, banner ${now.banner ? 'showing' : 'closed'}:`
        console.log(
          `${where} plot top ${now.plotTop} of ${now.height}, banner targets below 44px ${JSON.stringify(now.small)}`,
        )
        if (now.plotTop >= now.height)
          failures.push(
            `${where} the plot starts ${now.plotTop - now.height}px below the first screen`,
          )
        if (now.small.length > 0)
          failures.push(`${where} targets above the chart below 44px: ${JSON.stringify(now.small)}`)
      }
    }
  }
} finally {
  await browser.close()
}
for (const failure of failures) console.log(`BROKE ${failure}`)
process.exit(failures.length > 0 ? 1 : 0)
