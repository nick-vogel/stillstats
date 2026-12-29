// Limits: Headless Chrome and the sample channel's fake player show focus, hit testing and
// seek requests. They cannot show live playback or iOS behaviour. Check those on a signed-in
// phone on staging. Use the browser walk's web build (see pre-pr-review-2.md).
// The Chrome connection and sample API setup follow repro-relative-plot-tap-shift.ts.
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

  const viewport = async (width: number, standard = 16) => {
    await send('Page.setFontSizes', { fontSizes: { standard } })
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 812,
      deviceScaleFactor: 2,
      mobile: false,
    })
  }
  const navigate = async (path: string, ready: string) => {
    await send('Page.navigate', { url: 'about:blank' })
    await waitFor("location.href === 'about:blank'", 'reset')
    await send('Page.navigate', { url: `${stub.origin}/app/${path}` })
    await waitFor(ready, path)
    await evaluate('document.fonts.ready.then(() => true)')
    await delay(300)
  }
  const video = () =>
    navigate(
      `videos/${encodeURIComponent(longVideo.id)}`,
      `document.querySelectorAll('.retention-pair [role=slider]').length===2 && [...document.querySelectorAll('iframe')].some(f=>f.title===${JSON.stringify(frameTitle)} && f.stillstatsFakePlayer)`,
    )
  const sliders = "document.querySelectorAll('.retention-pair [role=slider]')"
  const frame = "[...document.querySelectorAll('iframe')].find(f=>f.stillstatsFakePlayer)"
  const rect = async (selector: string) =>
    evaluate<{ x: number; y: number; top: number }>(`(() => {
    const r=(${selector}).getBoundingClientRect()
    return {x:r.x+r.width/2,y:r.y+r.height/2,top:r.top}
  })()`)
  const center = async (selector: string) => {
    await evaluate(`(${selector}).scrollIntoView({block:'center'})`)
    await delay(100)
    return rect(selector)
  }
  if (!process.argv[2] || process.argv[2] === 'tap') {
    const rel = `${sliders}[1]`
    for (const [width, font] of [
      [320, 16],
      [375, 16],
      [639, 16],
      [320, 20],
      [375, 20],
    ] as const) {
      await viewport(width, font)
      await video()
      const before = await center(rel)
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
      await send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: before.x, y: before.top + 12 }],
      })
      await delay(150)
      const shift = (await rect(rel)).top - before.top
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
      await delay(250)
      const time = await evaluate(`${frame}.dataset.time ?? null`)
      const focused = await evaluate(`document.activeElement===${rel}`)
      console.log({ width, font, shift, time, focused })
      if (Math.abs(shift) > 0.5 || !focused || Number(time) <= 0)
        failures.push(`tap at ${width}px, font ${font}px`)
    }
  }
  if (!process.argv[2] || process.argv[2] === 'pending') {
    await viewport(320)
    const other = sampleVideos.findLast((v) => v.format === 'short')
    if (!other) throw new Error('Missing short')
    await navigate(
      'retention?window=lifetime&curves=' +
        [longVideo.id, other.id].map(encodeURIComponent).join(','),
      "document.querySelectorAll('.comparison-pick-remove').length===2 && !!document.querySelector('.comparison-chart svg')",
    )
    await evaluate(`(() => {
      const original = window.fetch.bind(window)
      const wait = new Promise(resolve=>window.resumeRead=resolve)
      window.fetch=async (...args)=>{
        if(String(args[0]?.url ?? args[0]).includes('/retention-curves')){window.waiting=true;await wait}
        return original(...args)
      }
      document.querySelector('.comparison-pick-remove').click()
    })()`)
    await waitFor(
      "window.waiting && document.querySelectorAll('.comparison-pick-remove').length===1",
      'held removal',
    )
    const read = async () => {
      await evaluate(`document.querySelector('.comparison-chart [role=slider]')?.focus()`)
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'End',
        code: 'End',
        windowsVirtualKeyCode: 35,
      })
      await send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'End',
        code: 'End',
        windowsVirtualKeyCode: 35,
      })
      await delay(120)
      return evaluate<{ count: string; card: string; paths: number }>(`({
        count:document.querySelector('.comparison-picked').textContent,
        card:document.querySelector('.comparison-chart .chart-hover-card')?.textContent ?? '',
        paths:document.querySelectorAll('.comparison-chart svg path').length
      })`)
    }
    const pending = await read()
    await evaluate('window.resumeRead()')
    await waitFor(
      "document.querySelectorAll('.comparison-chart svg path').length===1",
      'one curve after release',
    )
    const landed = await read()
    console.log({ pending, landed })
    if (!landed.card.includes(other.title) || landed.card.includes(longVideo.title))
      throw new Error('Invalid settled chart')
    if (
      pending.count !== landed.count ||
      !pending.card.includes(other.title) ||
      pending.card.includes(longVideo.title) ||
      pending.paths !== landed.paths
    )
      failures.push('removed curve still visible')
  }
  if (!process.argv[2] || process.argv[2] === 'mouse') {
    await viewport(375)
    const mouse = (type: string, { x, y }: { x: number; y: number }) =>
      send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }),
      })
    const click = async (where: { x: number; y: number }) => {
      await mouse('mousePressed', where)
      await mouse('mouseReleased', where)
      await delay(120)
    }
    for (const index of [0, 1]) {
      await video()
      const plot = await center(`${sliders}[${index}]`)
      await mouse('mouseMoved', plot)
      await delay(100)
      await click(plot)
      const button = "document.querySelector('.retention-point button')"
      const target = await rect(button)
      const expected = await evaluate(`${frame}.dataset.time`)
      if (Number(expected) <= 0 || !expected) throw new Error('Plot did not seek')
      await evaluate(`${frame}.stillstatsFakePlayer.seekTo(1)`)
      await mouse('mouseMoved', target)
      await delay(120)
      const present = await evaluate(`!!${button}`)
      await click(target)
      const actual = await evaluate(`${frame}.dataset.time`)
      console.log({ index, present, expected, actual })
      if (!present || expected !== actual) failures.push(`mouse from plot ${index} to Go to`)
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
