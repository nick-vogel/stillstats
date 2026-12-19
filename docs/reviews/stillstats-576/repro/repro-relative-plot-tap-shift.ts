// Repro for stillstats#576 Break 1: tapping the upper part of the Relative retention plot on a
// phone (< 40rem) expands `.retention-point` above it from 44px to 100px (or 76px at 639px) on
// pointerdown, shifting the plot downward before touchEnd dispatches click, so the tap lands on the
// heading above the plot and neither seeks the player nor focuses the plot.
//
// Run from repo root:
//   node docs/reviews/stillstats-576/repro/repro-relative-plot-tap-shift.ts

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sampleVideos } from '../../../../apps/site/test/screenshot/sample-channel.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const repositoryRoot = fileURLToPath(new URL('../../../..', import.meta.url))
const webContentRoot = fileURLToPath(
  new URL('../../../../apps/web/test/fixtures/', import.meta.url),
)
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function runBuild(): Promise<void> {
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
      code === 0 ? resolve() : reject(new Error(`web build exited ${code}`)),
    )
  })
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

await runBuild()

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_phone_retention: true })
const profile = await mkdtemp(join(tmpdir(), 'repro-576-'))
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
  const frameTitle = `Video player: ${longVideo.title}`

  for (const width of [320, 375, 639]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 812,
      deviceScaleFactor: 2,
      mobile: false,
    })
    await send('Page.navigate', {
      url: `${stub.origin}/app/videos/${encodeURIComponent(longVideo.id)}`,
    })
    await waitFor(
      `document.querySelectorAll('.retention-pair [role="slider"]').length === 2 && [...document.querySelectorAll('iframe')].some((f) => f.title === ${JSON.stringify(frameTitle)})`,
      `video screen at ${width}px`,
    )
    await delay(300)

    const before = await evaluate<{
      rowHBefore: number
      relTopBefore: number
      tapX: number
      tapY: number
    }>(`(() => {
      const rel = document.querySelectorAll('.retention-pair [role="slider"]')[1]
      rel.scrollIntoView({ block: 'center' })
      const r = rel.getBoundingClientRect()
      const row = document.querySelector('.retention-point').getBoundingClientRect()
      return {
        rowHBefore: Math.round(row.height),
        relTopBefore: Math.round(r.top),
        tapX: r.left + r.width / 2,
        tapY: r.top + 25,
      }
    })()`)

    await delay(80)
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      await send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: before.tapX, y: before.tapY }],
      })
      await delay(60)
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
    await delay(250)

    const after = await evaluate<{
      rowHAfter: number
      shiftPx: number
      frameTime: string | null
      activeRole: string | null
    }>(`(() => {
      const rel = document.querySelectorAll('.retention-pair [role="slider"]')[1]
      const r = rel.getBoundingClientRect()
      const row = document.querySelector('.retention-point').getBoundingClientRect()
      return {
        rowHAfter: Math.round(row.height),
        shiftPx: Math.round(r.top - ${before.relTopBefore}),
        frameTime: [...document.querySelectorAll('iframe')].find((f) => f.title === ${JSON.stringify(frameTitle)})?.dataset.time ?? null,
        activeRole: document.activeElement?.getAttribute?.('role') ?? document.activeElement?.tagName ?? null,
      }
    })()`)

    console.log(
      `width=${width}: rowH ${before.rowHBefore} -> ${after.rowHAfter} (shift ${after.shiftPx}px), frameTime=${after.frameTime}, active=${after.activeRole}`,
    )
    if (after.shiftPx !== 0 || after.frameTime === null || after.activeRole !== 'slider') {
      failures.push(
        `width=${width}: expected 0px shift, sought player, and slider focus; got shift=${after.shiftPx}px, frameTime=${after.frameTime}, active=${after.activeRole}`,
      )
    }
  }

  cdp.close()
} finally {
  chrome.kill()
  await stub.close()
  await delay(200)
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}

if (failures.length > 0) {
  console.error(`FAIL:\n${failures.join('\n')}`)
  process.exit(1)
}
console.log('PASS')
