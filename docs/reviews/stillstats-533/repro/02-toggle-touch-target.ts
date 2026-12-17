// Proof for Finding 2: .toggle-switch input shares the 40x24px visual pill dimensions of
// .toggle-track, leaving the toggle pill 20px short of the 44px touch target height and leaving a
// 12px dead gap between the pill and the label text.
//
// Run from repo root:
//   pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-533/repro/02-toggle-touch-target.ts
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

interface TouchCheck {
  inputWidth: number
  inputHeight: number
  aboveTrackHitsLabel: boolean
  belowTrackHitsLabel: boolean
  gapHitsLabel: boolean
}

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_date_range_picker: true, release_card_comparison: true })
const profile = await mkdtemp(join(tmpdir(), 'chrome-533-touch-'))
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

  const checks: Record<string, TouchCheck> = {}
  for (const vp of [
    { label: '375x812', width: 375, height: 812, mobile: true },
    { label: '1440x900', width: 1440, height: 900, mobile: false },
  ]) {
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: vp.mobile },
      sessionId,
    )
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
    checks[vp.label] = await evalJs<TouchCheck>(`(() => {
      const input = document.querySelector('.toggle-switch input[role="switch"]')
      const track = document.querySelector('.toggle-track')
      const ir = input.getBoundingClientRect()
      const tr = track.getBoundingClientRect()
      const hitsLabel = (x, y) => Boolean(document.elementFromPoint(x, y)?.closest('label.toggle-switch'))
      return {
        inputWidth: Math.round(ir.width),
        inputHeight: Math.round(ir.height),
        aboveTrackHitsLabel: hitsLabel(tr.left + tr.width / 2, tr.top - 4),
        belowTrackHitsLabel: hitsLabel(tr.left + tr.width / 2, tr.bottom + 4),
        gapHitsLabel: hitsLabel(tr.right + 6, tr.top + tr.height / 2),
      }
    })()`)
  }
  console.log('Toggle touch target check:', checks)
  cdp.close()

  for (const [label, check] of Object.entries(checks)) {
    assert.ok(
      check.inputWidth >= 44 && check.inputHeight >= 44,
      `${label}: toggle input hit box is ${check.inputWidth}x${check.inputHeight}px (requires >= 44x44px)`,
    )
    assert.equal(check.aboveTrackHitsLabel, true, `${label}: 4px above pill missed label`)
    assert.equal(check.belowTrackHitsLabel, true, `${label}: 4px below pill missed label`)
    assert.equal(check.gapHitsLabel, true, `${label}: gap between pill and text missed label`)
  }
} finally {
  chrome.kill()
  await delay(150)
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
