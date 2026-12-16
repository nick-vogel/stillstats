// Proof for Finding 1: browsing to an older year adds a full-width year button that makes
// .date-picker-scroll overflow at 375x812 and 1280x720 (and deepens existing overflow at 375x667
// and 720x450). Because .date-picker-scroll has no scroll-padding-block, real Tab navigation
// scrolls focused buttons flush to the scrollport edge and clips all 5px (2px outline + 3px
// offset) of their :focus-visible ring.
//
// Run from repo root:
//   pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-529/repro/01-scroll-focus-ring-clip.ts
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, request as httpRequest, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

interface ClipEntry {
  direction: 'Tab' | 'Shift+Tab'
  name: string
  ring: number
  topClip: number
  bottomClip: number
}

interface FocusedCheck {
  name: string
  ring: number
  topClip: number
  bottomClip: number
}

async function browserSocketUrl(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Chrome has not written DevToolsActivePort yet.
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

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_date_range_picker: true })
const stubUrl = new URL(stub.origin)
const olderCreationDay = '2021-03-08'

const proxy: Server = createServer((req, res) => {
  const chunks: Buffer[] = []
  req.on('data', (chunk: Buffer) => chunks.push(chunk))
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    const upstream = httpRequest(
      {
        hostname: stubUrl.hostname,
        port: stubUrl.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: stubUrl.host },
      },
      (upRes) => {
        const upChunks: Buffer[] = []
        upRes.on('data', (chunk: Buffer) => upChunks.push(chunk))
        upRes.on('end', () => {
          let out = Buffer.concat(upChunks)
          if (
            String(upRes.headers['content-type'] ?? '').includes('application/json') &&
            req.url?.startsWith('/api/channels/')
          ) {
            try {
              const json: unknown = JSON.parse(out.toString('utf8'))
              if (json && typeof json === 'object' && 'creationDay' in json) {
                ;(json as { creationDay: string }).creationDay = olderCreationDay
                out = Buffer.from(JSON.stringify(json))
              }
            } catch {
              // Leave non-JSON payloads untouched.
            }
          }
          res.writeHead(upRes.statusCode ?? 500, {
            ...upRes.headers,
            'content-length': String(out.length),
          })
          res.end(out)
        })
      },
    )
    upstream.end(body)
  })
})
await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`

const profile = await mkdtemp(join(tmpdir(), 'repro-529-'))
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
  await send('Emulation.setLocaleOverride', { locale: 'en-GB' })

  const evaluate = async <T>(expression: string): Promise<T> => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${JSON.stringify(res.exceptionDetails)}`)
    }
    return (res.result as { value: T }).value
  }

  const waitFor = async (expression: string, label: string, timeoutMs = 8000): Promise<void> => {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      if (await evaluate<boolean>(expression)) return
      await delay(50)
    }
    throw new Error(`Timed out waiting for: ${label}`)
  }

  const pressTab = async (shift = false) => {
    const modifiers = shift ? 8 : 0
    await send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      modifiers,
    })
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      modifiers,
    })
  }

  const openBrowsedBack = async (width: number, height: number, mobile: boolean, steps: number) => {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile,
    })
    await send('Page.navigate', { url: `${origin}/app/?window=last28` })
    await waitFor(
      `document.readyState === 'complete' && document.querySelector('[data-slot="date-range-trigger"]') !== null`,
      `trigger at ${width}x${height}`,
    )
    await evaluate(`document.fonts.ready`)
    await delay(100)
    await evaluate(`document.querySelector('[data-slot="date-range-trigger"]').click()`)
    await waitFor(`document.querySelector('[data-slot="picker-year"]') !== null`, 'year section')
    for (let i = 0; i < steps; i++) {
      await evaluate(
        `document.querySelector('[data-slot="picker-year"] button[aria-label="Previous year"]').click()`,
      )
      await delay(30)
    }
  }

  // Guard: default 375x812 state (latest year 2026) still fits without scrolling.
  await openBrowsedBack(375, 812, true, 0)
  const defaultFit = await evaluate<{ scrollHeight: number; clientHeight: number }>(`(() => {
    const s = document.querySelector('[data-slot="picker-scroll"]')
    return { scrollHeight: s.scrollHeight, clientHeight: s.clientHeight }
  })()`)
  assert.ok(
    defaultFit.scrollHeight <= defaultFit.clientHeight,
    `375x812 default state must fit without scrolling: ${JSON.stringify(defaultFit)}`,
  )

  const checkFocusedRing = () =>
    evaluate<FocusedCheck | null>(`(() => {
      const panel = document.querySelector('[data-slot="date-range-panel"], [data-slot="date-range-sheet"]')
      const scroll = panel?.querySelector('[data-slot="picker-scroll"]')
      const el = document.activeElement
      if (!scroll || !el || !scroll.contains(el)) return null
      const style = getComputedStyle(el)
      const ring =
        style.outlineStyle === 'none'
          ? 0
          : parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset))
      const r = el.getBoundingClientRect()
      const sr = scroll.getBoundingClientRect()
      return {
        name: (el.getAttribute('aria-label') || el.textContent || '').trim(),
        ring,
        topClip: Number((sr.top - (r.top - ring)).toFixed(1)),
        bottomClip: Number(((r.bottom + ring) - (sr.top + scroll.clientTop + scroll.clientHeight)).toFixed(1)),
      }
    })()`)

  const failures: string[] = []
  const viewports = [
    { label: '375x812 browsed to 2021', width: 375, height: 812, mobile: true },
    { label: '1280x720 browsed to 2021', width: 1280, height: 720, mobile: false },
    { label: '375x667 browsed to 2021', width: 375, height: 667, mobile: true },
    { label: '720x450 browsed to 2021', width: 720, height: 450, mobile: false },
  ] as const

  for (const vp of viewports) {
    await openBrowsedBack(vp.width, vp.height, vp.mobile, 5)
    await evaluate(`document.querySelector('[data-slot="picker-recent"] button').focus()`)
    const clips: ClipEntry[] = []
    for (let step = 0; step < 26; step++) {
      await pressTab(false)
      const check = await checkFocusedRing()
      if (check && check.ring > 0 && Math.max(check.topClip, check.bottomClip) > 0.5) {
        clips.push({ direction: 'Tab', ...check })
      }
    }
    for (let step = 0; step < 26; step++) {
      await pressTab(true)
      const check = await checkFocusedRing()
      if (check && check.ring > 0 && Math.max(check.topClip, check.bottomClip) > 0.5) {
        clips.push({ direction: 'Shift+Tab', ...check })
      }
    }
    if (clips.length > 0) {
      failures.push(`${vp.label}: ${clips.length} clipped focus rings: ${JSON.stringify(clips)}`)
    }
  }

  assert.equal(failures.length, 0, failures.join('\n'))
  console.log(
    'PASS: all :focus-visible rings stay inside .date-picker-scroll during Tab and Shift+Tab',
  )
  browser.close()
} finally {
  chrome.kill()
  await new Promise<void>((resolve) => {
    if (chrome.exitCode !== null || chrome.killed) {
      chrome.once('exit', () => resolve())
      setTimeout(resolve, 1000).unref()
    } else {
      resolve()
    }
  })
  proxy.close()
  await stub.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }).catch(() => {})
}
