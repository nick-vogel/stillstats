// Finding 3: on a phone with phone controls, with the impressions chart (or the CTR chart) chosen
// and 2025 selected, the summary placeholder leads with the impressions (CTR) card, but the landed
// summary leads with engaged views, since the chart cannot draw over that range, so the first card
// swaps and every card under it moves as the summary lands. Last 28 days holds, as the control.
// Run from the repository root after `pnpm --filter @creator-analytics/web build`:
//   node docs/reviews/stillstats-583/repro/impressions-placeholder-order.ts
// Exits 1 while any first card or top differs between the placeholder and the landed summary.
import { delay, landedCheck, openBrowser } from './harness.ts'

type Order = [string, number][]
const orderOf = (placeholder: boolean) => `(() => {
  const grid = [...document.querySelectorAll('.summary-grid')].find((each) => (each.closest('.placeholders') !== null) === ${placeholder})
  return grid ? [...grid.children].filter((child) => child.dataset.cardType).map((child) => [child.dataset.cardType, Math.round(child.getBoundingClientRect().top + scrollY)]) : null
})()`

const browser = await openBrowser()
const failures: string[] = []
try {
  await browser.send('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 568,
    deviceScaleFactor: 2,
    mobile: true,
  })
  for (const chart of ['impressions', 'ctr']) {
    for (const [name, path] of [
      ['Last 28 days', '/app/?window=last28'],
      ['2025', '/app/?window=custom&from=2025-01-01&to=2025-12-31'],
    ] as const) {
      await browser.preferences('DELETE')
      await browser.preferences('PUT', { chartChoice: [chart] })
      browser.paused.length = 0
      await browser.send('Fetch.enable', {
        patterns: [{ urlPattern: '*/api/channels/*/summary*' }],
      })
      await browser.send('Page.navigate', { url: `${browser.stub.origin}${path}` })
      await browser.waitFor(
        `document.querySelector('.placeholders .summary-grid > [data-card-type="charts"]') !== null`,
        'the placeholder',
      )
      for (let attempt = 0; attempt < 100 && browser.paused.length === 0; attempt++) await delay(50)
      await delay(300)
      const held = await browser.evaluate<Order>(orderOf(true))
      await browser.continuePaused()
      await browser.send('Fetch.disable')
      await browser.waitFor(landedCheck, 'the landed summary')
      await delay(800)
      const landed = await browser.evaluate<Order>(orderOf(false))
      const where = `${chart} chosen, ${name} at 320x568:`
      console.log(
        `${where} placeholder ${JSON.stringify(held.slice(0, 3))}, landed ${JSON.stringify(landed.slice(0, 3))}`,
      )
      const moved = held.filter(([type, top]: [string, number]) => {
        const after = landed.find(([each]: [string, number]) => each === type)
        return !after || Math.abs(after[1] - top) > 1
      })
      if (moved.length > 0)
        failures.push(
          `${where} ${moved.length} cards move as the summary lands, first ${JSON.stringify(moved[0])}`,
        )
    }
  }
} finally {
  await browser.close()
}
for (const failure of failures) console.log(`BROKE ${failure}`)
process.exit(failures.length > 0 ? 1 : 0)
