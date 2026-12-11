// Repro for stillstats#384 adversarial finding 1:
// On a custom layout that shows Engaged views without Average view duration, the launch chart's
// hover card hangs below `.chart-plot` (`top: calc(100% + 0.25rem) !important`) into
// `.video-list-scroll`. Because `.chart-plot` now has `z-index: 0` and precedes `.video-list-scroll`
// (`z-index: 0`), the video list table's opaque header paints over the bottom of the hover card.
//
// Run from the repository root (after `pnpm --filter @creator-analytics/web build`):
//   node docs/reviews/stillstats-384/repro/launch-chart-covered-by-video-list.ts
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { screenLanded } from '../../../../apps/site/test/screenshot/screen-ready.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function browserSocketUrl(profile: string): Promise<string> {
  for (let i = 0; i < 100; i++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {}
    await delay(100)
  }
  throw new Error('Chrome did not open its DevTools port')
}

async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
    }
  })
  return {
    send: (method: string, params: object = {}, sessionId?: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        nextId += 1
        pending.set(nextId, { resolve: resolve as (v: unknown) => void, reject })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      }),
    close: () => socket.close(),
  }
}

const stub = await startStubApi(0, { paid: true, history: true })
const profile = await mkdtemp(join(tmpdir(), 'repro-384-launch-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

try {
  const cdp = await connect(await browserSocketUrl(profile))
  const { targetId } = (await cdp.send('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })) as {
    sessionId: string
  }
  const send = (method: string, params: object = {}) => cdp.send(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')

  const evalVal = async <T = unknown>(expression: string): Promise<T> => {
    const res = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { exceptionDetails?: unknown; result?: { value: T } }
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails))
    return res.result?.value as T
  }

  const clickAt = async (x: number, y: number) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
  }

  const clickButton = async (text: string, rootSel = 'document') => {
    const pt = await evalVal<{ x: number; y: number } | null>(`(() => {
      const root = ${rootSel === 'document' ? 'document' : `document.querySelector(${JSON.stringify(rootSel)})`}
      const b = [...root.querySelectorAll('button')].find((e) => e.textContent?.trim() === ${JSON.stringify(text)})
      if (!b) return null
      b.scrollIntoView({ block: 'center' })
      const r = b.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })()`)
    if (!pt) throw new Error(`Button not found: ${text}`)
    await clickAt(pt.x, pt.y)
    await delay(120)
  }

  const go = async (path: string) => {
    await send('Page.navigate', { url: `${stub.origin}${path}` })
    for (let i = 0; i < 60; i++) {
      const ok = await evalVal<boolean>(
        `(async () => document.readyState === 'complete' && (${screenLanded})(document))()`,
      )
      if (ok) {
        await delay(150)
        return
      }
      await delay(100)
    }
    throw new Error(`Page never settled: ${path}`)
  }

  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await go('/app/')

  // Create a real custom layout keeping Engaged views (so LaunchChart renders) and dropping
  // Average view duration / extra cards (so averageViewedNote is not shown above the table).
  await clickButton('Layout')
  await clickButton('Edit layout', '[role="dialog"]')
  while (true) {
    const remove = await evalVal<{ x: number; y: number } | null>(`(() => {
      const btns = [...document.querySelectorAll('.summary-grid-remove')]
      const target = btns.find((b) => !/engaged views/i.test(b.getAttribute('aria-label') || ''))
      if (!target) return null
      target.scrollIntoView({ block: 'center' })
      const r = target.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })()`)
    if (!remove) break
    await clickAt(remove.x, remove.y)
    await delay(60)
  }
  await clickButton('Done')
  await delay(150)

  await go('/app/?window=first7')
  const plotBox = await evalVal<{
    left: number
    top: number
    width: number
    height: number
  }>(`(() => {
    const p = document.querySelector('.launch-chart .cursor-plot')
    const r = p.getBoundingClientRect()
    return { left: r.left, top: r.top, width: r.width, height: r.height }
  })()`)
  await send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: plotBox.left + plotBox.width * 0.5,
    y: plotBox.top + plotBox.height * 0.5,
  })
  await delay(200)

  const report = await evalVal<{
    tipBottom: number
    listTop: number
    overlapPx: number
    coveredInList: number
    firstCover: { x: number; y: number; tag: string; text: string } | null
  }>(`(() => {
    const tip = document.querySelector('.launch-chart .ts-chart-tooltip')
    const list = document.querySelector('.video-list-scroll')
    const tr = tip.getBoundingClientRect()
    const lr = list.getBoundingClientRect()
    const all = [tip, ...tip.querySelectorAll('*')]
    for (const el of all) el.style.pointerEvents = 'auto'
    let coveredInList = 0
    let firstCover = null
    for (let x = tr.left + 4; x < tr.right - 4; x += 4) {
      for (let y = tr.top + 4; y < tr.bottom - 4; y += 4) {
        if (y < 0 || y >= window.innerHeight) continue
        const hit = document.elementFromPoint(x, y)
        if (!tip.contains(hit) && list.contains(hit)) {
          coveredInList++
          if (!firstCover) {
            firstCover = {
              x: Math.round(x),
              y: Math.round(y),
              tag: String(hit?.tagName),
              text: (hit?.textContent ?? '').trim().slice(0, 40),
            }
          }
        }
      }
    }
    for (const el of all) el.style.pointerEvents = ''
    return {
      tipBottom: Math.round(tr.bottom),
      listTop: Math.round(lr.top),
      overlapPx: Math.round(tr.bottom - lr.top),
      coveredInList,
      firstCover,
    }
  })()`)

  console.log(JSON.stringify(report))
  cdp.close()
  if (report.coveredInList > 0) {
    console.error(
      `FAIL: .video-list-scroll paints over .launch-chart .ts-chart-tooltip at ${report.coveredInList} points (first: ${JSON.stringify(report.firstCover)})`,
    )
    process.exitCode = 1
  }
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
