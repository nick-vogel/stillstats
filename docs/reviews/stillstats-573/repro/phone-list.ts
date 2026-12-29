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
const profile = await mkdtemp(join(tmpdir(), 'break-573-'))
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

  const flags = { release_date_range_picker: true, release_phone_controls: true }
  const phone320 = { ...phone375, width: 320, height: 568 }
  const rows = "!!document.querySelector('.video-list-phone-title')"
  const select = "document.querySelector('.video-list-sort select')"
  const choose = async (sort: string) => {
    await evaluate(`(() => {
      const s = ${select}
      s.value = '${sort}'
      s.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await waitFor(
      `(${select})?.value === '${sort}' && ${rows} && document.querySelector('.video-list-rows').ariaBusy === 'false'`,
      sort,
    )
    await frames()
  }
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await send('Emulation.setLocaleOverride', { locale: 'en-US' })
  await load(flags, '/app/?window=last28', wide720)
  await waitFor("!!document.querySelector('.video-list tbody a')", 'table')
  let paused: string | undefined
  socket.addEventListener('message', ({ data }) => {
    const m = JSON.parse(String(data))
    if (m.method === 'Fetch.requestPaused') paused = m.params.requestId
  })
  await send('Fetch.enable', { patterns: [{ urlPattern: '*PhoneVideoList*.js*' }] })
  await evaluate(
    "document.querySelector('.video-list th[aria-sort] button.sortable-heading').focus()",
  )
  await metrics(phone320)
  for (let i = 0; i < 100 && !paused; i++) await delay(50)
  if (!paused) throw new Error('Phone chunk did not pause')
  const pageSize = "document.querySelector('.video-list .controls select')"
  await evaluate(`(${pageSize}).focus()`)
  if (!(await evaluate(`document.activeElement === ${pageSize}`)))
    throw new Error('Could not focus page size')
  await send('Fetch.continueRequest', { requestId: paused })
  await send('Fetch.disable')
  await waitFor(rows, 'phone rows')
  await frames()
  const focus = await evaluate(
    `({ pageSize: document.activeElement === ${pageSize}, sort: document.activeElement === ${select} })`,
  )
  report('focus', focus, !focus.pageSize)

  await evaluate('document.fonts.ready.then(() => true)')
  const hits = await evaluate(`(() => {
    const li = document.querySelector('.video-list-phone-row')
    li.scrollIntoView({ block: 'center' })
    const r = li.getBoundingClientRect()
    const hit = (y) => document.elementFromPoint(r.left + 20, y)?.closest('a') === li.querySelector('a')
    return { top: hit(r.top + 4), title: hit(r.top + 18), bottom: hit(r.bottom - 5) }
  })()`)
  report('link', hits, !hits.top || !hits.title || !hits.bottom)

  await choose('-subscribersGained')
  await evaluate(`(${select}).scrollIntoView({ block: 'center' })`)
  await frames()
  const label = await evaluate(`(() => {
    const s = ${select}, c = getComputedStyle(s)
    const context = document.createElement('canvas').getContext('2d')
    context.font = c.font
    const text = s.selectedOptions[0].text
    return { text, needed: context.measureText(text).width,
      available: s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) }
  })()`)
  const capture = async () => {
    const box = await evaluate(`(${select}).getBoundingClientRect().toJSON()`)
    const y = box.y + (await evaluate('scrollY'))
    return (
      await send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: box.x, y, width: box.width, height: box.height, scale: 1 },
      })
    ).data
  }
  const normal = await capture()
  await evaluate(`(${select}).style.textOverflow = 'clip'`)
  await frames()
  const overflowStyleChangesImage = normal !== (await capture())
  await evaluate(`(${select}).style.removeProperty('text-overflow')`)
  report(
    'direction',
    { ...label, overflowStyleChangesImage },
    overflowStyleChangesImage && label.needed > label.available,
  )

  const notes = async () =>
    evaluate(
      `Array.from(document.querySelectorAll('.video-list button[aria-label^="About"]'), b => b.ariaLabel)`,
    )
  for (const sort of ['-publishedAt', '-impressions', '-estimatedRevenue']) {
    await choose(sort)
    await evaluate(
      `document.querySelectorAll('.video-list-phone-disclosure[aria-expanded="false"]').forEach(b => b.click())`,
    )
    await frames()
    const phone = [...new Set(await notes())]
    await metrics(wide720)
    await waitFor("!!document.querySelector('.video-list tbody a')", 'wide rows')
    const desktop = await notes()
    if (desktop.length !== 2) throw new Error('Expected both desktop notes')
    report(
      'notes',
      { sort, phone, desktop },
      desktop.some((name: string) => !phone.includes(name)),
    )
    await metrics(phone320)
    await waitFor(rows, 'phone rows')
  }
  for (const size of [phone320, phone375]) {
    await send('Emulation.setLocaleOverride', { locale: 'pt-BR' })
    await load(flags, '/app/?window=last28', size)
    await waitFor(rows, 'dated rows')
    await evaluate('document.fonts.ready.then(() => true)')
    const bounds = await evaluate(`(() => {
      const e = document.querySelector('.video-list-phone-sort-figure span:nth-child(2)')
      const range = document.createRange()
      range.selectNodeContents(e)
      return { date: e.textContent, right: range.getBoundingClientRect().right,
        rowRight: e.closest('li').getBoundingClientRect().right, width: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth }
    })()`)
    report(
      'date',
      bounds,
      bounds.right > bounds.rowRight + 1 || bounds.scrollWidth > bounds.width + 1,
    )
  }
} finally {
  await stub.close()
  chrome.kill()
  await delay(200)
  await rm(profile, { recursive: true, force: true })
}
process.exit(broke ? 1 : 0)
