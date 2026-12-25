// Two ticks inside one round trip, then a reload, in headless Chrome against the stub API.
// Needs a web build of the branch: pnpm --filter @creator-analytics/web build
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_year_report: true })
stub.setYearReportChoice(['likes'])
const profile = await mkdtemp(join(tmpdir(), 'reload-tick-'))
const chrome = spawn(
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' },
)
let port = ''
while (!port) {
  await delay(100)
  port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')
}
const [debugPort, path] = port.trim().split('\n')
const socket = new WebSocket(`ws://127.0.0.1:${debugPort}${path}`)
await new Promise((resolve) => socket.addEventListener('open', resolve))
let lastId = 0
// biome-ignore lint/suspicious/noExplicitAny: DevTools answers, read by hand.
type Answer = any
function call(method: string, params: object = {}, sessionId?: string): Promise<Answer> {
  const id = ++lastId
  return new Promise((resolve) => {
    const read = ({ data }: MessageEvent) => {
      const message = JSON.parse(String(data))
      if (message.id !== id) return
      socket.removeEventListener('message', read)
      resolve(message.result)
    }
    socket.addEventListener('message', read)
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })
}
const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
const evaluate = async (expression: string) =>
  (await call('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value
const labels = `[...document.querySelectorAll('.year-cards > .card dt')].map((e) => e.textContent).join()`
async function load() {
  await call('Page.navigate', { url: `${stub.origin}/app/year-report` }, sessionId)
  await delay(300)
  for (let tries = 0; tries < 80 && !(await evaluate(labels)); tries++) await delay(100)
}
await call('Page.enable', {}, sessionId)
// The server takes each save at once; its answer is 1.5 seconds on the way back.
await call(
  'Page.addScriptToEvaluateOnNewDocument',
  {
    source: `const real = window.fetch.bind(window)
      window.fetch = async (input, init) => {
        const answer = await real(input, init)
        if (init?.method === 'PUT') await new Promise((resolve) => setTimeout(resolve, 1500))
        return answer
      }`,
  },
  sessionId,
)
await load()
await evaluate(`document.querySelector('[data-slot="year-metrics-trigger"]').click()`)
await delay(500)
for (const name of ['Views', 'Shares']) {
  await evaluate(
    `[...document.querySelectorAll('[role=dialog] input')].find((i) => i.labels[0].textContent === '${name}').click()`,
  )
  await delay(100)
}
const shown = await evaluate(labels)
await load()
const kept = await evaluate(labels)
socket.close()
chrome.kill()
await stub.close()
await delay(500)
await rm(profile, { recursive: true, force: true })
console.log(`on screen before the reload: ${shown}\nafter the reload: ${kept}`)
if (shown !== kept) {
  console.error('BROKE: the reload lost a tick')
  process.exit(1)
}
console.log('HELD')
process.exit(0)
