// Run from the repo root. It needs Google Chrome, at CHROME_PATH or in /Applications, as the
// browser walk does, and adds no dependency:
//
//   node docs/reviews/stillstats-278/repro/stored-history-sentence-cut-short.ts
//
// It builds the web app as the browser walk builds it, serves it from the walk's stub API with the
// paid sample channel and both card flags on, and reads the impressions and CTR cards' change line
// in headless Chrome on Last 28 days, in the Everything layout, at 1440x900 and 375x812, the two
// sizes Nick approves the summary at (stillstats#245).
//
// The stub's earlier part carries no `history` (apps/site/test/screenshot/stub-api.ts, `earlierOf`),
// which the API never answers for a summary that carries its own. So a proxy in front of the stub
// adds what the API answers for the sample: its history starts on 2026-09-26, the earlier range of
// Last 28 days ends before that day, and `earlierHistoryOf` answers `history_not_held` for a range
// the history lacks a day of. Nothing else of any answer changes.
//
// It applies the walk's own rule for a change line (browser-walk.ts, "the change line is one line
// at each comparing card's narrowest width"): a line wider than its card, which the stylesheet cuts
// short, fails. Exit 0 when every line holds its whole text, 1 when one is cut short.
import { spawn, spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { historyStartDay } from '../../../../apps/site/test/screenshot/sample-channel.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const env = { ...process.env }
delete env.VITE_OPENPANEL_API_URL
delete env.VITE_GLITCHTIP_DSN
const build = spawnSync('pnpm', ['--filter', '@creator-analytics/web', 'build'], {
  env,
  stdio: ['ignore', 'ignore', 'inherit'],
})
if (build.status !== 0) {
  console.error('The web app did not build')
  process.exit(2)
}

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_summary_rhythm: true, release_card_comparison: true })

const proxy = createServer(async (request, response) => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  const headers: Record<string, string> = {}
  for (const name of ['content-type', 'cookie', 'accept']) {
    const value = request.headers[name]
    if (typeof value === 'string') headers[name] = value
  }
  const answer = await fetch(`${stub.origin}${request.url}`, {
    method: request.method ?? 'GET',
    headers,
    ...(chunks.length > 0 ? { body: Buffer.concat(chunks) } : {}),
    redirect: 'manual',
  })
  let body = Buffer.from(await answer.arrayBuffer())
  const path = (request.url ?? '').split('?')[0] ?? ''
  if (request.method === 'GET' && /^\/api\/channels\/[^/]+\/summary$/.test(path) && answer.ok) {
    const summary = JSON.parse(body.toString('utf8'))
    if (summary.history && summary.earlier?.totals && summary.earlier.from < historyStartDay) {
      summary.earlier.totals.history = { refusal: 'history_not_held' }
      body = Buffer.from(JSON.stringify(summary))
    }
  }
  const answerHeaders: Record<string, string> = {}
  for (const name of ['content-type', 'set-cookie', 'cache-control', 'location']) {
    const value = answer.headers.get(name)
    if (value !== null) answerHeaders[name] = value
  }
  response.writeHead(answer.status, answerHeaders)
  response.end(body)
})
await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`

const profile = await mkdtemp(join(tmpdir(), 'stillstats-278-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function browserSocketUrl(): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Not written yet.
    }
    await delay(100)
  }
  throw new Error('Chrome did not open its DevTools port')
}

interface Line {
  type: string
  text: string
  spoken: string
  inside: number
  over: number
}

let cut = 0
try {
  const socket = new WebSocket(await browserSocketUrl())
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, (result: Record<string, unknown>) => void>()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (typeof message.id !== 'number') return
    if (message.error) throw new Error(JSON.stringify(message.error))
    const resolve = pending.get(message.id)
    pending.delete(message.id)
    if (typeof resolve === 'function') resolve(message.result)
  })
  const call = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((resolve) => {
      nextId += 1
      pending.set(nextId, resolve)
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
    })
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = (await call('Target.attachToTarget', { targetId, flatten: true })) as {
    sessionId: string
  }
  const send = (method: string, params?: object) => call(method, params, sessionId)
  await send('Page.enable')
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  for (const { width, height } of sizes) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.navigate', { url: `${origin}/app/?window=last28` })
    let lines: Line[] = []
    for (let attempt = 0; attempt < 150 && lines.length < 2; attempt++) {
      await delay(100)
      const { result } = (await send('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          await document.fonts.ready
          if (document.fonts.status !== 'loaded') return []
          return [...document.querySelectorAll(
            '.summary-grid > :is([data-card-type="impressions"], [data-card-type="ctr"]) .card-change',
          )]
            .filter((line) => line.textContent !== '')
            .map((line) => ({
              type: line.closest('[data-card-type]').dataset.cardType,
              text: line.querySelector('[aria-hidden="true"]')?.textContent ?? '',
              spoken: line.querySelector('.visually-hidden')?.textContent ?? '',
              inside: line.clientWidth,
              over: line.scrollWidth - line.clientWidth,
            }))
        })()`,
      })) as { result: { value: Line[] } }
      lines = result.value ?? []
    }
    if (lines.length < 2) {
      throw new Error(`At ${width}x${height} the impressions and CTR cards show no change line`)
    }
    for (const { type, text, inside, over } of lines) {
      if (over > 0) cut += 1
      console.log(
        `${over > 0 ? 'FAIL' : 'PASS'} ${width}x${height} ${type}: "${text}" needs ${inside + over}px of its line's ${inside}px${over > 0 ? `, so the stylesheet cuts ${over}px of it short` : ''}`,
      )
    }
  }
  socket.close()
} finally {
  chrome.kill()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  await new Promise((resolve) => proxy.close(resolve))
  await stub.close()
}
if (stub.unanswered.length > 0) {
  console.error(`The stub had no answer for:\n${stub.unanswered.join('\n')}`)
  process.exit(2)
}
process.exit(cut > 0 ? 1 : 0)
