// The harness of the adversarial pass's repros (pre-pr-review-1.md): the real web app, built as the
// browser walk builds it and served by the walk's stub API, behind a proxy that can change and hold
// the channel summary's answer, in headless Chrome over the DevTools protocol. SKIP_BUILD=1 reuses
// apps/web/dist. CHROME_PATH names another Chrome. APPEND_CSS names a stylesheet to append to the
// app's own, to try a fix before it is written.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const webContentRoot = fileURLToPath(
  new URL('../../../../apps/web/test/fixtures/', import.meta.url),
)
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** One grid child of the summary: its card's box on the page and each line's text and height. */
export interface CardBox {
  type: string
  left: number
  top: number
  height: number
  width: number
  /** The card's least height, as the browser computed it. */
  place: number
  lines: string[]
}

export interface LayoutCard {
  type: string
  width: number
}

type Answer = Record<string, unknown>

function build(): Promise<void> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    RELEASE_CONTENT_ROOT: webContentRoot,
    VITE_YOUTUBE_IFRAME_API_URL: '/sample/youtube-iframe-api.js',
  }
  delete env.VITE_OPENPANEL_API_URL
  delete env.VITE_GLITCHTIP_DSN
  return new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['--filter', '@creator-analytics/web', 'build'], {
      cwd: repositoryRoot,
      env,
      stdio: 'ignore',
    })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`the web build exited ${code}`)),
    )
  })
}

/** Starts the app with `release_summary_rhythm` on, on the paid sample channel. */
export async function start(flags: Record<string, boolean> = { release_summary_rhythm: true }) {
  if (!process.env.SKIP_BUILD) await build()
  const stub = await startStubApi(0, { history: true })
  stub.setFlags(flags)
  // A stylesheet appended to the app's own, to try a fix without an edit.
  const appended = process.env.APPEND_CSS ? await readFile(process.env.APPEND_CSS, 'utf8') : ''
  const state = {
    /** Changes the summary's answer before the app reads it. */
    transform: (body: Answer): Answer => body,
    gate: null as Promise<void> | null,
    release: () => {},
    held: 0,
  }
  const proxy = createServer(async (request, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const headers: Record<string, string> = {}
    for (const name of ['content-type', 'accept']) {
      const value = request.headers[name]
      if (typeof value === 'string') headers[name] = value
    }
    const path = request.url ?? '/'
    const answer = await fetch(`${stub.origin}${path}`, {
      method: request.method,
      headers,
      body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
    })
    let body = Buffer.from(await answer.arrayBuffer())
    if (/^\/api\/channels\/[^/]+\/summary/.test(path)) {
      if (answer.ok) {
        body = Buffer.from(JSON.stringify(state.transform(JSON.parse(body.toString()) as Answer)))
      }
      if (state.gate) {
        state.held += 1
        await state.gate
      }
    }
    if (appended && path.split('?')[0]?.endsWith('.css')) {
      body = Buffer.concat([body, Buffer.from(appended)])
    }
    const out: Record<string, string> = {}
    answer.headers.forEach((value, name) => {
      if (
        !['content-length', 'content-encoding', 'transfer-encoding', 'connection'].includes(name)
      ) {
        out[name] = value
      }
    })
    response.writeHead(answer.status, out)
    response.end(body)
  })
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(proxy.address() as { port: number }).port}`

  const profile = await mkdtemp(join(tmpdir(), 'adversarial-'))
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
  let socketUrl = ''
  for (let attempt = 0; attempt < 100 && !socketUrl; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) socketUrl = `ws://127.0.0.1:${port}${path}`
    } catch {
      // Not written yet.
    }
    if (!socketUrl) await delay(100)
  }
  if (!socketUrl) throw new Error('Chrome did not open its DevTools port')
  const socket = new WebSocket(socketUrl)
  await new Promise((resolve) => socket.addEventListener('open', resolve))
  let last = 0
  const pending = new Map<
    number,
    { resolve: (value: Answer) => void; reject: (error: Error) => void }
  >()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data)) as {
      id?: number
      result?: Answer
      error?: { message: string }
    }
    const waiting = message.id === undefined ? undefined : pending.get(message.id)
    if (!waiting || message.id === undefined) return
    pending.delete(message.id)
    if (message.error) waiting.reject(new Error(message.error.message))
    else waiting.resolve(message.result ?? {})
  })
  const raw = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Answer>((resolve, reject) => {
      last += 1
      pending.set(last, { resolve, reject })
      socket.send(JSON.stringify({ id: last, method, params, sessionId }))
    })
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true })
  const send = (method: string, params: object = {}) => raw(method, params, sessionId as string)
  await send('Page.enable')
  await send('Runtime.enable')
  const evaluate = async <Value>(expression: string): Promise<Value> => {
    const answer = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (answer.exceptionDetails) {
      throw new Error(JSON.stringify(answer.exceptionDetails).slice(0, 600))
    }
    return (answer.result as { value: Value }).value
  }
  const waitFor = async (expression: string, what: string, ms = 15000) => {
    for (let waited = 0; waited < ms; waited += 100) {
      if (await evaluate<boolean>(expression)) return
      await delay(100)
    }
    throw new Error(`timed out waiting for ${what}`)
  }
  const preferences = async (method: string, body?: object) => {
    const answer = await fetch(`${stub.origin}/api/me/preferences`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!answer.ok) throw new Error(`preferences ${method} answered ${answer.status}`)
    return method === 'GET' ? ((await answer.json()) as Answer) : {}
  }
  return {
    stub,
    origin,
    state,
    send,
    evaluate,
    waitFor,
    preferences,
    /** Sets the window's size. */
    size: (width: number, height = 900, deviceScaleFactor = 1) =>
      send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor,
        mobile: false,
      }),
    /** Holds every summary read from now on, until `state.release()`. */
    hold() {
      state.held = 0
      state.gate = new Promise<void>((resolve) => {
        state.release = () => {
          state.gate = null
          resolve()
        }
      })
    },
    /**
     * Saves the built-in Everything layout as the creator's own with its metric cards and the
     * Subscribers card `width` columns wide, in `order` when given, and "Get more views" left out,
     * as its own wrap predates this branch. Null restores the stub's own Everything.
     */
    async setLayout(width: number | null, order?: string[]) {
      await preferences('DELETE')
      if (width === null) return
      const saved = await preferences('GET')
      const layout = (saved.preferences as Answer | undefined)?.layout ?? saved.layout
      const { from: _from, ...everything } = layout as { from?: unknown; cards: LayoutCard[] }
      const sections = ['charts', 'numbersTable']
      const sharers = everything.cards.filter(
        ({ type }) => type !== 'getMoreViews' && !sections.includes(type),
      )
      const ordered = order
        ? order.map((type) => {
            const card = sharers.find((each) => each.type === type)
            if (!card) throw new Error(`no ${type} card in Everything`)
            return card
          })
        : sharers
      const cards = [
        ...ordered.map((card) => ({ ...card, width })),
        ...everything.cards.filter(({ type }) => sections.includes(type)),
      ]
      await preferences('PUT', { layout: { ...everything, cards } })
    },
    async close() {
      state.release()
      socket.close()
      chrome.kill()
      proxy.close()
      await stub.close()
      await delay(300)
      await rm(profile, { recursive: true, force: true })
    },
  }
}

export type App = Awaited<ReturnType<typeof start>>

/**
 * The summary grid's cards as an expression, the placeholder's or the landed grid's, after two
 * frames: each card as the browser walk reads it, with its least height and each line's text and
 * height, and the charts' top as the last entry.
 */
export const boxesOf = (placeholder: boolean) => `(async () => {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const grid = [...document.querySelectorAll('.summary-grid')].find((each) => (each.closest('.placeholders') !== null) === ${placeholder})
  if (!grid) return null
  const round = (value) => Math.round(value * 100) / 100
  return [...grid.children].filter((child) => child.dataset.cardType).map((child) => {
    const type = child.dataset.cardType
    const card = ['charts', 'numbersTable'].includes(type) ? child : child.querySelector('.card, .short-card, .placeholder-card, .placeholder-short-card') ?? child
    const box = card.getBoundingClientRect()
    const lines = [...card.querySelectorAll(':scope > dt, :scope > dd')].map((line) => line.textContent + ' [' + round(line.getBoundingClientRect().height) + ']')
    return { type, left: round(box.left), top: round(box.top + scrollY), height: round(box.height), width: round(child.getBoundingClientRect().width), place: round(parseFloat(getComputedStyle(card).minHeight) || 0), lines }
  })
})()`

/** Loads the summary with its read held and waits for the placeholder. */
export async function holdAt(app: App, width: number, deviceScaleFactor = 1): Promise<void> {
  await app.size(width, 900, deviceScaleFactor)
  app.hold()
  await app.send('Page.navigate', { url: `${app.origin}/app/` })
  await app.waitFor(
    `document.querySelector('.placeholders .summary-grid > [data-card-type]') !== null`,
    'the summary placeholder',
  )
  for (let attempt = 0; attempt < 100 && app.state.held === 0; attempt++) await delay(50)
  if (app.state.held === 0) throw new Error('the summary read was never held')
  await app.evaluate('document.fonts.ready.then(() => true)')
  await delay(800)
}

/** Lets the held read go and waits for the landed grid and its fonts. */
export async function land(app: App): Promise<void> {
  app.state.release()
  await app.waitFor(
    `[...document.querySelectorAll('.summary-grid')].some((each) => each.closest('.placeholders') === null)`,
    'the landed summary',
  )
  await app.evaluate('document.fonts.ready.then(() => true)')
  await delay(2000)
}

/**
 * How the landed cards differ from the placeholder's, one line each, by the browser walk's own
 * rule: a card's left edge, top and height, and the charts' top, each within 0.5px.
 */
export function movesOf(place: CardBox[], landed: CardBox[]): string[] {
  const typesOf = (boxes: CardBox[]) => boxes.map(({ type }) => type).join(', ')
  if (typesOf(place) !== typesOf(landed)) {
    return [`the placeholder holds ${typesOf(place)} where ${typesOf(landed)} land`]
  }
  return place.flatMap((held, index) => {
    const card = landed[index] as CardBox
    if (held.type === 'numbersTable') return []
    const keys = held.type === 'charts' ? (['top'] as const) : (['left', 'top', 'height'] as const)
    return keys
      .filter((key) => Math.abs(held[key] - card[key]) > 0.5)
      .map((key) => `${held.type}'s ${key} is ${held[key]}px held and ${card[key]}px landed`)
  })
}
