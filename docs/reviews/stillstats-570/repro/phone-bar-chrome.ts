// Adversarial repro for stillstats#570 in real headless Chrome, against the built web app served by
// the browser walk's stub API. Build first:
//
//   VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-570/repro/phone-bar-chrome.ts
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

  const switchSel = `.controls-bar input[role="switch"]`
  const infoSel = `.controls-bar .processed-line button`

  // A1 / A1-base: focus the Change switch at 720x450, narrow across 40rem to 375x812.
  for (const phone of [true, false]) {
    await load(
      { release_date_range_picker: true, release_phone_controls: phone },
      '/app/?window=last28',
      wide720,
    )
    await waitFor(`document.querySelector('${switchSel}') !== null`, 'switch')
    await evaluate(`document.querySelector('${switchSel}').focus()`)
    const before = await active()
    await metrics(phone375)
    await frames()
    const phoneBar = await evaluate(`document.querySelector('.controls-bar-phone') !== null`)
    const after = await active()
    const onSwitch = await evaluate(
      `document.activeElement === document.querySelector('${switchSel}')`,
    )
    report(
      `Change switch focus across narrowing at 40rem, release_phone_controls ${phone ? 'on' : 'off'}`,
      { before, after, phoneBar },
      !onSwitch,
    )
  }

  // A3: focus the Change switch at 375x812 (phone bar), widen to 720x450.
  await load(
    { release_date_range_picker: true, release_phone_controls: true },
    '/app/?window=last28',
    phone375,
  )
  await waitFor(`document.querySelector('${switchSel}') !== null`, 'switch')
  await evaluate(`document.querySelector('${switchSel}').focus()`)
  await metrics(wide720)
  await frames()
  report(
    'Change switch focus across widening at 40rem, flag on',
    { after: await active() },
    !(await evaluate(`document.activeElement === document.querySelector('${switchSel}')`)),
  )

  // A2 / A2-base: focus the Data through info button at 720x450, narrow across 40rem.
  for (const phone of [true, false]) {
    await load(
      { release_date_range_picker: true, release_phone_controls: phone },
      '/app/?window=last28',
      wide720,
    )
    await waitFor(`document.querySelector('${infoSel}') !== null`, 'info button')
    await evaluate(`document.querySelector('${infoSel}').focus()`)
    const before = await active()
    await metrics(phone375)
    await frames()
    const onInfo = await evaluate(`document.activeElement === document.querySelector('${infoSel}')`)
    report(
      `Data through info button focus across narrowing at 40rem, release_phone_controls ${phone ? 'on' : 'off'}`,
      { before, after: await active() },
      !onInfo,
    )
  }

  // A2-widen: focus the Data through info button on the phone bar at 375x812, widen across 40rem.
  await load(
    { release_date_range_picker: true, release_phone_controls: true },
    '/app/?window=last28',
    phone375,
  )
  await waitFor(`document.querySelector('${infoSel}') !== null`, 'info button')
  await evaluate(`document.querySelector('${infoSel}').focus()`)
  await metrics(wide720)
  await frames()
  report(
    'Data through info button focus across widening at 40rem, flag on',
    { after: await active() },
    !(await evaluate(`document.activeElement === document.querySelector('${infoSel}')`)),
  )

  // A10: a resize that crosses 40rem twice before a frame draws, with Format's checked segment focused.
  await load(
    { release_date_range_picker: true, release_phone_controls: true },
    '/app/?window=last28&format=short',
    wide720,
  )
  const radio = `.controls-bar [role="radiogroup"] [role="radio"][aria-checked="true"]`
  await waitFor(`document.querySelector('${radio}') !== null`, 'radio')
  await evaluate(`document.querySelector('${radio}').focus()`)
  await metrics(phone375)
  await metrics(wide720)
  await metrics(phone375)
  await frames()
  const flip = await evaluate(`(() => {
    const s = [...document.querySelectorAll('.controls-bar select')].find((e) => e.labels?.[0]?.textContent?.trim().startsWith('Format'))
    return { value: s?.value ?? null, focused: s != null && document.activeElement === s }
  })()`)
  report(
    'Format focus and value across a triple resize in quick succession',
    { flip, after: await active() },
    flip.value !== 'short' || !flip.focused,
  )

  // A11: on the phone bar, scroll the video list's table past the top: its heading rows sit at the top of the window.
  await load(
    { release_date_range_picker: true, release_phone_controls: true },
    '/app/?window=last28',
    phone375,
  )
  await waitFor(`document.querySelector('.video-list-scroll table thead') !== null`, 'list table')
  await evaluate(`(() => {
    const t = document.querySelector('.video-list-scroll table')
    window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 120)
  })()`)
  await frames()
  const held = await evaluate(`(() => {
    const t = document.querySelector('.video-list-scroll table')
    return { tableTop: t.getBoundingClientRect().top, headTop: t.tHead.querySelector('th').getBoundingClientRect().top, barBottom: document.querySelector('.controls-bar').getBoundingClientRect().bottom }
  })()`)
  report(
    'video list heading rows held at the window top under the scrolled-away phone bar',
    held,
    Math.abs(held.headTop) > 1,
  )

  // A12: "Next page" on the phone bar lands the table at the window top, with focus on it.
  const next = await evaluate(`(() => {
    const a = [...document.querySelectorAll('.video-list-pager a')].find((e) => e.textContent.trim() === 'Next page')
    if (!a) return false
    a.click()
    return true
  })()`)
  if (next) {
    await waitFor(`document.activeElement?.tagName === 'TABLE'`, 'table focus after Next page')
    await frames()
    const landed = await evaluate(
      `document.querySelector('.video-list-scroll table').getBoundingClientRect().top`,
    )
    report(
      'Next page on the phone bar lands the table at the window top',
      { landed },
      Math.abs(landed) > 1,
    )
  } else {
    report(
      'Next page on the phone bar lands the table at the window top',
      { notRun: 'no Next page link' },
      false,
    )
  }

  // A13: picker off, custom range on the phone bar: the compact button's Popover opens inside the window and on top.
  await load(
    { release_date_range_picker: false, release_phone_controls: true },
    '/app/?window=custom&from=2025-12-28&to=2026-01-04',
    phone375,
  )
  await evaluate(`window.scrollTo(0, 60)`)
  await frames()
  const opened = await evaluate(`(() => {
    const b = document.querySelector('.controls-bar button[aria-haspopup="dialog"]')
    if (!b) return false
    b.click()
    return true
  })()`)
  await frames()
  const pop = opened
    ? await evaluate(`(() => {
        const d = [...document.querySelectorAll('[role="dialog"]')].find((e) => e.getBoundingClientRect().width > 0)
        if (!d) return null
        const r = d.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(40, r.height / 2))
        return { top: r.top, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth, topmost: d.contains(hit) }
      })()`)
    : null
  report(
    'picker off: custom range Popover from the phone bar opens on top and inside the window',
    { opened, pop },
    opened && (!pop || !pop.inside || !pop.topmost),
  )

  // A9: open the Data through toggletip from the phone bar; is it topmost and inside the window?
  await load(
    { release_date_range_picker: true, release_phone_controls: true },
    '/app/?window=last28',
    phone375,
  )
  await waitFor(`document.querySelector('${infoSel}') !== null`, 'info button')
  await evaluate(`document.querySelector('${infoSel}').click()`)
  await frames()
  const tip = await evaluate(`(() => {
    const d = [...document.querySelectorAll('[role="dialog"]')].find((e) => e.getBoundingClientRect().width > 0)
    if (!d) return null
    const r = d.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return { inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, topmost: d.contains(hit) }
  })()`)
  report(
    'Data through toggletip from the phone bar is topmost and inside the window',
    { tip },
    !tip || !tip.inside || !tip.topmost,
  )

  // A6: horizontal overflow of the phone bar at 320 wide (WCAG reflow width) across ranges and both picker settings.
  for (const picker of [true, false]) {
    for (const path of [
      '/app/?window=last28',
      '/app/?window=last365',
      '/app/?window=custom&from=2025-12-28&to=2026-01-04',
      '/app/audience?window=custom&from=2025-12-28&to=2026-01-04',
    ]) {
      await load({ release_date_range_picker: picker, release_phone_controls: true }, path, {
        width: 320,
        height: 640,
        deviceScaleFactor: 2,
        mobile: true,
      })
      await frames()
      const read = await evaluate(`(() => {
        const bar = document.querySelector('.controls-bar')
        const b = bar.getBoundingClientRect()
        const out = [...bar.querySelectorAll('*')].filter((e) => {
          const r = e.getBoundingClientRect()
          return r.width > 0 && (r.right > b.right + 0.5 || r.left < b.left - 0.5)
        }).map((e) => e.tagName + '.' + [...e.classList].join('.')).slice(0, 4)
        return { phoneBar: bar.classList.contains('controls-bar-phone'), overflow: document.documentElement.scrollWidth > innerWidth + 1, out }
      })()`)
      report(
        `phone bar at 320 wide, picker ${picker ? 'on' : 'off'}, ${path}`,
        read,
        read.overflow || read.out.length > 0,
      )
    }
  }
} finally {
  const exited = new Promise((r) => chrome.once('exit', r))
  chrome.kill()
  await exited
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
process.exit(broke ? 1 : 0)
