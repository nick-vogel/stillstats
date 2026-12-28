// Proves that under productionFlags (release_phone_controls: true, release_phone_retention: true)
// at 375px Chrome renders no .video-list table, no .metric-charts-toolbar, no inline
// "Show numbers as" fieldset, no sticky .controls-bar, and chart-first summary card order — yet
// browser-walk.ts still runs 375px checks with release_phone_controls off against those retired
// layouts.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { connect, delay } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const walkPath = fileURLToPath(
  new URL('../../../../apps/site/test/screenshot/browser-walk.ts', import.meta.url),
)
const flagsPath = fileURLToPath(
  new URL('../../../../apps/api/flags/production.json', import.meta.url),
)
const productionFlags = JSON.parse(readFileSync(flagsPath, 'utf8')) as Record<string, boolean>

// 1. Live Chrome proof at 375px: compare flags: {} vs productionFlags on the built app.
const stub = await startStubApi(0, { history: true })
const chrome = await launchChrome('repro-phone-layout-')
type PhoneLayout = {
  videoListTable: boolean
  phoneVideoRows: number
  chartsToolbar: boolean
  showNumbersAsFieldset: boolean
  chartOptionsButton: boolean
  controlsBarPosition: string | null
  controlsBarStuck: boolean
  firstFourGridTypes: string[]
}
const observed: Record<string, PhoneLayout> = {}
try {
  const browser = await connect(await browserSocketUrl(chrome.profile))
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const send = (method: string, params?: object) => browser.send(method, params, sessionId)
  const evaluate = async (expression: string) => {
    const { result, exceptionDetails } = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return result.value
  }
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 375,
    height: 812,
    deviceScaleFactor: 2,
    mobile: false,
  })

  for (const [label, flags] of [
    ['flagsOff', {}],
    ['productionFlags', productionFlags],
  ] as const) {
    stub.setFlags(flags)
    await send('Page.navigate', {
      url: `${stub.origin}/app/?window=last365&group=day&chart=aggregate&card=watchTime,rpm`,
    })
    for (let i = 0; i < 60; i++) {
      const ready = await evaluate(
        `document.querySelector('.summary-grid:not(.placeholders .summary-grid)') !== null && (document.querySelector('.video-list table') !== null || document.querySelector('.video-list-phone-row') !== null)`,
      )
      if (ready) break
      await delay(100)
    }
    observed[label] = (await evaluate(`(() => {
      window.scrollTo(0, 400)
      const bar = document.querySelector('.controls-bar')
      const barBox = bar.getBoundingClientRect()
      const grid = [...document.querySelectorAll('.summary-grid')].find((g) => !g.closest('.placeholders'))
      return {
        videoListTable: document.querySelector('.video-list table') !== null,
        phoneVideoRows: document.querySelectorAll('.video-list-phone-row').length,
        chartsToolbar: document.querySelector('.metric-charts-toolbar') !== null,
        showNumbersAsFieldset: document.querySelector('fieldset[aria-label="Show numbers as"]') !== null,
        chartOptionsButton: document.querySelector('button.options-sheet-button') !== null,
        controlsBarPosition: getComputedStyle(bar).position,
        controlsBarStuck: getComputedStyle(bar).position === 'sticky' && barBox.top <= 0.5,
        firstFourGridTypes: [...grid.children].slice(0, 4).map((c) => c.matches('.summary-add-chart') ? '+' : c.dataset.cardType),
      }
    })()`)) as PhoneLayout
  }
  browser.close()
} finally {
  chrome.close()
  await stub.close()
}

console.log('Chrome 375px layout with flagsOff:', JSON.stringify(observed.flagsOff))
console.log('Chrome 375px layout with productionFlags:', JSON.stringify(observed.productionFlags))

// 2. Check browser-walk.ts for 375px steps still running with release_phone_controls off against
//    those retired layouts.
const source = readFileSync(walkPath, 'utf8')
const retiredPhoneChecks: [string, RegExp][] = [
  [
    'RPM line under stuck controls bar still iterates 375px with flags off',
    /state: RPM line under the stuck date range bar[\s\S]{0,300}\['375px', narrow\]/,
  ],
  [
    'column borders step still reads video-list table at 375px with flags off',
    /fixedColumnLineLost\(\s*await controlStarting\('table', 'Videos, page '\)/,
  ],
  [
    '"Get more views" under the summary cards still checks desktop everythingCards at phone width with flags off',
    /state: "Get more views" under the summary's cards\$\{modeName\}[\s\S]{0,250}summaryCardsProblems\(everythingCards, mode\.phone\)/,
  ],
  [
    'grouping toolbar height step at 375px runs without productionFlags',
    /state: the charts hold the places of the grouping in force as the numbers land at \$\{width\}`,\s*\(\) =>\s*withNoChartChoice\(/,
  ],
  [
    '"Show numbers as" fieldset step at 375px runs without productionFlags',
    /state: "Show numbers as" holds its place only beside a chart it changes at \$\{width\}`,\s*\(\) =>\s*withNoChartChoice\(/,
  ],
  [
    'heading toggletip on other sources at 375px still runs withFlags({}) against .video-list table',
    /state: the heading's toggletip on other sources, the sources \$\{sources\}, opens and closes at \$\{width\}`,\s*\(\) =>\s*withFlags\(\{\}/,
  ],
  [
    'Impressions heading toggletip at 375px still runs withFlags({}) against .video-list table',
    /state: the Impressions heading's toggletip on the stored history opens and closes at \$\{width\}`,\s*\(\) =>\s*withFlags\(\{\}/,
  ],
  [
    'page popups under stuck controls bar at 375px still runs withFlags({})',
    /state: a page's popups stay under the stuck controls bar at \$\{width\}`, \(\) =>\s*withFlags\(\{\}/,
  ],
  [
    'page popup below stuck controls bar at 375px still runs withFlags({})',
    /state: a page's popup by the stuck controls bar opens below its button at \$\{width\}`,\s*\(\) =>\s*withFlags\(\{\}/,
  ],
  [
    'processed toggletip over stuck bar at 375px still runs withFlags({})',
    /state: the bar's processed toggletip opens over the page at \$\{width\}`, \(\) =>\s*withFlags\(\{\}/,
  ],
  [
    'summary gaps at 375px still runs withFlags({}, check)',
    /state: the summary's gaps at \$\{width\}`, \(\) => withFlags\(\{\}, check\)/,
  ],
]

const remaining = retiredPhoneChecks
  .filter(([, pattern]) => pattern.test(source))
  .map(([name]) => name)
if (remaining.length > 0) {
  console.error(`FAIL: ${remaining.length} phone checks still run on retired pre-flag layouts:`)
  for (const item of remaining) console.error(`  - ${item}`)
  process.exit(1)
}
console.log('PASS: no listed phone check runs on a retired pre-flag layout.')
