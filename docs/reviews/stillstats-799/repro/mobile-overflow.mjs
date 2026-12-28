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
const productionFlags = JSON.parse(
  readFileSync(new URL('../../../../apps/api/flags/production.json', import.meta.url), 'utf8'),
)

const stub = await startStubApi(0, { history: true, flags: productionFlags })
const chrome = await launchChrome('repro-mobile-overflow-')
let observed = null
try {
  const browser = await connect(await browserSocketUrl(chrome.profile))
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params = {}) => browser.send(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 375,
    height: 812,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await send('Page.navigate', { url: `${stub.origin}/app/?window=last28` })
  for (let attempt = 0; attempt < 100; attempt++) {
    const { result } = await send('Runtime.evaluate', {
      expression: "document.querySelector('.video-list-phone-row') !== null",
      returnByValue: true,
    })
    if (result.value === true) break
    await delay(100)
  }
  const { result } = await send('Runtime.evaluate', {
    expression: `(() => {
      const wide = document.createElement('div')
      wide.style.cssText = 'width:500px;height:10px'
      document.body.append(wide)
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        innerWidth,
        oldCheckCatchesOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        requestedWidthCatchesOverflow: document.documentElement.scrollWidth > 375 + 1,
      }
    })()`,
    returnByValue: true,
  })
  observed = result.value
  browser.close()
} finally {
  chrome.close()
  await stub.close()
}

console.log('Chrome mobile=true at 375x812 with 500px overflow:', JSON.stringify(observed))
if (!observed || observed.oldCheckCatchesOverflow || !observed.requestedWidthCatchesOverflow) {
  console.error('Unexpected Chrome overflow measurement')
  process.exit(1)
}

const lines = readFileSync(walkPath, 'utf8').split('\n')
const broken = []
for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i] ?? ''
  if (
    /document\.documentElement\.scrollWidth\s*>\s*innerWidth/.test(line) ||
    /own\.right\s*<=\s*innerWidth/.test(line)
  ) {
    broken.push(`${i + 1}: ${line.trim()}`)
  }
}

if (broken.length > 0) {
  console.error(`Found ${broken.length} mobile checks still comparing to innerWidth:`)
  for (const entry of broken) console.error(`  ${entry}`)
  process.exit(1)
}
console.log('All phone overflow checks compare against the requested viewport width.')
