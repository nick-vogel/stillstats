// Adversarial pass 2 for stillstats#570 in real headless Chrome, against the built web app served by
// the browser walk's stub API. Build first, then run from the repo root:
//
//   VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-570/repro/phone-bar-chrome-2.ts
//
// Prints one JSON line per probe. Exit code 1 when any probe shows a break.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const wide720 = { width: 720, height: 450, deviceScaleFactor: 1.5, mobile: false }
const phone375 = { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'break-570-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
let broke = false
try {
  let url = ''
  for (let i = 0; i < 100 && !url; i++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) url = `ws://127.0.0.1:${port}${path}`
    } catch {}
    if (!url) await delay(100)
  }
  const socket = new WebSocket(url)
  await new Promise((r) => socket.addEventListener('open', r, { once: true }))
  let id = 0
  const pending = new Map<number, { resolve(value: unknown): void }>()
  socket.addEventListener('message', ({ data }) => {
    const m = JSON.parse(String(data))
    if (typeof m.id === 'number') {
      const call = pending.get(m.id)
      pending.delete(m.id)
      if (call) call.resolve(m.error ? { __error: m.error } : m.result)
    }
  })
  const raw = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<any>((resolve) => {
      id += 1
      pending.set(id, { resolve })
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true })
  const send = (method: string, params?: object) => raw(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')
  const evaluate = async (expression: string) => {
    const r = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails))
    return r.result.value
  }
  const waitFor = async (expression: string, what: string) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return
      await delay(100)
    }
    throw new Error(`timed out: ${what}`)
  }
  const frames = () =>
    evaluate(
      'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150))))',
    )
  const metrics = (m: object) => send('Emulation.setDeviceMetricsOverride', m)
  const active = () =>
    evaluate(`(() => {
      const a = document.activeElement
      return a ? (a.getAttribute('role') ?? a.tagName.toLowerCase()) + '|' + (a.getAttribute('aria-label') ?? a.textContent?.trim().slice(0, 30) ?? '') : null
    })()`)
  const load = async (flags: Record<string, boolean>, path: string, m: object) => {
    stub.setFlags(flags)
    await metrics(m)
    await send('Page.navigate', { url: `${stub.origin}${path}` })
    await waitFor(
      `document.querySelector('.controls-bar') !== null && document.readyState === 'complete'`,
      'bar',
    )
    await frames()
  }
  const report = (probe: string, result: object, isBreak: boolean) => {
    if (isBreak) broke = true
    console.log(JSON.stringify({ probe, break: isBreak, ...result }))
  }

  const formatSel = `[...document.querySelectorAll('.controls-bar select')].find((s) => s.labels?.[0]?.textContent?.trim().startsWith('Format')) ?? null`
  const phone360 = { width: 360, height: 640, deviceScaleFactor: 1.5, mobile: true }

  // B1: Date range and Format share one row at 375 and 360, with the picker on and off.
  for (const picker of [true, false]) {
    for (const [sizeName, size] of [
      ['375', phone375],
      ['360', phone360],
    ] as const) {
      for (const path of [
        '/app/?window=last28',
        '/app/?window=custom&from=2025-01-01&to=2025-12-31',
        '/app/audience?window=last28',
        '/app/audience?window=custom&from=2025-01-01&to=2025-12-31',
      ]) {
        await load({ release_date_range_picker: picker, release_phone_controls: true }, path, size)
        await waitFor(`(${formatSel}) !== null`, 'format select')
        const read = await evaluate(`(() => {
          const bar = document.querySelector('.controls-bar')
          const range = bar.querySelector('.controls-bar-range')
          const fmt = ${formatSel}
          const box = (e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) } }
          const after = [...bar.children].filter((c) => c !== range && !c.contains(fmt)).map((c) => (c.className || c.tagName) + ':' + JSON.stringify(box(c)))
          return { phoneBar: bar.classList.contains('controls-bar-phone'), range: box(range), format: box(fmt.closest('label') ?? fmt), selectClipped: fmt.scrollWidth > fmt.clientWidth + 1, overflow: document.documentElement.scrollWidth > innerWidth + 1, others: after }
        })()`)
        const shared = read.format.top < read.range.bottom && read.range.top < read.format.bottom
        report(
          `Date range and Format share a row at ${sizeName}, picker ${picker ? 'on' : 'off'}, ${path}`,
          { shared, ...read },
          !read.phoneBar || !shared || read.overflow,
        )
      }
    }
  }

  // B2: scrolled past the list's top at 720x450 (sticky bar), then narrowed across 40rem: the heading
  // rows move from under the sticky bar to the window top. And the reverse.
  for (const [from, to, label] of [
    [wide720, phone375, 'narrowing'],
    [phone375, wide720, 'widening'],
  ] as const) {
    await load(
      { release_date_range_picker: true, release_phone_controls: true },
      '/app/?window=last28',
      from,
    )
    await waitFor(`document.querySelector('.video-list-scroll table thead') !== null`, 'list table')
    await evaluate(`(() => {
      const t = document.querySelector('.video-list-scroll table')
      window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 150)
    })()`)
    await frames()
    await metrics(to)
    await evaluate(`(() => {
      const t = document.querySelector('.video-list-scroll table')
      window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 150)
    })()`)
    await frames()
    await frames()
    const read = await evaluate(`(() => {
      const bar = document.querySelector('.controls-bar')
      const t = document.querySelector('.video-list-scroll table')
      const b = bar.getBoundingClientRect()
      return { phoneBar: bar.classList.contains('controls-bar-phone'), barTop: b.top, barBottom: b.bottom, tableTop: t.getBoundingClientRect().top, headTop: t.tHead.querySelector('th').getBoundingClientRect().top }
    })()`)
    const expected = read.phoneBar ? 0 : read.barBottom
    report(
      `video list heading rows after ${label} across 40rem while scrolled past the list`,
      { expected, ...read },
      Math.abs(read.headTop - expected) > 1.5,
    )
  }

  // B3: picker on, phone bar scrolled part way off: the picker opens as its sheet, topmost, inside the window.
  for (const scroll of [0, 40]) {
    await load(
      { release_date_range_picker: true, release_phone_controls: true },
      '/app/?window=last28',
      phone375,
    )
    await waitFor(
      `document.querySelector('.controls-bar [data-slot="date-range-trigger"]') !== null`,
      'trigger',
    )
    await evaluate(`window.scrollTo(0, ${scroll})`)
    await frames()
    await evaluate(
      `document.querySelector('.controls-bar [data-slot="date-range-trigger"]').click()`,
    )
    await frames()
    await frames()
    const read = await evaluate(`(() => {
      const sheet = document.querySelector('.date-picker-sheet')
      const panel = document.querySelector('.date-picker-panel')
      const el = sheet ?? panel
      if (!el) return { opened: false }
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(40, r.height / 2))
      return { opened: true, kind: sheet ? 'sheet' : 'panel', top: r.top, bottom: r.bottom, inside: r.top >= -0.5 && r.bottom <= innerHeight + 0.5, topmost: el.contains(hit), scrollY }
    })()`)
    report(
      `picker opens as its sheet from the phone bar scrolled ${scroll}px`,
      read,
      !read.opened || read.kind !== 'sheet' || !read.inside || !read.topmost,
    )
    await evaluate(
      `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`,
    )
  }

  // B4: the Data through toggletip open, focus inside it, then the window crosses 40rem. With the flag
  // off the line stays mounted; with it on the line moves to its own row. Where does focus land?
  for (const [flag, from, to, label] of [
    [false, wide720, phone375, 'flag off, narrowing'],
    [true, wide720, phone375, 'flag on, narrowing'],
    [true, phone375, wide720, 'flag on, widening'],
  ] as const) {
    await load(
      { release_date_range_picker: true, release_phone_controls: flag },
      '/app/?window=last28',
      from,
    )
    const info = `.controls-bar .processed-line button`
    await waitFor(`document.querySelector('${info}') !== null`, 'info button')
    await evaluate(`document.querySelector('${info}').click()`)
    await frames()
    const opened = await evaluate(`(() => {
      const pop = document.querySelector('[role="dialog"]')
      return { open: pop !== null, focusInPopup: pop !== null && pop.contains(document.activeElement), active: document.activeElement?.tagName ?? null }
    })()`)
    await metrics(to)
    await frames()
    await frames()
    const after = await evaluate(`(() => {
      const a = document.activeElement
      const info = document.querySelector('${info}')
      const pop = document.querySelector('[role="dialog"]')
      return { popupOpen: pop !== null, onInfo: a === info, inPopup: pop !== null && pop.contains(a), active: a ? a.tagName + (a.getAttribute('aria-label') ? '|' + a.getAttribute('aria-label') : '') : null }
    })()`)
    report(
      `Data through toggletip open with focus in it, ${label} across 40rem`,
      { opened, after },
      opened.focusInPopup && !after.onInfo && !after.inPopup,
    )
  }
} finally {
  await stub.close()
  chrome.kill()
  await delay(200)
  await rm(profile, { recursive: true, force: true })
}
process.exit(broke ? 1 : 0)
