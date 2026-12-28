// Proves that six remaining phone sideways-scroll checks in browser-walk.ts (lines 11478, 11646,
// 13997, 14279, 14695, 15406, plus the adjacent right-edge check at 15407) compare against
// innerWidth under mobile: true, where Chrome widens innerWidth to scrollWidth so overflow passes.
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

// 1. Live Chrome proof: with mobile: true, Chrome widens innerWidth to match scrollWidth.
const stub = await startStubApi(0, { history: true })
const chrome = await launchChrome('repro-mobile-overflow-')
const chromeProof: Record<string, unknown>[] = []
try {
  stub.setFlags(productionFlags)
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

  for (const metrics of [
    { width: 375, height: 812, deviceScaleFactor: 2 },
    { width: 320, height: 568, deviceScaleFactor: 2 },
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
    await send('Page.navigate', { url: `${stub.origin}/app/?window=last28` })
    for (let i = 0; i < 60; i++) {
      if (await evaluate(`document.querySelectorAll('.video-list-phone-row').length > 0`)) break
      await delay(100)
    }
    const read = (await evaluate(`(() => {
      const wide = document.createElement('div')
      wide.style.width = '600px'
      wide.style.height = '20px'
      document.querySelector('main').append(wide)
      const own = wide.getBoundingClientRect()
      return {
        askedWidth: ${metrics.width},
        innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        overflowAgainstInnerWidth: document.documentElement.scrollWidth > innerWidth + 1,
        overflowAgainstAskedWidth: document.documentElement.scrollWidth > ${metrics.width} + 1,
        ownRight: Math.round(own.right),
        ownInsideInnerWidth: own.right <= innerWidth,
        ownInsideAskedWidth: own.right <= ${metrics.width},
      }
    })()`)) as Record<string, unknown>
    chromeProof.push(read)
  }
  browser.close()
} finally {
  chrome.close()
  await stub.close()
}

for (const row of chromeProof) {
  console.log('Chrome mobile:true overflow proof:', JSON.stringify(row))
}

// 2. Check browser-walk.ts for any remaining scrollWidth > innerWidth + 1 or own.right <= innerWidth.
const lines = readFileSync(walkPath, 'utf8').split('\n')
const broken: string[] = []
for (let i = 0; i < lines.length; i++) {
  const line = lines[i] ?? ''
  if (
    line.includes('document.documentElement.scrollWidth > innerWidth + 1') ||
    line.includes('own.right <= innerWidth')
  ) {
    broken.push(`apps/site/test/screenshot/browser-walk.ts:${i + 1}: ${line.trim()}`)
  }
}

if (broken.length > 0) {
  console.error(`FAIL: ${broken.length} un-failable mobile:true width checks remain:`)
  for (const item of broken) console.error(`  ${item}`)
  process.exit(1)
}
console.log('PASS: no scrollWidth > innerWidth + 1 or own.right <= innerWidth checks remain.')
