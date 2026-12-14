// A headless Chrome on the walk's stub API (apps/site/test/screenshot/stub-api.ts), with both card
// flags on and the summary's answer open to a change before the page gets it. It reads the built
// web app in apps/web/dist, so build first: pnpm --filter @creator-analytics/web build
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Message = {
  id?: number
  method?: string
  params?: Record<string, unknown>
  sessionId?: string
  result?: object
  error?: object
}
export type Summary = Record<string, any>
export interface CardBox {
  type: string
  left: number
  top: number
  height: number
  inside: number
  change: null | { text: string; height: number; over: number }
}
export interface Page {
  stub: Awaited<ReturnType<typeof startStubApi>>
  size(width: number): Promise<void>
  locale(locale: string): Promise<void>
  /** Changes each summary answer before the page gets it, from now on. */
  mutate(change: ((body: Summary) => void) | null): void
  preferences(method: string, body?: object): Promise<any>
  /** Loads `path` and answers the landed cards. */
  landed(path: string): Promise<CardBox[]>
  /** Loads `path` with the summary held, and answers the placeholder's cards, then the landed. */
  landing(path: string): Promise<{ held: CardBox[]; landed: CardBox[]; moved: string[] }>
  evaluate(expression: string): Promise<any>
}

const boxes = (root: string) => `(() => {
  const grid = ${root}
  if (!grid) return null
  return [...grid.querySelectorAll(':scope > [data-card-type]')].map((card) => {
    const box = card.getBoundingClientRect()
    const line = card.querySelector('.card-change')
    const inner = card.querySelector('.card')
    const style = inner ? getComputedStyle(inner) : null
    return {
      type: card.dataset.cardType,
      left: box.left, top: box.top + scrollY, height: box.height,
      inside: inner ? inner.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) : 0,
      change: line ? {
        text: line.querySelector('[aria-hidden="true"]')?.textContent ?? '',
        height: line.getBoundingClientRect().height,
        over: line.scrollWidth - line.clientWidth,
      } : null,
    }
  })
})()`
const landedGrid = `[...document.querySelectorAll('.summary-grid')].find((each) => each.closest('.placeholders') === null)`
const heldGrid = `document.querySelector('.placeholders .summary-grid')`

export async function withPage(run: (page: Page) => Promise<void>): Promise<void> {
  const stub = await startStubApi(0, { history: true })
  stub.setFlags({ release_summary_rhythm: true, release_card_comparison: true })
  const profile = await mkdtemp(join(tmpdir(), 'break-277-'))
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
  try {
    let url = ''
    for (let attempt = 0; attempt < 100 && !url; attempt++) {
      try {
        const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(
          '\n',
        )
        if (port && path) url = `ws://127.0.0.1:${port}${path}`
      } catch {}
      if (!url) await delay(100)
    }
    const socket = new WebSocket(url)
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', reject, { once: true })
    })
    let nextId = 0
    const pending = new Map<number, { resolve(value: any): void; reject(error: Error): void }>()
    const listeners: ((message: Message) => void)[] = []
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(String(data)) as Message
      if (message.id !== undefined) {
        const call = pending.get(message.id)
        pending.delete(message.id)
        if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
        else call?.resolve(message.result)
        return
      }
      for (const listener of listeners) listener(message)
    })
    const call = (method: string, params: object = {}, sessionId?: string) =>
      new Promise<any>((resolve, reject) => {
        nextId += 1
        pending.set(nextId, { resolve, reject })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      })
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
    const send = (method: string, params?: object) => call(method, params, sessionId)
    await send('Page.enable')
    await send('Runtime.enable')

    let change: ((body: Summary) => void) | null = null
    let hold: Promise<void> | null = null
    let paused = 0
    listeners.push(({ method, params }) => {
      if (method !== 'Fetch.requestPaused' || !params) return
      const { requestId, request } = params as { requestId: string; request: { url: string } }
      paused += 1
      void (async () => {
        const answer = await fetch(request.url)
        const body = (await answer.json()) as Summary
        if (answer.ok) change?.(body)
        if (hold) await hold
        await send('Fetch.fulfillRequest', {
          requestId,
          responseCode: answer.status,
          responseHeaders: [{ name: 'content-type', value: 'application/json' }],
          body: Buffer.from(JSON.stringify(body)).toString('base64'),
        })
      })()
    })
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/summary*' }] })

    const evaluate = async (expression: string) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      })
      if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails))
      return result.value
    }
    const until = async (expression: string, what: string) => {
      for (let attempt = 0; attempt < 150; attempt++) {
        if ((await evaluate(expression)) === true) return
        await delay(100)
      }
      throw new Error(what)
    }
    const fonts = `document.fonts.status === 'loaded'`
    const settled = async (root: string): Promise<CardBox[]> => {
      let last = ''
      for (let attempt = 0; attempt < 100; attempt++) {
        await delay(150)
        const now = JSON.stringify(await evaluate(boxes(root)))
        if (now === last && now !== 'null') return JSON.parse(now) as CardBox[]
        last = now
      }
      throw new Error('The grid never settled')
    }
    const page: Page = {
      stub,
      size: (width) =>
        send('Emulation.setDeviceMetricsOverride', {
          width,
          height: 900,
          deviceScaleFactor: 1,
          mobile: false,
        }),
      locale: (locale) => send('Emulation.setLocaleOverride', { locale }),
      mutate: (next) => {
        change = next
      },
      preferences: (method, body) =>
        evaluate(
          `fetch('/api/me/preferences', { method: ${JSON.stringify(method)}, headers: { 'content-type': 'application/json' }, ${body ? `body: ${JSON.stringify(JSON.stringify(body))},` : ''} }).then((response) => response.json())`,
        ),
      landed: async (path) => {
        await send('Page.navigate', { url: `${stub.origin}${path}` })
        await until(
          `(${landedGrid})?.querySelector('.card-number') != null && ${fonts}`,
          `${path} never landed`,
        )
        return settled(landedGrid)
      },
      landing: async (path) => {
        let release = () => {}
        hold = new Promise((resolve) => {
          release = resolve
        })
        const before = paused
        try {
          await send('Page.navigate', { url: `${stub.origin}${path}` })
          await until(
            `${heldGrid}?.querySelector('[data-card-type="numbersTable"]') != null && ${fonts}`,
            `${path} drew no placeholder`,
          )
          for (let attempt = 0; attempt < 100 && paused === before; attempt++) await delay(100)
          if (paused === before) throw new Error('The summary read was never held')
          const held = await settled(heldGrid)
          release()
          hold = null
          await until(
            `(${landedGrid})?.querySelector('.card-number') != null`,
            `${path} never landed`,
          )
          let landed: CardBox[] = []
          let moved: string[] = []
          for (let attempt = 0; attempt < 40; attempt++) {
            landed = await settled(landedGrid)
            moved = held.flatMap((place) => {
              if (place.type === 'numbersTable') return []
              const card = landed.find((each) => each.type === place.type)
              if (!card) return [`${place.type} did not land`]
              const sized = place.type !== 'charts' && place.type !== 'numbersTable'
              const off = [
                Math.abs(card.left - place.left) > 0.5 ? `left ${place.left} to ${card.left}` : '',
                Math.abs(card.top - place.top) > 0.5 ? `top ${place.top} to ${card.top}` : '',
                sized && Math.abs(card.height - place.height) > 0.5
                  ? `height ${place.height} to ${card.height}`
                  : '',
              ].filter(Boolean)
              return off.length > 0 ? [`${place.type}: ${off.join(', ')}`] : []
            })
            if (moved.length === 0) break
            await delay(250)
          }
          return { held, landed, moved }
        } finally {
          release()
          hold = null
        }
      },
      evaluate,
    }
    await send('Page.navigate', { url: `${stub.origin}/app/` })
    await until(`(${landedGrid})?.querySelector('.card-number') != null`, 'The app never landed')
    await run(page)
    socket.close()
  } finally {
    chrome.kill()
    await stub.close()
    await delay(300)
    await rm(profile, { recursive: true, force: true }).catch(() => {})
  }
}

/** The stored layout with each comparing card `columns` wide. */
export async function comparingCardsAt(page: Page, columns: number): Promise<void> {
  const comparing = ['engagedViews', 'watchTime', 'revenue', 'views', 'subscribersGained']
  await page.preferences('DELETE')
  const { layout } = (await page.preferences('GET')) as {
    layout: { cards: { type: string; width: number }[] }
  }
  layout.cards = layout.cards.map((card) =>
    comparing.includes(card.type) ? { ...card, width: columns } : card,
  )
  await page.preferences('PUT', { layout })
}
