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
  for (let attempt = 0; attempt < 100; attempt += 1) {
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
    { resolve: (value: Record<string, unknown>) => void; reject: (err: Error) => void }
  >()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as {
      id?: number
      error?: unknown
      result?: Record<string, unknown>
    }
    if (message.id === undefined) return
    const call = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
    else call?.resolve(message.result ?? {})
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
const profile = await mkdtemp(join(tmpdir(), 'stillstats-608-repro-'))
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

  const evalJs = async <T>(expression: string): Promise<T> => {
    const res = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { exceptionDetails?: unknown; result: { value: T } }
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails))
    return res.result.value
  }

  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await send('Page.navigate', { url: `${stub.origin}/app/?window=last28` })
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const ready = await evalJs<boolean>(
      `(async () => { await document.fonts.ready; return (${screenLanded})(document) && document.querySelector('[data-slot="date-range-trigger"]') !== null })()`,
    )
    if (ready) break
    await delay(50)
  }

  await evalJs<void>(`document.querySelector('[data-slot="date-range-trigger"]').focus()`)
  await send('Emulation.setDeviceMetricsOverride', {
    width: 720,
    height: 450,
    deviceScaleFactor: 2,
    mobile: false,
  })
  await delay(200)
  const afterShort = await evalJs<{ kept: boolean; activeTag: string | null }>(`(() => {
    const trigger = document.querySelector('[data-slot="date-range-trigger"]')
    return { kept: document.activeElement === trigger, activeTag: document.activeElement?.tagName ?? null }
  })()`)

  await evalJs<void>(`document.querySelector('[data-slot="date-range-trigger"]').focus()`)
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await delay(200)
  const afterTall = await evalJs<{ kept: boolean; activeTag: string | null }>(`(() => {
    const trigger = document.querySelector('[data-slot="date-range-trigger"]')
    return { kept: document.activeElement === trigger, activeTag: document.activeElement?.tagName ?? null }
  })()`)

  console.log(JSON.stringify({ afterShort, afterTall }))
  browser.close()
  if (!afterShort.kept || !afterTall.kept) {
    process.exitCode = 1
  }
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
