// Adversarial probe (stillstats#636): the numbers table's width at 1280px and 1440px with every
// value column the summary can show, the revenue sources and the stored history among them, with and
// without the two average columns. Run `pnpm --filter @creator-analytics/web build` first (with the
// walk's environment), then: node docs/reviews/stillstats-636/repro/adversarial-table-width.ts
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'
import { appliedCopyOf } from '../../../../packages/api-types/src/index.ts'

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const stub = await startStubApi(0, { history: true })
stub.setFlags({
  release_average_viewed: true,
  release_phone_controls: true,
  release_phone_retention: true,
})
const profile = await mkdtemp(join(tmpdir(), 'adversarial-walk-'))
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
let failed = false
try {
  let url = ''
  for (let i = 0; i < 100 && !url; i++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) url = `ws://127.0.0.1:${port}${path}`
    } catch {}
    if (!url) await delay(100)
  }
  const socket = new WebSocket(url)
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))
  let id = 0
  const pending = new Map<number, (value: any) => void>()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id === undefined) return
    const resolve = pending.get(message.id)
    pending.delete(message.id)
    if (typeof resolve === 'function')
      resolve(message.error ? { error: message.error } : message.result)
  })
  const call = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<any>((resolve) => {
      id += 1
      pending.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
  const send = (method: string, params: object = {}) => call(method, params, sessionId)
  const put = (body: object) =>
    fetch(`${stub.origin}/api/me/preferences`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  for (const width of [1280, 1440]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    for (const sources of [false, true]) {
      for (const cards of ['engagedViews', 'averageViewDuration,averageViewPercentage']) {
        await put({ layout: appliedCopyOf('everything', new Set()), revenueSources: sources })
        await send('Page.navigate', { url: `${stub.origin}/app/?window=last28&card=${cards}` })
        let table: any = null
        for (let i = 0; i < 100; i++) {
          await delay(100)
          const { result } = await send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const box = document.querySelector('section.metric-charts .numbers-table')
              if (!box || !box.querySelector('tbody tr')) return null
              return {
                headings: [...box.querySelectorAll('thead tr:first-child th')].map((th) => th.textContent.replace(/[↑↓]/g, '').trim()),
                overflow: box.scrollWidth - box.clientWidth,
                page: document.documentElement.scrollWidth - innerWidth,
              }
            })()`,
          })
          if (result?.value) {
            table = result.value
            break
          }
        }
        const averages = cards !== 'engagedViews'
        const line = `${width}px sources=${sources} averages=${averages}: overflow=${table?.overflow} page=${table?.page} columns=${table?.headings?.length} ${JSON.stringify(table?.headings)}`
        console.log(line)
        if (!table || table.overflow > 0.5 || table.page > 0.5) failed = true
      }
    }
  }
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
console.log(failed ? 'BROKE: the table runs past its box' : 'HELD')
process.exit(failed ? 1 : 0)
