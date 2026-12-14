// Finding 1 of pre-pr-review-1.md: on a 320px-wide screen, under a grouping whose last period holds
// an upload, that period's marker sits at the track's right end, half of it past the screen's right
// edge, and the page scrolls sideways. Under Day the same happens only when an upload falls on the
// range's last day.
//
// Run from the repo root (it builds the web app into the ignored apps/web/dist first; pass
// --no-build to reuse a build of this head):
//   node docs/reviews/stillstats-280/repro/sideways-scroll.ts
//
// It runs headless Chrome against the stub API's sample channel, as the browser walk does
// (apps/site/test/screenshot/browser-walk.ts), and needs Google Chrome at CHROME_PATH or in
// /Applications. It prints one JSON line per screen and exits 1 when a screen under a grouping
// scrolls sideways.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sampleChannel } from '../../../../apps/site/test/screenshot/sample-channel.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: repositoryRoot, env, stdio: 'ignore' })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited ${code}`)),
    )
  })
}

async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: object): void; reject(error: Error): void }>()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id === undefined) return
    const call = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
    else call?.resolve(message.result)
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

if (!process.argv.includes('--no-build')) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    RELEASE_CONTENT_ROOT: fileURLToPath(
      new URL('../../../../apps/web/test/fixtures/', import.meta.url),
    ),
    VITE_YOUTUBE_IFRAME_API_URL: '/sample/youtube-iframe-api.js',
  }
  delete env.VITE_OPENPANEL_API_URL
  delete env.VITE_GLITCHTIP_DSN
  await run('pnpm', ['--filter', '@creator-analytics/web', 'build'], env)
}

const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'stillstats-280-'))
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
let broken = 0
try {
  let socketUrl = ''
  for (let attempt = 0; attempt < 100 && !socketUrl; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) socketUrl = `ws://127.0.0.1:${port}${path}`
    } catch {
      await delay(100)
    }
  }
  const browser = await connect(socketUrl)
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const send = (method: string, params?: object) => browser.send(method, params, sessionId)
  const evaluate = async (expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return result.value
  }
  const waitFor = async (expression: string, what: string) => {
    for (let attempt = 0; attempt < 150; attempt++) {
      if ((await evaluate(expression)) === true) return
      await delay(100)
    }
    throw new Error(what)
  }
  await send('Page.enable')
  await send('Runtime.enable')

  const newest =
    (
      (await (
        await fetch(`${stub.origin}/api/channels/${sampleChannel.id}/summary?window=lifetime`)
      ).json()) as { uploads: { publishDay: string }[] }
    ).uploads[0]?.publishDay ?? ''
  const back = new Date(`${newest}T00:00:00Z`)
  back.setUTCDate(back.getUTCDate() - 27)
  // 28 days that end on the newest upload's publish day, so Day has a marker on the last day.
  const endsOnUpload = `?window=custom&from=${back.toISOString().slice(0, 10)}&to=${newest}`
  const on = { release_chart_grouping: true }

  async function screen(
    name: string,
    address: string,
    flags: Record<string, boolean>,
    width: number,
  ) {
    stub.setFlags(flags)
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.navigate', { url: `${stub.origin}/app/${address}` })
    await waitFor(
      `document.querySelectorAll('fieldset.upload-markers .upload-marker').length > 0`,
      `${name}: no upload marker`,
    )
    await delay(800)
    const seen = (await evaluate(`(() => {
      const last = [...document.querySelectorAll('fieldset.upload-markers .upload-marker')].at(-1)
      const box = last.getBoundingClientRect()
      const track = last.parentElement.getBoundingClientRect()
      scrollTo(500, scrollY)
      const sidewaysScroll = scrollX
      scrollTo(0, scrollY)
      return {
        lastMarker: last.getAttribute('aria-label'),
        left: last.style.left,
        markerRight: +box.right.toFixed(1),
        trackRight: +track.right.toFixed(1),
        screen: document.documentElement.clientWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
        sidewaysScroll,
      }
    })()`)) as { screen: number; pageScrollWidth: number }
    console.log(JSON.stringify({ name, width, address, ...seen }))
    return seen.pageScrollWidth > seen.screen
  }

  await screen('Day, flag off, no upload on the last day', '?window=last28', {}, 320)
  await screen('Day, flag off, an upload on the last day', endsOnUpload, {}, 320)
  const grouped = [
    await screen('Week, an upload in the last week', `${endsOnUpload}&group=week`, on, 320),
    await screen('Month on Last 90 days', '?window=last90&group=month', on, 320),
    await screen('Quarter on Last 365 days', '?window=last365&group=quarter', on, 320),
    await screen('Quarter on Lifetime', '?window=lifetime&group=quarter', on, 320),
  ]
  for (const width of [328, 336, 344, 352, 360, 375]) {
    await screen('Quarter on Last 365 days', '?window=last365&group=quarter', on, width)
  }
  // Where the right gutter goes at 320px: each box from the track up, by its right edge.
  await screen('Quarter on Last 365 days', '?window=last365&group=quarter', on, 320)
  console.log(
    JSON.stringify(
      await evaluate(`(() => {
        const chain = []
        for (let up = document.querySelector('fieldset.upload-markers .upload-markers-track'); up && up !== document.documentElement; up = up.parentElement) {
          const box = up.getBoundingClientRect()
          const style = getComputedStyle(up)
          chain.push([up.tagName.toLowerCase() + (up.className ? '.' + String(up.className).split(' ')[0] : ''), +box.left.toFixed(1), +box.right.toFixed(1), 'pad-right ' + style.paddingRight, 'min-width ' + style.minWidth])
        }
        return chain
      })()`),
    ),
  )
  if (grouped.some((scrolls) => scrolls)) broken += 1
  browser.close()
} finally {
  chrome.kill()
  await stub.close()
  await delay(300)
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}
process.exit(broken > 0 ? 1 : 0)
