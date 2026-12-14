// Repro for stillstats#384 adversarial finding 2:
// `usePopupLayer` captures `controlsBarBottom()` once on mount via `useState(...)`. When a page
// tooltip (default `side="top"`) opens while `.controls-bar` is one row tall (94px at 1440px),
// and the viewport narrows so `.controls-bar` wraps taller (179px at 600px), `collisionPadding.top`
// stays frozen at 99px. Scrolling the focused upload marker to 2px below the stuck bar leaves the
// tooltip on `side="top"`, completely hidden behind the opaque controls bar instead of flipping
// below its button.
//
// Run from the repository root (after `pnpm --filter @creator-analytics/web build`):
//   node docs/reviews/stillstats-384/repro/resize-hides-open-marker-tooltip.ts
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
stub.setFlags({
  release_summary_rhythm: true,
  release_card_comparison: true,
  release_chart_grouping: true,
})
const profile = await mkdtemp(join(tmpdir(), 'repro-384-resize-'))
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

  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await send('Page.navigate', { url: `${stub.origin}/app/` })
  for (let i = 0; i < 60; i++) {
    const ok = await evalVal<boolean>(
      `(async () => document.readyState === 'complete' && (${screenLanded})(document))()`,
    )
    if (ok) break
    await delay(100)
  }
  await delay(150)

  // Open an upload marker's tooltip while the controls bar is 94px tall.
  await evalVal(`(() => {
    const m = document.querySelector('.upload-markers:not(.upload-markers-mirror) .upload-marker')
    m.scrollIntoView({ block: 'center' })
    m.focus({ preventScroll: true })
  })()`)
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'ArrowRight',
    windowsVirtualKeyCode: 39,
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'ArrowRight',
    windowsVirtualKeyCode: 39,
  })
  await delay(150)

  const before = await evalVal<{ hasTip: boolean; barHeight: number }>(`(() => {
    const tip = document.querySelector('[data-slot="tooltip-content"]')
    const bar = document.querySelector('.controls-bar')
    return { hasTip: !!tip, barHeight: Math.round(bar.getBoundingClientRect().height) }
  })()`)
  if (!before.hasTip) throw new Error('Tooltip did not open at 1440px')

  // Narrow the viewport so the controls bar wraps taller (179px) while the tooltip stays open.
  await send('Emulation.setDeviceMetricsOverride', {
    width: 600,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await delay(150)

  const after = await evalVal<{
    closed: boolean
    side: string | null
    barBottom: number
    markerTop: number
    tipTop: number
    tipBottom: number
    tipHiddenBehindBar: boolean
  }>(`(async () => {
    const m = document.activeElement
    const bar = document.querySelector('.controls-bar')
    const barH = bar.getBoundingClientRect().height
    const mTop = m.getBoundingClientRect().top
    window.scrollTo({ top: window.scrollY + mTop - barH - 2, behavior: 'instant' })
    await new Promise((r) => setTimeout(r, 150))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const tip = document.querySelector('[data-slot="tooltip-content"]')
    if (!tip) {
      return {
        closed: true,
        side: null,
        barBottom: Math.round(bar.getBoundingClientRect().bottom),
        markerTop: Math.round(m.getBoundingClientRect().top),
        tipTop: 0,
        tipBottom: 0,
        tipHiddenBehindBar: false,
      }
    }
    const tr = tip.getBoundingClientRect()
    const br = bar.getBoundingClientRect()
    const mr = m.getBoundingClientRect()
    const hit = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2)
    return {
      closed: false,
      side: tip.parentElement?.getAttribute('data-side') ?? null,
      barBottom: Math.round(br.bottom),
      markerTop: Math.round(mr.top),
      tipTop: Math.round(tr.top),
      tipBottom: Math.round(tr.bottom),
      tipHiddenBehindBar: bar.contains(hit),
    }
  })()`)

  console.log(JSON.stringify({ before, after }))
  cdp.close()
  if (!after.closed && (after.tipHiddenBehindBar || after.tipTop < after.barBottom)) {
    console.error(
      `FAIL: open tooltip stayed on side="${after.side}" at ${after.tipTop}..${after.tipBottom}px behind controls bar (bottom ${after.barBottom}px) while marker is visible at ${after.markerTop}px`,
    )
    process.exitCode = 1
  }
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
