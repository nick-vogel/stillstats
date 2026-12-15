// Finding 2 of pre-pr-review-1.md: the second press of a double press on a row or on Close lands on the
// page under the picker.
//
//   pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-498/repro/double-press-reaches-the-page.mjs
//
// Exits 1 while a double press does more than choose the row, and 0 once it only chooses the row.
// Each case names the address a single press on the same row leaves, which the first case checks.
import { buttonLabelled, FIELD, rowNamed, stagingFlags, withBrowser } from './chrome-harness.mjs'

const where = `location.pathname + location.search`
const toVideoList = `document.querySelector('.video-list')?.scrollIntoView({ block: 'start' })`

let wrong = 0

function report(name, got, wanted) {
  const ok = got === wanted
  if (!ok) wrong += 1
  console.log(
    `${ok ? 'ok   ' : 'WRONG'}  ${name}\n       address ${got}${ok ? '' : `, wanted ${wanted}`}`,
  )
}

await withBrowser(await stagingFlags(), async (browser) => {
  await browser.load('/app', 375, 812, { phone: true })
  await browser.evaluate(toVideoList)
  await browser.tap(FIELD)
  await browser.tap(rowNamed('Last 7 days'))
  report(
    'phone 375x812, one tap on Last 7 days',
    await browser.evaluate(where),
    '/app/?window=last7',
  )

  for (const row of ['Last 7 days', 'Last 90 days', 'Lifetime']) {
    const wanted = { 'Last 7 days': 'last7', 'Last 90 days': 'last90', Lifetime: 'lifetime' }[row]
    await browser.load('/app', 375, 812, { phone: true })
    await browser.evaluate(toVideoList)
    await browser.tap(FIELD)
    await browser.doubleTapAt(await browser.centreOf(rowNamed(row)))
    report(
      `phone 375x812, the video list under the sheet, double tap on ${row}`,
      await browser.evaluate(where),
      `/app/?window=${wanted}`,
    )
  }

  await browser.load('/app', 375, 812, { phone: true })
  await browser.evaluate(toVideoList)
  await browser.tap(FIELD)
  await browser.doubleTapAt(await browser.centreOf(buttonLabelled('Close date range')))
  report(
    'phone 375x812, the video list under the sheet, double tap on Close',
    await browser.evaluate(where),
    '/app/',
  )

  await browser.load('/app', 1440, 900)
  await browser.click(FIELD)
  await browser.doubleClickAt(await browser.centreOf(rowNamed('Last 24 months')))
  report(
    'desktop 1440x900, double click on Last 24 months',
    await browser.evaluate(where),
    '/app/?window=last24months',
  )
})

console.log(`\n${wrong} wrong.`)
process.exit(wrong === 0 ? 0 : 1)
