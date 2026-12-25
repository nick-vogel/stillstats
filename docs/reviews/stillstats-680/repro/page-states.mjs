// Prints the revenue consent screen opened from the Year report, and measures how far the page moves
// when a year lands on a phone. Build the web app first, then from the repo root:
//   pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-680/repro/page-states.mjs consent|shift
// Exits 1 while the finding stands. Needs Chrome (CHROME_PATH names another one).
import { spawn } from 'node:child_process'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'repro-680-'))
const chrome = spawn(
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
process.on('exit', () => chrome.kill())
let url
for (let i = 0; i < 150 && !url; i++) {
  await delay(100)
  const [port, path] = (
    await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')
  ).split('\n')
  if (path) url = `ws://127.0.0.1:${port}${path}`
}
const socket = new WebSocket(url)
await new Promise((resolve) => socket.addEventListener('open', resolve))
let id = 0
const pending = new Map()
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  const settle = pending.get(message.id)
  if (typeof settle === 'function') settle(message.result ?? Promise.reject(new Error(data)))
})
const call = (method, params = {}, sessionId) =>
  new Promise((resolve) => {
    id += 1
    pending.set(id, resolve)
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })
const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
const send = (method, params) => call(method, params, sessionId)
await send('Page.enable')
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
    .value
const waitFor = async (expression) => {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(`!!(${expression})`)) return
    await delay(100)
  }
  throw new Error(`Never true: ${expression}`)
}
const open = async (width, query = '') => {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await send('Page.navigate', { url: `${stub.origin}/app/year-report${query}` })
}
const card = `document.querySelector('.year-cards > .card')`
stub.setFlags({ release_year_report: true, release_phone_controls: true })
let stands = false

if (process.argv[2] === 'consent') {
  stub.setRevenueConsented(false)
  stub.setYearReportChoice([
    'estimatedRevenue',
    'engagedViews',
    'estimatedMinutesWatched',
    'views',
    'likes',
    'comments',
  ])
  await open(1280)
  await waitFor(card)
  await evaluate(`document.querySelector('.year-report .card-message .button').click()`)
  await waitFor(`document.querySelector('.consent')`)
  await send('Emulation.setEmulatedMedia', { media: 'print' })
  const size = await evaluate(`getComputedStyle(document.documentElement).fontSize`)
  console.log(`The consent screen prints at a ${size} root, 16px on every other screen`)
  stands = size !== '16px'
} else {
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `const real = fetch
      globalThis.fetch = (at, options) => /year-report(\\?|$)/.test(String(at.url ?? at))
        ? new Promise((resolve) => { globalThis.letGo = () => resolve(real(at, options)) })
        : real(at, options)`,
  })
  const below = `(() => {
    const top = (selector) => document.querySelector(selector).getBoundingClientRect().top
    return top('.year-head > p:not(.year-print-only), .placeholder-year-compared') - top('.year-title')
  })()`
  for (const query of ['', '?year=2025']) {
    for (const width of [320, 360, 375, 390, 412]) {
      await open(width, query)
      await waitFor(`globalThis.letGo && document.querySelector('.placeholder-year-heading')`)
      await evaluate('document.fonts.ready.then(() => 1)')
      await delay(200)
      const held = await evaluate(below)
      await evaluate('letGo()')
      await waitFor(card)
      await delay(200)
      const moved = (await evaluate(below)) - held
      console.log(
        `${width}px, ${query || 'the running year'}: the line under the heading moves ${moved.toFixed(1)}px`,
      )
      if (Math.abs(moved) > 1) stands = true
    }
  }
}
socket.close()
await stub.close()
process.exit(stands ? 1 : 0)
