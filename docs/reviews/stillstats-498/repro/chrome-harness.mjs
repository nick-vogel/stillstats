// Starts the repo's stub API (apps/site/test/screenshot/stub-api.ts), which serves the built web
// app from apps/web/dist, and a headless Google Chrome driven over the DevTools Protocol. Build the
// web app first: `pnpm --filter @creator-analytics/web build`. Chrome is read from CHROME_PATH, or
// from its default place on macOS, as the repo's browser walk reads it.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The picker's field in the controls bar, as an expression the page evaluates. */
export const FIELD = `document.querySelector('.controls-bar button[aria-label^="Date range,"]')`

/** A button of the open picker by its visible row name, as an expression the page evaluates. */
export const rowNamed = (name) =>
  `[...document.querySelectorAll('[role=dialog] button')].find((b) => b.querySelector('[data-slot="picker-row-label"]')?.textContent.trim() === ${JSON.stringify(name)})`

/** A button of the open picker by its spoken name, as an expression the page evaluates. */
export const buttonLabelled = (name) =>
  `document.querySelector('[role=dialog] button[aria-label=${JSON.stringify(name)}]')`

/** Staging's flag values: production's, with the date range picker on. */
export async function stagingFlags() {
  const file = new URL('../../../../apps/api/flags/staging.json', import.meta.url)
  return JSON.parse(await readFile(file, 'utf8'))
}

/** Runs `body` against a fresh stub API and a fresh headless Chrome, and stops both after it. */
export async function withBrowser(flags, body) {
  const { startStubApi } = await import(
    new URL('../../../../apps/site/test/screenshot/stub-api.ts', import.meta.url).href
  )
  const stub = await startStubApi()
  stub.setFlags(flags)
  const profile = await mkdtemp(join(tmpdir(), 'stillstats-498-repro-'))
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
    let url
    for (let tries = 0; tries < 100 && !url; tries += 1) {
      try {
        const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(
          '\n',
        )
        if (port && path) url = `ws://127.0.0.1:${port}${path}`
      } catch {}
      if (!url) await delay(100)
    }
    if (!url) throw new Error(`Chrome did not start from ${chromePath}`)
    const socket = new WebSocket(url)
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', reject, { once: true })
    })
    let id = 0
    const pending = new Map()
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(String(data))
      if (message.id === undefined) return
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
    })
    const raw = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        id += 1
        pending.set(id, { resolve, reject })
        socket.send(JSON.stringify({ id, method, params, sessionId }))
      })
    const { targetId } = await raw('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true })
    const send = (method, params) => raw(method, params, sessionId)
    await send('Page.enable')
    await send('Runtime.enable')

    const evaluate = async (expression) => {
      const answer = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      })
      if (answer.exceptionDetails) throw new Error(JSON.stringify(answer.exceptionDetails))
      return answer.result.value
    }
    const centreOf = async (expression) => {
      const point = await evaluate(
        `(() => { const e = ${expression}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`,
      )
      if (!point) throw new Error(`Nothing on the page for ${expression}`)
      return point
    }
    const press = async ({ x, y }, clickCount = 1) => {
      const at = { x, y, button: 'left', clickCount }
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })
    }
    const tap = async ({ x, y }) => {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }

    await body({
      evaluate,
      centreOf,
      send,
      /** Opens `path` of the stub at a window size, in `locale`, and waits for the controls bar. */
      async load(path, width, height, { phone = false, locale = 'en-GB' } = {}) {
        await send('Emulation.setLocaleOverride', { locale })
        await send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: phone,
        })
        await send('Emulation.setTouchEmulationEnabled', { enabled: phone })
        await send('Page.navigate', { url: `${stub.origin}${path}` })
        for (let tries = 0; tries < 150; tries += 1) {
          await delay(100)
          try {
            const ready = await evaluate(
              `document.readyState === 'complete' && !!document.querySelector('.controls-bar') && !document.querySelector('[aria-busy="true"]')`,
            )
            if (ready) break
          } catch {}
        }
        await evaluate('document.fonts.ready.then(() => true)')
        await delay(500)
      },
      /** One mouse click on the element `expression` names. */
      async click(expression) {
        const point = await centreOf(expression)
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
        await press(point)
        await delay(400)
      },
      /** A double click at `point`: two presses with no pause, the second with a click count of 2. */
      async doubleClickAt(point) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
        await press(point, 1)
        await press(point, 2)
        await delay(1000)
      },
      /** One tap on the element `expression` names. */
      async tap(expression) {
        await tap(await centreOf(expression))
        await delay(500)
      },
      /** Two taps at `point`, `gap` milliseconds apart. */
      async doubleTapAt(point, gap = 80) {
        await tap(point)
        await delay(gap)
        await tap(point)
        await delay(1000)
      },
    })
    socket.close()
  } finally {
    chrome.kill()
    await stub.close()
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}
