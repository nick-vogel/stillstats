// The first open of a video and of Audience after a page load, in headless Chrome (stillstats#875).
// It is not in any suite. Build the web app at both commits, from apps/web, then run a part:
//
//   VITE_OPENPANEL_API_URL=https://openpanel.invalid pnpm exec vite build --outDir <folder>
//   node docs/reviews/stillstats-875/repro/lazy-screen-hold.ts <clicks|cost|missing> base=<folder> head=<folder>
//
// `clicks` times the click to the screen's API request and to its figures, medians of 7, each run in
// a new browser context, the builds taking turns. `cost` weighs the initial JavaScript, and what a
// signed-in visit downloads once its first screen is done. `missing` answers 404 for a screen's file,
// as after a deploy, and counts the page's loads.
//
// Limits: the API is the browser walk's stub on this machine, behind a proxy that holds every file
// and answer 40 ms, and the opened screen's own answer for production's median on top. No network
// and no real answer is in the times, and the machine's load moves them.
import { readFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { loadavg } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { connect, delay } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'
import { initialScriptsIn } from '../../../../apps/web/test/initial-javascript.ts'

const [part, ...given] = process.argv.slice(2)
const builds = given.map((each) => {
  const [name = '', folder = ''] = each.split('=')
  return { name, folder: resolve(folder) }
})
const runs = 7
const holdMs = 40

const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
}

/** What the proxy does now: the build it serves, the answer it holds, the file it loses or holds. */
const proxy = {
  folder: '',
  slowAnswer: /^$/,
  slowAnswerMs: 0,
  file: '',
  fileMissing: false,
  fileMs: 0,
  pageLoads: 0,
  fileAsks: 0,
}

const stub = await startStubApi()
const server = createServer((incoming, outgoing) => {
  const { pathname } = new URL(incoming.url ?? '/', 'http://localhost')
  const isFile = /^\/app\/(assets|fonts)\//.test(pathname)
  if (pathname.startsWith('/app/') && !isFile) proxy.pageLoads += 1
  const affected = proxy.file !== '' && pathname.includes(`/${proxy.file}-`)
  if (affected) proxy.fileAsks += 1
  const missing = affected && proxy.fileMissing
  const wait =
    holdMs +
    (affected ? proxy.fileMs : 0) +
    (proxy.slowAnswer.test(incoming.url ?? '') ? proxy.slowAnswerMs : 0)
  setTimeout(() => {
    if (missing) return outgoing.writeHead(404).end()
    if (pathname.startsWith('/app/')) {
      const file = join(proxy.folder, isFile ? pathname.slice('/app/'.length) : 'index.html')
      return outgoing
        .writeHead(200, {
          'content-type': types[extname(file)] ?? 'text/html',
          'cache-control': isFile ? 'public, max-age=31536000, immutable' : 'no-store',
        })
        .end(readFileSync(file))
    }
    const { hostname, port, host } = new URL(stub.origin)
    incoming.pipe(
      request(
        {
          hostname,
          port,
          path: incoming.url,
          method: incoming.method,
          headers: { ...incoming.headers, host },
        },
        (answer) => {
          outgoing.writeHead(answer.statusCode ?? 502, answer.headers)
          answer.pipe(outgoing)
        },
      ),
    )
  }, wait)
})
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

const chrome = await launchChrome('stillstats-lazy-hold-')
const devtools = await connect(await browserSocketUrl(chrome.profile))

/** A new browser context with nothing cached, on the home screen once `ready` is there. */
async function visit(ready: string) {
  const { browserContextId } = (await devtools.send('Target.createBrowserContext')) as {
    browserContextId: string
  }
  const { targetId } = (await devtools.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
    width: 1280,
    height: 900,
  })) as { targetId: string }
  const { sessionId } = (await devtools.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const read = async <Value>(expression: string): Promise<Value> => {
    const answer = (await devtools.send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    )) as { result: { value: Value }; exceptionDetails?: { text: string } }
    if (answer.exceptionDetails) throw new Error(`${expression}: ${answer.exceptionDetails.text}`)
    return answer.result.value
  }
  await devtools.send('Page.navigate', { url: `${origin}/app/` }, sessionId)
  for (let attempt = 0; !(await read<boolean>(`!!(${ready})`)); attempt += 1) {
    if (attempt > 500) throw new Error(`The home screen never showed ${ready}`)
    await delay(20)
  }
  return {
    read,
    close: () => devtools.send('Target.disposeBrowserContext', { browserContextId }),
  }
}

const linkOf = (test: string) =>
  `[...document.querySelectorAll('a')].find((a) => a.offsetParent && ${test})`
const videoLink = linkOf(`a.pathname.includes('/videos/') && a.textContent.trim()`)
const audienceLink = linkOf(`a.textContent.trim() === 'Audience'`)
const videoShown = `document.querySelector('.video-detail')`

const screens = [
  {
    name: 'video',
    link: videoLink,
    answer: /\/api\/channels\/[^/]+\/videos\/[^/?]+/,
    figures: `/[0-9],[0-9]{3}/.test(${videoShown}?.innerText ?? '') && !!${videoShown}.querySelector('svg')`,
    answersMs: [911, 92],
  },
  {
    name: 'audience',
    link: audienceLink,
    answer: /\/audience\?/,
    figures: `/Countries/.test(document.querySelector('.signed-in-screen').innerText) && !document.querySelector('.signed-in-screen [aria-busy="true"]')`,
    answersMs: [725],
  },
]

const sorted = (values: number[]) => values.map(Math.round).sort((a, b) => a - b)
const median = (values: number[]) => sorted(values)[Math.floor(values.length / 2)]
const machineLoad = () => `1-minute load ${loadavg()[0]?.toFixed(1)}`

async function clicks(): Promise<void> {
  for (const screen of screens) {
    for (const ms of screen.answersMs) {
      const timed = new Map(
        builds.map(({ name }) => [name, { request: [] as number[], figures: [] as number[] }]),
      )
      for (let run = 0; run < runs; run += 1) {
        for (const { name, folder } of builds) {
          Object.assign(proxy, { folder, slowAnswer: screen.answer, slowAnswerMs: ms })
          const page = await visit(screen.link)
          await delay(3_000)
          const times = await page.read<{
            request: number
            figures: number
          }>(`new Promise((done) => {
            performance.clearResourceTimings()
            const start = performance.now()
            const look = () => {
              const asked = performance.getEntriesByType('resource').find((e) => ${screen.answer}.test(e.name))
              if (asked?.responseEnd > 0 && ${screen.figures}) {
                done({ request: asked.startTime - start, figures: performance.now() - start })
              } else if (performance.now() - start > 10000) done({ request: NaN, figures: NaN })
              else requestAnimationFrame(look)
            }
            ${screen.link}.click()
            requestAnimationFrame(look)
          })`)
          timed.get(name)?.request.push(times.request)
          timed.get(name)?.figures.push(times.figures)
          await page.close()
        }
      }
      for (const [name, { request: asked, figures }] of timed) {
        console.log(
          `${screen.name}, API ${ms} ms, ${name}: request ${median(asked)} ms, figures ${median(figures)} ms (${sorted(figures).join(' ')}), n ${runs}, ${machineLoad()}`,
        )
      }
    }
  }
}

async function cost(): Promise<void> {
  const weigh = (folder: string, names: string[]) => {
    const files = names.map((name) => readFileSync(join(folder, name)))
    const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0)
    return `${sum(files.map((file) => file.length))} bytes, ${sum(files.map((file) => gzipSync(file).length))} gzipped`
  }
  const inBuild = (url: string) => new URL(url, origin).pathname.replace(/^\/app\//, '')
  for (const { name, folder } of builds) {
    const initial = initialScriptsIn(readFileSync(join(folder, 'index.html'), 'utf8'))
    console.log(`${name}: initial JavaScript ${weigh(folder, initial.map(inBuild))}`)
    Object.assign(proxy, { folder, slowAnswerMs: 0 })
    const page = await visit(videoLink)
    await delay(5_000)
    const loaded = await page.read<string[]>(
      `performance.getEntriesByType('resource').map((e) => e.name).filter((url) => url.includes('/app/assets/') && /\\.(js|css)$/.test(url))`,
    )
    const files = [...new Set(loaded.map(inBuild))]
    console.log(
      `${name}: a home screen left alone for 5 s has loaded ${files.length} scripts and styles, ${weigh(folder, files)}`,
    )
    const screensFiles = files.filter((file) => /\/(VideoDetail|Audience)-/.test(file))
    console.log(`${name}: of them the two screens' ${weigh(folder, screensFiles)}`, screensFiles)
    await page.close()
  }
}

async function missing(): Promise<void> {
  const state = `JSON.stringify({ detail: !!${videoShown}, alert: !!document.querySelector('.chunk-error') })`
  const cases = [
    { name: "the video's file is gone, and nobody clicks", file: 'VideoDetail', gone: true },
    {
      name: "the video's file is gone in the background and back for the click",
      file: 'VideoDetail',
      gone: true,
      back: true,
      click: 'video',
    },
    {
      name: "the video's file is gone, and still gone at the click",
      file: 'VideoDetail',
      gone: true,
      click: 'video',
    },
    {
      name: 'a click 1.5 s into a slow load of a file that is there',
      file: 'VideoDetail',
      fileMs: 2_000,
      early: true,
      click: 'video',
    },
    {
      name: 'a click 1.5 s into a slow load of a file that is gone',
      file: 'VideoDetail',
      gone: true,
      fileMs: 2_000,
      early: true,
      click: 'video',
    },
  ]
  for (const { name, folder } of builds) {
    for (const each of cases) {
      Object.assign(proxy, {
        folder,
        slowAnswerMs: 0,
        file: each.file,
        fileMissing: each.gone ?? false,
        fileMs: each.fileMs ?? 0,
        pageLoads: 0,
        fileAsks: 0,
      })
      const page = await visit(videoLink)
      await delay(each.early ? 1_500 : 4_000)
      const { pageLoads: before, fileAsks: asksBefore } = proxy
      if (each.back) proxy.fileMissing = false
      if (each.click) await page.read(`${videoLink}.click()`)
      await delay(5_000)
      console.log(
        `${name}: ${each.name}: page loads ${before} before the click, ${proxy.pageLoads} after, asks for the file ${asksBefore} and ${proxy.fileAsks}, ${await page.read(state)}`,
      )
      await page.close()
    }
  }
}

try {
  if (part === 'clicks') await clicks()
  else if (part === 'cost') await cost()
  else if (part === 'missing') await missing()
  else throw new Error('Name a part: clicks, cost or missing')
} finally {
  devtools.close()
  chrome.close()
  server.close()
  await stub.close()
}
process.exit(0)
