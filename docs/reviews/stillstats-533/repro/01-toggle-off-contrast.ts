// Proof for Finding 1: off-state .toggle-track and .toggle-track::before use --line borders on
// --line/--bg/--bg-end, scoring 1.20:1–1.51:1 in light and dark mode (below WCAG 2.1 SC 1.4.11's
// 3:1 minimum for UI component boundaries).
//
// Run from repo root:
//   pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-533/repro/01-toggle-off-contrast.ts
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

async function browserSocketUrl(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Wait for Chrome to write DevToolsActivePort.
    }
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
  const pending = new Map<
    number,
    { resolve(value: Record<string, unknown>): void; reject(error: Error): void }
  >()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as {
      id?: number
      error?: unknown
      result?: Record<string, unknown>
    }
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result ?? {})
    }
  })
  return {
    send: (method: string, params: object = {}, sessionId?: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        nextId += 1
        pending.set(nextId, { resolve, reject })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      }),
    close: () => socket.close(),
  }
}

interface ContrastReading {
  trackBoundaryVsBar: number
  thumbBoundaryVsTrack: number
}

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_date_range_picker: true, release_card_comparison: true })
const profile = await mkdtemp(join(tmpdir(), 'chrome-533-contrast-'))
const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

try {
  const wsUrl = await browserSocketUrl(profile)
  const cdp = await connect(wsUrl)
  const { targetId } = (await cdp.send('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await cdp.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  await cdp.send('Page.enable', {}, sessionId)
  await cdp.send('Runtime.enable', {}, sessionId)
  await cdp.send(
    'Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false },
    sessionId,
  )

  const evalJs = async <T>(expression: string): Promise<T> => {
    const res = (await cdp.send(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true },
      sessionId,
    )) as { result?: { value: T }; exceptionDetails?: unknown }
    if (res.exceptionDetails) throw new Error(`JS error: ${JSON.stringify(res.exceptionDetails)}`)
    if (!res.result) throw new Error('Missing evaluation result')
    return res.result.value
  }

  await cdp.send(
    'Page.navigate',
    { url: `${stub.origin}/app?window=custom&from=2025-01-01&to=2025-12-31` },
    sessionId,
  )
  for (let i = 0; i < 40; i++) {
    if (
      await evalJs<boolean>(
        `Boolean(document.querySelector('.controls-bar .toggled-hint .switch-hint'))`,
      )
    ) {
      break
    }
    await delay(50)
  }

  // Turn the switch off once so we measure the off state in both light and dark modes.
  await evalJs(`document.querySelector('.toggle-switch input[role="switch"]')?.click()`)
  await delay(150)

  const results: Record<string, ContrastReading> = {}
  for (const scheme of ['light', 'dark'] as const) {
    await cdp.send(
      'Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-color-scheme', value: scheme }] },
      sessionId,
    )
    await delay(100)
    results[scheme] = await evalJs<ContrastReading>(`(() => {
      const toRgb = (cssColor) => {
        const c = document.createElement('canvas')
        c.width = c.height = 1
        const ctx = c.getContext('2d')
        ctx.fillStyle = cssColor
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
        return [r, g, b]
      }
      const lum = ([r, g, b]) => {
        const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
      }
      const cr = (a, b) => {
        const l1 = lum(a), l2 = lum(b)
        return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100
      }
      const bar = document.querySelector('.controls-bar')
      const track = document.querySelector('.toggle-track')
      const barBg = toRgb(getComputedStyle(bar).backgroundColor)
      const trackBg = toRgb(getComputedStyle(track).backgroundColor)
      const trackBorder = toRgb(getComputedStyle(track).borderTopColor)
      const thumbBg = toRgb(getComputedStyle(track, '::before').backgroundColor)
      const thumbBorder = toRgb(getComputedStyle(track, '::before').borderTopColor)
      return {
        trackBoundaryVsBar: Math.max(cr(trackBg, barBg), cr(trackBorder, barBg)),
        thumbBoundaryVsTrack: Math.max(cr(thumbBg, trackBg), cr(thumbBorder, trackBg)),
      }
    })()`)
  }
  console.log('Off-state toggle contrast:', results)
  cdp.close()

  for (const scheme of ['light', 'dark'] as const) {
    const reading = results[scheme]
    assert.ok(reading, `Missing reading for ${scheme}`)
    assert.ok(
      reading.trackBoundaryVsBar >= 3,
      `${scheme} off-state toggle track boundary vs controls bar is ${reading.trackBoundaryVsBar}:1 (requires >= 3:1)`,
    )
    assert.ok(
      reading.thumbBoundaryVsTrack >= 3,
      `${scheme} off-state toggle thumb boundary vs track is ${reading.thumbBoundaryVsTrack}:1 (requires >= 3:1)`,
    )
  }
} finally {
  chrome.kill()
  await delay(150)
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
