// Repro for stillstats#385 findings 2 and 3:
// Runs headless Chrome against the built web app (apps/web/dist) and stub API to check:
//   - Finding 2: `.processed-line` pushes controls onto new rows, wraps off the date range's row on
//     custom ranges (including 375px), and causes 57-85px post-load layout shifts when /videos lands.
//   - Finding 3: `flex: 1000 1 2rem` swallows 61-190px of blank void and shrinks Date range by
//     109-238px whenever the text drops (including 1280px with release_card_comparison on).
//
// Run from the repo root (after `pnpm --filter @creator-analytics/web build` if dist is absent):
//   node docs/reviews/stillstats-385/repro/controls-bar-layout.ts

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sampleVideos } from '../../../../apps/site/test/screenshot/sample-channel.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

interface Box {
  top: number
  bottom: number
  left: number
  right: number
  width: number
  height: number
}

interface BarSnapshot {
  bar: Box
  controls: (Box & { text: string })[]
  line: { box: Box; text: Box; button: Box; hidden: boolean } | null
}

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
    { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }
  >()
  const listeners: ((message: {
    method?: string
    params?: Record<string, unknown>
    sessionId?: string
  }) => void)[] = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as {
      id?: number
      result?: Record<string, unknown>
      error?: { message: string }
      method?: string
      params?: Record<string, unknown>
      sessionId?: string
    }
    if (message.id !== undefined) {
      const entry = pending.get(message.id)
      if (!entry) return
      pending.delete(message.id)
      if (message.error) entry.reject(new Error(message.error.message))
      else entry.resolve(message.result ?? {})
      return
    }
    for (const listener of listeners) listener(message)
  })
  return {
    send(method: string, params?: object, sessionId?: string) {
      const id = ++nextId
      return new Promise<Record<string, unknown>>((resolve, reject) => {
        pending.set(id, { resolve, reject })
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
      })
    },
    listen(
      listener: (message: {
        method?: string
        params?: Record<string, unknown>
        sessionId?: string
      }) => void,
    ) {
      listeners.push(listener)
    },
    close() {
      socket.close()
    },
  }
}

const newestVideo = sampleVideos.at(-1)
if (!newestVideo) throw new Error('No sample video')

const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'stillstats-385-repro-'))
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

const failures: string[] = []

try {
  const browser = await connect(await browserSocketUrl(profile))
  const { targetId } = (await browser.send('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const send = (method: string, params?: object) => browser.send(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')

  const evaluate = async <T>(expression: string): Promise<T> => {
    const result = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { exceptionDetails?: { text: string }; result?: { value: T } }
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
    return result.result?.value as T
  }

  const waitFor = async (expression: string, label: string, tries = 80) => {
    for (let attempt = 0; attempt < tries; attempt++) {
      if (await evaluate<boolean>(expression)) return
      await delay(50)
    }
    throw new Error(`Timed out waiting for ${label}`)
  }

  const barRead = (lineOut: boolean) =>
    evaluate<BarSnapshot | null>(`(() => {
      const bar = document.querySelector('.controls-bar')
      if (!bar) return null
      const boxOf = (el) => {
        const b = el.getBoundingClientRect()
        return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height }
      }
      const line = bar.querySelector('.processed-line')
      const text = line?.querySelector('.processed-line-text')
      const button = line?.querySelector('button')
      if (line && ${lineOut}) line.style.display = 'none'
      const snapshot = {
        bar: boxOf(bar),
        controls: [...bar.children]
          .filter((child) => child !== line)
          .map((child) => ({ text: (child.textContent || '').trim().slice(0, 32), ...boxOf(child) })),
        line: line && text && button
          ? { box: boxOf(line), text: boxOf(text), button: boxOf(button), hidden: text.classList.contains('visually-hidden') }
          : null,
      }
      if (line) line.style.display = ''
      return snapshot
    })()`)

  const near = (a: number, b: number) => Math.abs(a - b) <= 0.5
  const inside = (inner: Box, outer: Box) =>
    inner.top >= outer.top - 0.5 &&
    inner.bottom <= outer.bottom + 0.5 &&
    inner.left >= outer.left - 0.5 &&
    inner.right <= outer.right + 0.5

  // Finding 2 checks: row wrapping & custom-range placement against the bar without the line.
  const wrapCases: {
    name: string
    width: number
    path: string
    flags: Record<string, boolean>
  }[] = [
    {
      name: '600px channel last28',
      width: 600,
      path: '/app/',
      flags: { release_summary_rhythm: true },
    },
    {
      name: '768px channel last28 + card comparison',
      width: 768,
      path: '/app/',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
    {
      name: '1024px channel custom short',
      width: 1024,
      path: '/app/?window=custom&from=2026-09-01&to=2026-09-07',
      flags: { release_summary_rhythm: true },
    },
    {
      name: '1280px channel custom short + card comparison',
      width: 1280,
      path: '/app/?window=custom&from=2026-09-01&to=2026-09-07',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
    {
      name: '375px channel custom short',
      width: 375,
      path: '/app/?window=custom&from=2026-09-01&to=2026-09-07',
      flags: { release_summary_rhythm: true },
    },
    {
      name: '360px channel custom cross-year',
      width: 360,
      path: '/app/?window=custom&from=2025-12-01&to=2026-09-28',
      flags: { release_summary_rhythm: true },
    },
    {
      name: '480px video detail custom short',
      width: 480,
      path: `/app/videos/${encodeURIComponent(newestVideo.id)}?window=custom&from=2026-09-01&to=2026-09-07`,
      flags: { release_summary_rhythm: true },
    },
  ]

  for (const item of wrapCases) {
    stub.setFlags(item.flags)
    await send('Emulation.setDeviceMetricsOverride', {
      width: item.width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.navigate', { url: `${stub.origin}${item.path}` })
    await waitFor(`document.querySelector('.controls-bar .processed-line') !== null`, item.name)
    await evaluate(`document.fonts.ready`)
    await evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    const withLine = await barRead(false)
    const without = await barRead(true)
    if (!withLine?.line || !without) throw new Error(`${item.name}: missing bar or line`)
    const barGrew = Math.round(withLine.bar.height - without.bar.height)
    const moved = withLine.controls
      .filter((ctrl, index) => !near(ctrl.bottom, without.controls[index]?.bottom ?? Number.NaN))
      .map((ctrl) => ctrl.text)
    const offDateRow = !near(withLine.line.box.bottom, withLine.controls[0]?.bottom ?? Number.NaN)
    if (barGrew > 0 || moved.length > 0 || offDateRow) {
      failures.push(
        `[Finding 2] ${item.name}: barGrew=${barGrew}px, moved=${JSON.stringify(moved)}, offDateRow=${offDateRow}`,
      )
    }
  }

  // Finding 2 post-load shift check: hold /videos until summary lands, then release.
  const heldIds: string[] = []
  browser.listen(({ method, params, sessionId: from }) => {
    if (from === sessionId && method === 'Fetch.requestPaused' && params?.requestId) {
      heldIds.push(String(params.requestId))
    }
  })
  for (const item of [
    {
      name: '768px last28 + card comparison post-load shift',
      width: 768,
      path: '/app/',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
    {
      name: '1280px custom short + card comparison post-load shift',
      width: 1280,
      path: '/app/?window=custom&from=2026-09-01&to=2026-09-07',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
  ]) {
    stub.setFlags(item.flags)
    await send('Emulation.setDeviceMetricsOverride', {
      width: item.width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    heldIds.length = 0
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/videos*' }] })
    await send('Page.navigate', { url: `${stub.origin}${item.path}` })
    await waitFor(`document.querySelector('.summary-grid') !== null`, `${item.name} summary`)
    await evaluate(`document.fonts.ready`)
    const beforeTop = await evaluate<number>(
      `document.querySelector('.summary-grid').getBoundingClientRect().top`,
    )
    for (const requestId of heldIds.splice(0)) {
      await send('Fetch.continueRequest', { requestId })
    }
    await send('Fetch.disable')
    await waitFor(`document.querySelector('.controls-bar .processed-line') !== null`, item.name)
    await evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    const afterTop = await evaluate<number>(
      `document.querySelector('.summary-grid').getBoundingClientRect().top`,
    )
    const shift = Math.round(afterTop - beforeTop)
    if (Math.abs(shift) > 1) {
      failures.push(
        `[Finding 2] ${item.name}: .summary-grid shifted by ${shift}px when /videos landed`,
      )
    }
  }

  // Finding 3 checks: blank dead space swallowed by `.processed-line` when text drops.
  const voidCases: {
    name: string
    width: number
    path: string
    flags: Record<string, boolean>
  }[] = [
    {
      name: '1280px channel last28 + card comparison (staging flags)',
      width: 1280,
      path: '/app/',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
    {
      name: '1024px channel last28 + card comparison',
      width: 1024,
      path: '/app/',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
    {
      name: '1024px channel last28',
      width: 1024,
      path: '/app/',
      flags: { release_summary_rhythm: true },
    },
    {
      name: '1440px channel custom short + card comparison',
      width: 1440,
      path: '/app/?window=custom&from=2026-09-01&to=2026-09-07',
      flags: { release_summary_rhythm: true, release_card_comparison: true },
    },
    {
      name: '375px channel last28',
      width: 375,
      path: '/app/',
      flags: { release_summary_rhythm: true },
    },
  ]

  for (const item of voidCases) {
    stub.setFlags(item.flags)
    await send('Emulation.setDeviceMetricsOverride', {
      width: item.width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.navigate', { url: `${stub.origin}${item.path}` })
    await waitFor(`document.querySelector('.controls-bar .processed-line') !== null`, item.name)
    await evaluate(`document.fonts.ready`)
    await evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    const withLine = await barRead(false)
    const without = await barRead(true)
    if (!withLine?.line || !without) throw new Error(`${item.name}: missing bar or line`)
    const textShown = !withLine.line.hidden && inside(withLine.line.text, withLine.line.box)
    const deadSpace = Math.round(withLine.line.box.width - withLine.line.button.width - 8)
    const dateShrunk = Math.round(
      (without.controls[0]?.width ?? 0) - (withLine.controls[0]?.width ?? 0),
    )
    if (!textShown && deadSpace > 16) {
      failures.push(
        `[Finding 3] ${item.name}: text dropped, yet .processed-line is ${Math.round(withLine.line.box.width)}px wide (${deadSpace}px blank void beside 24px button), shrinking Date range by ${dateShrunk}px`,
      )
    }
  }

  browser.close()
} finally {
  chrome.kill()
  await stub.close()
  await delay(200)
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}

if (failures.length > 0) {
  for (const line of failures) console.error(line)
  process.exit(1)
}
console.log('All controls-bar layout checks passed')
