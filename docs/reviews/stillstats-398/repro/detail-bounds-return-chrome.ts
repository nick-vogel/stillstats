// Repro for stillstats#398 Finding 1 (real browser layout shift):
// Cold-opens a video's detail screen in headless Chrome at 1440px and 375px against apps/web/dist
// and the stub API, then clicks "Back to videos" and "Sponsor report" -> "Back to video", holding
// channel API reads to compare the controls bar's boxes while loading vs once landed.
//
// Run from the repo root (after `pnpm --filter @creator-analytics/web build` if dist is absent):
//   node docs/reviews/stillstats-398/repro/detail-bounds-return-chrome.ts

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sampleVideos } from '../../../../apps/site/test/screenshot/sample-channel.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function browserSocketUrl(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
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
  const pending = new Map<
    number,
    { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }
  >()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as {
      id?: number
      result?: Record<string, unknown>
      error?: { message: string }
    }
    if (message.id === undefined) return
    const entry = pending.get(message.id)
    if (!entry) return
    pending.delete(message.id)
    if (message.error) entry.reject(new Error(message.error.message))
    else entry.resolve(message.result ?? {})
  })
  return {
    send(method: string, params?: object, sessionId?: string) {
      const id = ++nextId
      return new Promise<Record<string, unknown>>((resolve, reject) => {
        pending.set(id, { resolve, reject })
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
      })
    },
    close() {
      socket.close()
    },
  }
}

const newestVideo = sampleVideos.at(-1)
if (!newestVideo) throw new Error('No sample video')
const detailPath = `/app/videos/${encodeURIComponent(newestVideo.id)}?window=last28`

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_summary_rhythm: true })
const profile = await mkdtemp(join(tmpdir(), 'stillstats-398-repro-'))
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

const failures: string[] = []
try {
  const cdp = await connect(await browserSocketUrl(profile))
  const { targetId } = (await cdp.send('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await cdp.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const send = (method: string, params?: object) => cdp.send(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')

  const evalJs = async <T = unknown>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = (await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })) as { result: { value: T }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return result.value
  }
  const waitFor = async (expr: string, label: string, ms = 8000) => {
    const end = Date.now() + ms
    while (Date.now() < end) {
      if (await evalJs<boolean>(expr)) return
      await delay(30)
    }
    throw new Error(`Timeout: ${label}`)
  }
  const raf2 = () =>
    evalJs(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
  const measure = () =>
    evalJs<{ hasLine: boolean; selectWidth: number } | null>(`(() => {
      const bar = document.querySelector('.controls-bar')
      const select = bar?.querySelector('select')
      if (!bar || !select) return null
      return {
        hasLine: bar.querySelector('.processed-line') !== null,
        selectWidth: Number(select.getBoundingClientRect().width.toFixed(1)),
      }
    })()`)

  for (const [label, metrics] of [
    ['1440px', { width: 1440, height: 900, deviceScaleFactor: 1 }],
    ['375px', { width: 375, height: 812, deviceScaleFactor: 2 }],
  ] as const) {
    await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })

    // 1. Cold-open VideoDetail -> Back to videos
    await send('Page.navigate', { url: `${stub.origin}${detailPath}` })
    await waitFor(
      `document.querySelector('.video-detail') !== null && document.querySelector('[aria-busy="true"]') === null`,
      `cold detail ${label}`,
    )
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*' }] })
    await evalJs(
      `[...document.querySelectorAll('a')].find(a => a.textContent.includes('Back to videos')).click()`,
    )
    await waitFor(`document.querySelector('[aria-busy="true"]') !== null`, `back held ${label}`)
    await raf2()
    const heldList = await measure()
    await send('Fetch.disable')
    await waitFor(`document.querySelector('[aria-busy="true"]') === null`, `back landed ${label}`)
    await raf2()
    const landedList = await measure()
    if (
      !heldList ||
      !landedList ||
      !heldList.hasLine ||
      Math.abs(heldList.selectWidth - landedList.selectWidth) > 0.5
    ) {
      failures.push(
        `[${label}] cold detail -> Back to videos: held=${JSON.stringify(heldList)}, landed=${JSON.stringify(landedList)}`,
      )
    }

    // 2. Cold-open VideoDetail -> Sponsor report -> Back to video
    await send('Page.navigate', { url: `${stub.origin}${detailPath}` })
    await waitFor(
      `document.querySelector('.video-detail') !== null && document.querySelector('[aria-busy="true"]') === null`,
      `cold detail sponsor ${label}`,
    )
    await evalJs(
      `[...document.querySelectorAll('a')].find(a => a.textContent.includes('Sponsor report')).click()`,
    )
    await waitFor(`document.querySelector('.sponsor-report') !== null`, `sponsor ${label}`)
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*' }] })
    await evalJs(
      `[...document.querySelectorAll('a')].find(a => a.textContent.includes('Back to video')).click()`,
    )
    await waitFor(
      `document.querySelector('[aria-busy="true"]') !== null`,
      `back video held ${label}`,
    )
    await raf2()
    const heldVideo = await measure()
    await send('Fetch.disable')
    await waitFor(
      `document.querySelector('[aria-busy="true"]') === null`,
      `back video landed ${label}`,
    )
    await raf2()
    const landedVideo = await measure()
    if (
      !heldVideo ||
      !landedVideo ||
      !heldVideo.hasLine ||
      Math.abs(heldVideo.selectWidth - landedVideo.selectWidth) > 0.5
    ) {
      failures.push(
        `[${label}] cold detail -> Sponsor report -> Back to video: held=${JSON.stringify(heldVideo)}, landed=${JSON.stringify(landedVideo)}`,
      )
    }
  }

  cdp.close()
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}

if (failures.length > 0) {
  console.error('FAIL:\n' + failures.join('\n'))
  process.exit(1)
}
console.log('PASS: zero shift on cold-open detail return paths')
