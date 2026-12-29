// Run from the repo root after building the web app. Only the sample API answers requests.
// The stub serves a partial first response with a successful status and a JavaScript MIME type.
// This exercises a parse failure. A transport failure such as a 404 takes a different path.
import assert from 'node:assert/strict'
import { connect, delay } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const stub = await startStubApi(0, { history: true })
const chrome = await launchChrome('screen-retry-')
try {
  const browser = await connect(await browserSocketUrl(chrome.profile))
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => browser.send(method, params, sessionId)
  const read = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
    })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description)
    return result.value
  }
  let documents = 0
  let attempts = 0
  let videoPending = false
  let failed
  async function intercept({ requestId, request: { url }, resourceType }) {
    if (!url.startsWith(`${stub.origin}/`)) {
      return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    }
    if (resourceType === 'Document') documents++
    if (url.includes('/VideoDetail-') && documents === 1) {
      videoPending = true
      return
    }
    if (url.includes('/Audience-') && ++attempts === 1) {
      const response = await fetch(url)
      assert.equal(response.status, 200)
      const script = await response.text()
      const end = script.indexOf('{')
      assert.ok(end >= 0)
      return send('Fetch.fulfillRequest', {
        requestId,
        responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }],
        body: Buffer.from(script.slice(0, end + 1)).toString('base64'),
      })
    }
    return send('Fetch.continueRequest', { requestId })
  }
  browser.listen((event) => {
    if (event.sessionId === sessionId && event.method === 'Fetch.requestPaused') {
      intercept(event.params).catch((error) => {
        failed = error
      })
    }
  })
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.reasons = []
      window.events = []
      addEventListener('vite:preloadError', ({payload}) => {
        events.push([payload.name, reasons.includes(payload)])
        reasons.push(payload)
      })`,
  })
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
  await send('Page.navigate', { url: `${stub.origin}/app/` })
  for (let i = 0; i < 200 && !(videoPending && (await read('window.events?.length'))); i++) {
    if (failed) throw failed
    await delay(50)
  }
  await delay(100)
  assert.ok(videoPending)
  assert.equal(documents, 1)
  assert.deepEqual(await read('window.events'), [['SyntaxError', false]])
  assert.equal(await read("!!document.querySelector('.chunk-error')"), false)
  await read('document.querySelector(\'a[href*="/app/audience"]\').click()')
  for (let i = 0; i < 100 && documents === 1; i++) {
    if (failed) throw failed
    await delay(50)
  }
  const state = await read(`({
    events: window.events,
    path: location.pathname,
    alert: !!document.querySelector('.chunk-error'),
    guard: !!sessionStorage.getItem('stillstats:chunk-reload')
  })`)
  console.log({ documents, attempts, ...state })
  assert.equal(documents, 2, 'A failed click should reload once while Video Detail is pending')
  for (let i = 0; i < 100; i++) {
    if (await read("document.querySelector('h1')?.textContent === 'Audience'")) break
    await delay(50)
  }
  assert.equal(await read("document.querySelector('h1')?.textContent"), 'Audience')
  assert.equal(documents, 2)
  browser.close()
} finally {
  chrome.close()
  await stub.close()
}
