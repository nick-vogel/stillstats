// Limits: Headless Chrome and the sample channel's fake player show layout shift, hit testing and
// seek requests under the system-ui fallback when Switzer has not loaded (as in builds without
// private Fontshare fonts or during font-display: swap). Rebuild the web app with
// VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js (or point WEB_DIST at a temp build).
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sampleVideos } from '../../../../apps/site/test/screenshot/sample-channel.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const webDist =
  process.env.WEB_DIST ?? fileURLToPath(new URL('../../../../apps/web/dist/', import.meta.url))
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

async function browserSocketUrl(profile: string): Promise<string> {
  for (let i = 0; i < 100; i++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // DevToolsActivePort not written yet.
    }
    await delay(100)
  }
  throw new Error('Chrome did not open DevToolsActivePort')
}

async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data)) as {
      id?: number
      result?: unknown
      error?: { message: string }
    }
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id)
      pending.delete(message.id)
      if (!entry) return
      if (message.error) entry.reject(new Error(message.error.message))
      else entry.resolve(message.result)
    }
  })
  const send = <T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ) =>
    new Promise<T>((resolve, reject) => {
      const id = ++nextId
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
      socket.send(
        JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }),
      )
    })
  return { send, close: () => socket.close() }
}

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_phone_retention: true })

// Serves the built web app without Switzer (simulating builds without private Fontshare fonts or
// the font-display: swap window) and overrides the sample video's duration to 58:55 (3535s), whose
// first 5-character timestamp is "10:01" while later points reach "57:44" and "58:55".
const proxy = createServer(async (req, res) => {
  const url = req.url ?? '/'
  const pathname = url.split('?')[0] ?? '/'
  if (pathname.includes('Switzer')) {
    res.writeHead(404)
    res.end()
    return
  }
  if (pathname.startsWith('/app')) {
    const rel = pathname.slice('/app'.length)
    const file =
      rel === '' || rel === '/' || !extname(rel)
        ? join(webDist, 'index.html')
        : join(webDist, rel.replace(/^\/+/, ''))
    try {
      const data = await readFile(file)
      res.writeHead(200, {
        'content-type': contentTypes[extname(file)] ?? 'application/octet-stream',
      })
      res.end(data)
      return
    } catch {
      // Fall through to stub API.
    }
  }
  const upstream = await fetch(`${stub.origin}${url}`, { method: req.method })
  const headers: Record<string, string> = {}
  upstream.headers.forEach((value, key) => {
    if (key !== 'content-encoding' && key !== 'content-length') headers[key] = value
  })
  if (/\/api\/channels\/[^/]+\/videos\/[^/?]+$/.test(pathname)) {
    const json = (await upstream.json()) as { video: Record<string, unknown> }
    res.writeHead(upstream.status, headers)
    res.end(
      JSON.stringify({
        ...json,
        video: { ...json.video, durationSeconds: 3535 },
        audienceRetention: Array.from({ length: 100 }, (_, i) => ({
          elapsedVideoTimeRatio: (i + 1) / 100,
          audienceWatchRatio: i === 0 ? 1 : Number((0.915 - i * 0.004).toFixed(3)),
          relativeRetentionPerformance: 0.55,
        })),
      }),
    )
    return
  }
  res.writeHead(upstream.status, headers)
  res.end(Buffer.from(await upstream.arrayBuffer()))
})
await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`

const profile = await mkdtemp(join(tmpdir(), 'repro-576-3-'))
const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--no-first-run',
    '--disable-gpu',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const failures: string[] = []

try {
  const cdp = await connect(await browserSocketUrl(profile))
  const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', {
    url: 'about:blank',
  })
  const { sessionId } = await cdp.send<{ sessionId: string }>('Target.attachToTarget', {
    targetId,
    flatten: true,
  })
  const send = <T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
  ) => cdp.send<T>(method, params, sessionId)

  await send('Page.enable')
  await send('Runtime.enable')
  const evaluate = async <T>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = await send<{
      result: { value: T }
      exceptionDetails?: { text: string }
    }>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return result.value
  }
  const waitFor = async (expression: string, message: string) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate<boolean>(expression)) return
      await delay(50)
    }
    throw new Error(`Timeout: ${message}`)
  }

  const longVideo = sampleVideos.findLast((video) => video.format === 'video')
  if (!longVideo) throw new Error('No sample long video found')

  await send('Page.setFontSizes', { fontSizes: { standard: 16 } })
  await send('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 568,
    deviceScaleFactor: 2,
    mobile: false,
  })
  await send('Page.navigate', { url: `${origin}/app/videos/${encodeURIComponent(longVideo.id)}` })
  await waitFor(
    "document.querySelectorAll('.retention-pair [role=slider]').length===2 && [...document.querySelectorAll('iframe')].some(f=>f.stillstatsFakePlayer)",
    'video detail ready',
  )
  await evaluate('document.fonts.ready.then(() => true)')
  await delay(150)

  const rel = await evaluate<{ x: number; top: number; sizer: string }>(`(() => {
    const el = document.querySelectorAll('.retention-pair [role=slider]')[1]
    el.scrollIntoView({ block: 'center' })
    const r = el.getBoundingClientRect()
    return {
      x: r.left + r.width - 4,
      top: r.top,
      sizer: document.querySelector('.retention-point-size')?.textContent ?? '',
    }
  })()`)

  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: rel.x, y: rel.top + 12 }],
  })
  await delay(150)
  const after = await evaluate<{ top: number; shown: string }>(`(() => ({
    top: document.querySelectorAll('.retention-pair [role=slider]')[1].getBoundingClientRect().top,
    shown: document.querySelector('.retention-point-shown')?.textContent ?? '',
  }))()`)
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await send('Emulation.setTouchEmulationEnabled', { enabled: false })
  await delay(250)

  const time = await evaluate<string | null>(
    "[...document.querySelectorAll('iframe')].find(f=>f.stillstatsFakePlayer)?.dataset.time ?? null",
  )
  const focused = await evaluate<boolean>(
    "document.activeElement === document.querySelectorAll('.retention-pair [role=slider]')[1]",
  )
  const shift = Number((after.top - rel.top).toFixed(2))
  console.log({ width: 320, font: 16, sizer: rel.sizer, shown: after.shown, shift, time, focused })
  if (Math.abs(shift) > 0.5 || !focused || Number(time) <= 0) {
    failures.push(
      `320x568 @ 16px without Switzer shifted ${shift}px (time=${time}, focused=${focused})`,
    )
  }
  cdp.close()
} finally {
  chrome.kill()
  proxy.close()
  await stub.close()
  await delay(200)
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}

if (failures.length > 0) {
  console.error(`FAIL:\n${failures.join('\n')}`)
  process.exit(1)
}
console.log('PASS')
