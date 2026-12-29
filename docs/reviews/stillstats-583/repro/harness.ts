// The adversarial pass's harness for stillstats#583: the browser walk's stub with its sample channel,
// the web app's existing build (`pnpm --filter @creator-analytics/web build`) and headless Chrome
// over the DevTools protocol. Every expression it runs in Chrome is a fixed string.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../../../../', import.meta.url))
const { startStubApi } = await import(join(repo, 'apps/site/test/screenshot/stub-api.ts'))

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const phoneFlags = { release_date_range_picker: true, release_phone_controls: true }

/** The landed channel summary: its charts card's first plot is in and no region is busy. */
export const landedCheck = `(() => {
  const grid = [...document.querySelectorAll('.summary-grid')].find((each) => !each.closest('.placeholders'))
  const plot = grid?.querySelector('[data-card-type="charts"] .metric-chart .chart')
  return !!plot && !document.querySelector('[aria-busy="true"]') && !!document.querySelector('main h1')
})()`

export async function openBrowser() {
  const stub = await startStubApi(0, { history: true })
  const profile = await mkdtemp(join(tmpdir(), 'stillstats-583-repro-'))
  const chrome = spawn(
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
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
  let port = ''
  for (let attempt = 0; attempt < 100 && !port; attempt++) {
    try {
      port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0] ?? ''
    } catch {}
    if (!port) await delay(100)
  }
  const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
    type: string
    webSocketDebuggerUrl: string
  }[]
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error('Chrome opened no page')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  const paused: string[] = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.method === 'Fetch.requestPaused' && typeof message.params?.requestId === 'string')
      paused.push(message.params.requestId)
  })
  let nextId = 0
  const send = <T = unknown>(method: string, params: object = {}): Promise<T> => {
    nextId += 1
    const id = nextId
    return new Promise((resolve, reject) => {
      const onMessage = ({ data }: MessageEvent) => {
        const message = JSON.parse(String(data))
        if (message.id !== id) return
        socket.removeEventListener('message', onMessage)
        if (message.error) reject(new Error(JSON.stringify(message.error)))
        else resolve(message.result)
      }
      socket.addEventListener('message', onMessage)
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  const evaluate = async <T = unknown>(expression: string) => {
    const result = await send<{ exceptionDetails?: unknown; result: { value: T } }>(
      'Runtime.evaluate',
      {
        expression,
        returnByValue: true,
        awaitPromise: true,
      },
    )
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const waitFor = async (expression: string, what: string) => {
    for (let attempt = 0; attempt < 150; attempt++) {
      if ((await evaluate(expression)) === true) return
      await delay(100)
    }
    throw new Error(`timed out waiting for ${what}`)
  }
  const preferences = async (method: 'PUT' | 'DELETE', body?: object) => {
    const response = await fetch(`${stub.origin}/api/me/preferences`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!response.ok) throw new Error(`${method} /api/me/preferences answered ${response.status}`)
  }
  const continuePaused = async () => {
    while (paused.length > 0) await send('Fetch.continueRequest', { requestId: paused.shift() })
  }
  await send('Page.enable')
  await send('Runtime.enable')
  stub.setFlags(phoneFlags)
  const close = async () => {
    socket.close()
    const exited = new Promise((resolve) => chrome.once('exit', resolve))
    chrome.kill()
    await exited
    await stub.close()
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
  return { stub, send, evaluate, waitFor, preferences, paused, continuePaused, close }
}
