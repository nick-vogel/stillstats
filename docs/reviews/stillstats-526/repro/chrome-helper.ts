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

export type BoundsValue = { lastProcessedDay: string; creationDay: string | null } | null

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

function rewriteBounds(obj: unknown, val: BoundsValue): void {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    for (const item of obj) rewriteBounds(item, val)
    return
  }
  const record = obj as Record<string, unknown>
  if ('bounds' in record) record.bounds = val
  if ('lastProcessedDay' in record) {
    if (val === null) {
      record.lastProcessedDay = null
      if ('creationDay' in record) record.creationDay = null
    } else {
      record.lastProcessedDay = val.lastProcessedDay
      if ('creationDay' in record) record.creationDay = val.creationDay
    }
  }
  for (const key of Object.keys(record)) {
    if (key !== 'bounds' && typeof record[key] === 'object' && record[key] !== null) {
      rewriteBounds(record[key], val)
    }
  }
}

export interface PickerHarness {
  setViewport(
    width: number,
    height: number,
    mobile: boolean,
    scheme?: 'light' | 'dark',
  ): Promise<void>
  setBoundsOverride(active: boolean, value: BoundsValue): void
  openPicker(path: string, expectYear?: boolean): Promise<void>
  evaluate<T>(expression: string): Promise<T>
  waitFor(expression: string, label: string, timeoutMs?: number): Promise<void>
}

export async function withPickerChrome(
  run: (harness: PickerHarness) => Promise<void>,
): Promise<void> {
  let override: { active: boolean; value: BoundsValue } = { active: false, value: null }
  const stub = await startStubApi(0, { history: true })
  stub.setFlags({ release_date_range_picker: true })
  const stubUrl = new URL(stub.origin)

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
            const ct = String(upRes.headers['content-type'] ?? '')
            if (
              override.active &&
              ct.includes('application/json') &&
              req.url?.startsWith('/api/')
            ) {
              try {
                const json: unknown = JSON.parse(out.toString('utf8'))
                rewriteBounds(json, override.value)
                out = Buffer.from(JSON.stringify(json))
              } catch {
                // Leave non-JSON payloads untouched.
              }
            }
            const headers = { ...upRes.headers, 'content-length': String(out.length) }
            res.writeHead(upRes.statusCode ?? 500, headers)
            res.end(out)
          })
        },
      )
      upstream.end(body)
    })
  })
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`

  const profile = await mkdtemp(join(tmpdir(), 'repro-526-'))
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

    const pressAt = async (x: number, y: number) => {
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

    await run({
      async setViewport(width, height, mobile, scheme = 'light') {
        await send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 2,
          mobile,
        })
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: scheme }],
        })
      },
      setBoundsOverride(active, value) {
        override = { active, value }
      },
      async openPicker(path, expectYear = true) {
        await send('Page.navigate', { url: `${origin}${path}` })
        await waitFor(
          `document.readyState === 'complete' && document.querySelector('[data-slot="date-range-trigger"]') !== null`,
          `trigger on ${path}`,
        )
        await evaluate(`document.fonts.ready`)
        await delay(150)
        const pt = await evaluate<{ x: number; y: number }>(`(() => {
          const b = document.querySelector('[data-slot="date-range-trigger"]').getBoundingClientRect()
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
        })()`)
        await pressAt(pt.x, pt.y)
        await waitFor(
          `document.querySelector('[data-slot="date-range-panel"], [data-slot="date-range-sheet"]') !== null`,
          `panel on ${path}`,
        )
        if (expectYear) {
          await waitFor(
            `document.querySelector('[data-slot="picker-year"]') !== null`,
            `year on ${path}`,
          )
        }
        await delay(100)
      },
      evaluate,
      waitFor,
    })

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
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }).catch(
      () => {},
    )
  }
}
