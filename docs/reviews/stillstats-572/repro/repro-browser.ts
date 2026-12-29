import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
  throw new Error('Chrome did not open DevToolsActivePort')
}

async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const waiters: Array<{
    id: number
    settle: (outcome: { result?: any; error?: unknown }) => void
  }> = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (typeof message.id !== 'number') return
    const index = waiters.findIndex((entry) => entry.id === message.id)
    if (index === -1) return
    const entry = waiters.splice(index, 1)[0]
    entry?.settle(message.error ? { error: message.error } : { result: message.result })
  })
  return {
    send: (method: string, params: object = {}, sessionId?: string) =>
      new Promise<any>((resolve, reject) => {
        nextId += 1
        waiters.push({
          id: nextId,
          settle: ({ result, error }) =>
            error === undefined ? resolve(result) : reject(new Error(JSON.stringify(error))),
        })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      }),
    close: () => socket.close(),
  }
}

const filter = process.argv[2] ?? 'all'
const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_date_range_picker: true, release_phone_controls: true })
const profile = await mkdtemp(join(tmpdir(), 'repro-572-'))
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
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method: string, params?: object) => browser.send(method, params, sessionId)
  const evaluate = async (expression: string) => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? 'eval error')
    }
    return res.result?.value
  }
  await send('Page.enable')
  await send('Runtime.enable')
  const summaryCharts = '.summary-grid [data-card-type="charts"]'

  async function goTo(path: string) {
    await send('Page.navigate', { url: `${stub.origin}${path}` })
    for (let i = 0; i < 80; i++) {
      const ready = await evaluate(`(async () => {
        const scope = [...document.querySelectorAll(${JSON.stringify(summaryCharts)})].find((el) => !el.closest('.placeholders'))
        if (!scope || !scope.querySelector('.metric-chart .chart')) return false
        await document.fonts.ready
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        return true
      })()`)
      if (ready) return
      await delay(100)
    }
    throw new Error(`Timed out on ${path}`)
  }

  if (filter === 'all' || filter === 'groupby') {
    await send('Emulation.setDeviceMetricsOverride', {
      width: 320,
      height: 568,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await goTo('/app/?window=last365&group=quarter')
    await evaluate(`document.querySelector('button.options-sheet-button').click()`)
    await delay(250)
    const read = await evaluate(`(() => {
      const sheet = document.querySelector('[data-slot="chart-options-sheet"]')
      const rg = sheet.querySelector('[data-slot="radio-group"]')
      const r = rg.getBoundingClientRect()
      const radios = [...rg.querySelectorAll('[role="radio"]')].map((el) => {
        const b = el.getBoundingClientRect()
        return { text: el.textContent, right: +b.right.toFixed(1), height: +b.height.toFixed(1) }
      })
      return {
        rgRight: +r.right.toFixed(1),
        rgScrollW: rg.scrollWidth,
        rgClientW: rg.clientWidth,
        quarterRight: radios.at(-1).right,
        minHeight: Math.min(...radios.map((each) => each.height)),
      }
    })()`)
    if (read.rgScrollW > read.rgClientW + 0.5 || read.quarterRight > read.rgRight + 0.5) {
      failures.push(
        `Finding 1 (Group by overflow at 320px): Quarter right ${read.quarterRight} exceeds radio group right ${read.rgRight} (scrollWidth ${read.rgScrollW} > clientWidth ${read.rgClientW})`,
      )
    }
    if (read.minHeight < 43.5) {
      failures.push(
        `Finding 1 (Group by touch target height): radio segment height is ${read.minHeight}px, expected >= 44px`,
      )
    }
  }

  if (filter === 'all' || filter === 'icon') {
    await send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    })
    for (const group of ['week', 'month', 'quarter']) {
      await goTo(`/app/?window=last365&card=engagedViews&group=${group}&chart=aggregate`)
      const read = await evaluate(`(() => {
        const btn = document.querySelector('button.options-sheet-button')
        const svg = btn.querySelector('svg').getBoundingClientRect()
        return { text: btn.textContent, svgW: +svg.width.toFixed(1), svgH: +svg.height.toFixed(1) }
      })()`)
      if (read.svgW < 15.5) {
        failures.push(
          `Finding 2 (OptionsSheetButton icon squish on "${read.text}"): svg width is ${read.svgW}px (height ${read.svgH}px), expected 16px`,
        )
      }
    }
  }

  browser.close()
} finally {
  chrome.kill()
  await delay(300)
  await stub.close()
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}

if (failures.length > 0) {
  for (const line of failures) console.error(line)
  process.exit(1)
}
console.log('PASS')
