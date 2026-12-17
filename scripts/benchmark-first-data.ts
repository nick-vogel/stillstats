/**
 * Reproducible benchmark for time to first data displayed on `/app/` (warm and cold cache) plus
 * direct API latency for `/summary` + `/videos`, `/audience`, and `/videos/:id`.
 *
 * Usage:
 *   pnpm build && node scripts/benchmark-first-data.ts
 *
 * Environment knobs (all optional):
 *   GOOGLE_LATENCY_MS=40   Per-request artificial latency added in front of fake-google
 *   CLIENT_RTT_MS=40       Chrome DevTools emulated network latency
 *   UPLOAD_COUNT=200       Number of uploads seeded on the benchmark channel
 *   CHROME_PATH=...        Path to Chrome/Chromium binary
 */
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const rootRequire = createRequire(join(repoRoot, 'package.json'))
const apiRequire = createRequire(join(repoRoot, 'apps/api/package.json'))

const { PostgreSqlContainer } = await import(rootRequire.resolve('@testcontainers/postgresql'))
const { serve } = await import(apiRequire.resolve('@hono/node-server'))
const { default: pg } = await import(apiRequire.resolve('pg'))
const { jobQueue, migrate, openWebDatabase, startJobRunner } = await import(
  join(repoRoot, 'packages/database/src/index.ts')
)
const { startFakeGoogle } = await import(join(repoRoot, 'packages/fake-google/src/index.ts'))
const { createLogger, recordingReporter } = await import(
  join(repoRoot, 'packages/reporter/src/index.ts')
)
const { parseTokenKeys } = await import(join(repoRoot, 'packages/token-vault/src/index.ts'))
const { createApi } = await import(join(repoRoot, 'apps/api/src/app.ts'))
const { createAuth } = await import(join(repoRoot, 'apps/api/src/auth.ts'))
const { createModules } = await import(join(repoRoot, 'apps/api/src/modules.ts'))
const { connect, giveRevenueConsent, signIn } = await import(
  join(repoRoot, 'apps/api/test/flows.ts')
)

const GOOGLE_LATENCY_MS = Number(process.env.GOOGLE_LATENCY_MS ?? 40)
const CLIENT_RTT_MS = Number(process.env.CLIENT_RTT_MS ?? 40)
const UPLOAD_COUNT = Number(process.env.UPLOAD_COUNT ?? 200)

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((candidate): candidate is string => Boolean(candidate))
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error('No Chrome/Chromium binary found. Set CHROME_PATH to run the browser benchmark.')
}

async function startLatencyProxy(targetUrl: string, delayMs: number) {
  const targetOrigin = new URL(targetUrl).origin
  let requestCount = 0
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    requestCount += 1
    if (delayMs > 0) await new Promise((done) => setTimeout(done, delayMs))
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined
    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (!value || key.toLowerCase() === 'host') continue
      headers.set(key, Array.isArray(value) ? value.join(', ') : value)
    }
    const upstream = await fetch(`${targetOrigin}${req.url ?? '/'}`, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      redirect: 'manual',
    })
    res.statusCode = upstream.status
    upstream.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'transfer-encoding') return
      res.setHeader(key, value)
    })
    res.end(Buffer.from(await upstream.arrayBuffer()))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  return {
    origin: `http://127.0.0.1:${port}`,
    get count() {
      return requestCount
    },
    reset() {
      requestCount = 0
    },
    close: () => new Promise<void>((done) => server.close(() => done())),
  }
}

class CdpClient {
  private ws: WebSocket
  private nextId = 1
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >()
  private listeners = new Map<string, ((params: Record<string, unknown>) => void)[]>()

  constructor(ws: WebSocket) {
    this.ws = ws
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as {
        id?: number
        method?: string
        result?: unknown
        params?: Record<string, unknown>
        error?: { message: string }
      }
      if (msg.id) {
        const entry = this.pending.get(msg.id)
        if (!entry) return
        this.pending.delete(msg.id)
        if (msg.error) entry.reject(new Error(msg.error.message))
        else entry.resolve(msg.result)
      } else if (msg.method && msg.params) {
        for (const listener of this.listeners.get(msg.method) ?? []) listener(msg.params)
      }
    })
  }

  send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    const id = this.nextId++
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, {
        resolve: (value) => resolvePromise(value as T),
        reject: rejectPromise,
      })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method: string, fn: (params: Record<string, unknown>) => void) {
    const list = this.listeners.get(method) ?? []
    list.push(fn)
    this.listeners.set(method, list)
  }

  close() {
    this.ws.close()
  }
}

async function launchChrome() {
  const userDataDir = await mkdtemp(join(tmpdir(), 'stillstats-bench-chrome-'))
  const proc = spawn(
    findChrome(),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const wsUrl = await new Promise<string>((resolveUrl, reject) => {
    let stderr = ''
    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk)
      const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr)
      if (match?.[1]) resolveUrl(match[1])
    })
    proc.on('exit', (code) => reject(new Error(`Chrome exited ${code}: ${stderr}`)))
  })
  const versionUrl = wsUrl
    .replace(/^ws:/, 'http:')
    .replace(/\/devtools\/browser\/.*$/, '/json/list')
  const targets = (await (await fetch(versionUrl)).json()) as {
    type: string
    webSocketDebuggerUrl: string
  }[]
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error('No page target in Chrome')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await once(ws, 'open')
  const cdp = new CdpClient(ws)
  return {
    cdp,
    async close() {
      cdp.close()
      proc.kill('SIGTERM')
      await Promise.race([once(proc, 'exit'), new Promise((done) => setTimeout(done, 1000))])
      await rm(userDataDir, { recursive: true, force: true }).catch(() => {})
    },
  }
}

async function measureBundle() {
  const distAssets = resolve(repoRoot, 'apps/web/dist/assets')
  const files = await readdir(distAssets)
  const indexHtml = await readFile(resolve(repoRoot, 'apps/web/dist/index.html'), 'utf8')
  const entryMatches = [...indexHtml.matchAll(/assets\/([^"']+\.js)/g)].map((match) => match[1])
  let initialJsRaw = 0
  let initialJsGzip = 0
  let totalJsRaw = 0
  for (const file of files) {
    if (!file.endsWith('.js')) continue
    const content = await readFile(join(distAssets, file))
    totalJsRaw += content.length
    if (entryMatches.includes(file)) {
      initialJsRaw += content.length
      initialJsGzip += gzipSync(content).length
    }
  }
  return {
    entryFiles: entryMatches,
    initialJsKB: Number((initialJsRaw / 1024).toFixed(1)),
    initialJsGzipKB: Number((initialJsGzip / 1024).toFixed(1)),
    totalJsKB: Number((totalJsRaw / 1024).toFixed(1)),
  }
}

async function main() {
  const bundle = await measureBundle()
  console.log('BUNDLE:', JSON.stringify(bundle))

  const container = await new PostgreSqlContainer('postgres:18-alpine').start()
  const adminUrl = container.getConnectionUri()
  const dbName = 'bench_db'
  const urlFor = (role?: string, name = dbName) => {
    const url = new URL(adminUrl)
    url.pathname = `/${name}`
    if (role) {
      url.username = role
      url.password = role
    }
    return url.toString()
  }

  const adminPool = new pg.Pool({ connectionString: adminUrl })
  await adminPool.query(`create role app_migrator login createrole password 'app_migrator'`)
  await adminPool.query(`create role app_test login password 'app_test'`)
  await adminPool.query(`create database ${dbName} owner app_migrator`)
  await adminPool.end()

  const migratorPool = new pg.Pool({ connectionString: urlFor('app_migrator') })
  await migrate(migratorPool)
  await migratorPool.end()

  const grantPool = new pg.Pool({ connectionString: urlFor() })
  await grantPool.query('grant app_web, app_worker to app_test')

  const pool = new pg.Pool({ connectionString: urlFor('app_test'), max: 20 })
  const boss = await startJobRunner(pool)
  const web = await openWebDatabase(pool, { jobs: jobQueue(boss) })

  const google = await startFakeGoogle()
  const proxy = await startLatencyProxy(google.youtubeRootUrl, GOOGLE_LATENCY_MS)

  let app: { fetch: (req: Request, env?: unknown) => Promise<Response> | Response } | undefined
  const server = serve({
    fetch: (req: Request, env: unknown) =>
      app ? app.fetch(req, env) : new Response(null, { status: 503 }),
    port: 0,
    hostname: '127.0.0.1',
  })
  await once(server, 'listening')
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const logger = createLogger(() => {})
  const reporter = recordingReporter()
  const auth = await createAuth(web, {
    baseURL: origin,
    secret: 'a benchmark secret that is at least thirty-two characters long',
    google: {
      discoveryUrl: google.discoveryUrl,
      clientId: google.clientId,
      clientSecret: google.clientSecret,
    },
  })
  const modules = createModules({
    baseURL: origin,
    google: {
      clientId: google.clientId,
      clientSecret: google.clientSecret,
      authorizationEndpoint: google.authorizationEndpoint,
      tokenEndpoint: google.tokenEndpoint,
      revocationEndpoint: google.revocationEndpoint,
      riscConfigurationUrl: google.riscConfigurationUrl,
      youtubeRootUrls: {
        data: `${proxy.origin}/`,
        analytics: `${proxy.origin}/`,
        reporting: `${proxy.origin}/`,
      },
    },
    keys: parseTokenKeys(`1:${randomBytes(32).toString('base64')}`),
    identifierKey: randomBytes(32).toString('base64'),
    reporter,
    logger,
  })
  app = createApi({
    database: web,
    auth,
    ...modules,
    support: undefined,
    billing: undefined,
    cloudflareAccess: undefined,
    clientSettings: {
      environment: 'production',
      version: '2026.12.1',
      commit: 'bench',
      releasePath: null,
      openPanelClientId: null,
      flags: {},
    },
    appVersions: new Set(['2026.12.1']),
    adminUserIds: new Set(),
    reporter,
    logger,
    // Skip timing writes so the benchmark measures the same work it measured before stillstats#392.
    timingWriter: { record() {} },
    webRoot: resolve(repoRoot, 'apps/web/dist'),
    siteRoot: resolve(repoRoot, 'apps/site/dist'),
  })

  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const uploads = Array.from({ length: UPLOAD_COUNT }, (_, index) => ({
    videoId: `vid-${String(index + 1).padStart(4, '0')}`,
    title: `Sample Video ${index + 1}`,
    publishedAt: new Date(now - (index + 5) * dayMs).toISOString(),
    engagedViews: 1000 + index * 10,
    views: 1500 + index * 15,
    estimatedRevenue: 12.5 + index * 0.1,
  }))
  const ytChannelId = 'UC-bench-channel'
  google.pickChannel(ytChannelId)
  google.setChannel(ytChannelId, {
    createdAt: '2020-01-01T00:00:00Z',
    title: 'Benchmark Channel',
    handle: '@bench',
    uploads,
  })
  const browser = await signIn({ origin, google } as Parameters<typeof signIn>[0], {
    sub: 'bench-sub-1',
    email: 'bench@example.com',
    name: 'Bench User',
  })
  const connectedUrl = await connect(browser)
  const channelsRes = (await (await browser.fetch('/api/channels')).json()) as {
    channels?: { id: string }[]
  }
  const channelId = channelsRes.channels?.[0]?.id
  if (!channelId) {
    throw new Error(`No channels after connect (${connectedUrl}): ${JSON.stringify(channelsRes)}`)
  }
  await giveRevenueConsent(browser, channelId)

  const clearCache = async () => {
    await grantPool.query('DELETE FROM read_cache')
    proxy.reset()
  }

  const cookies = browser.cookieHeader
    .split('; ')
    .filter(Boolean)
    .map((pair: string) => {
      const idx = pair.indexOf('=')
      return { name: pair.slice(0, idx), value: pair.slice(idx + 1) }
    })

  // 1. Direct API benchmark
  await clearCache()
  const coldApiStart = performance.now()
  const [coldSummary, coldVideos] = await Promise.all([
    browser.fetch(`/api/channels/${channelId}/summary?window=last28`),
    browser.fetch(`/api/channels/${channelId}/videos?window=last28&pageSize=10`),
  ])
  const coldApiMs = performance.now() - coldApiStart
  const coldGoogleCalls = proxy.count
  if (!coldSummary.ok || !coldVideos.ok) {
    throw new Error(`Cold API failed: ${coldSummary.status} ${coldVideos.status}`)
  }

  const warmApiRuns: number[] = []
  for (let i = 0; i < 5; i++) {
    const started = performance.now()
    const [summaryRes, videosRes] = await Promise.all([
      browser.fetch(`/api/channels/${channelId}/summary?window=last28`),
      browser.fetch(`/api/channels/${channelId}/videos?window=last28&pageSize=10`),
    ])
    if (!summaryRes.ok || !videosRes.ok) throw new Error('Warm API failed')
    warmApiRuns.push(performance.now() - started)
  }
  warmApiRuns.sort((a, b) => a - b)

  await clearCache()
  const coldAudStart = performance.now()
  const coldAud = await browser.fetch(`/api/channels/${channelId}/audience?window=last28`)
  const coldAudMs = performance.now() - coldAudStart
  if (!coldAud.ok) throw new Error(`Cold audience failed: ${coldAud.status}`)

  await clearCache()
  const coldVidStart = performance.now()
  const coldVid = await browser.fetch(`/api/channels/${channelId}/videos/vid-0001?window=last28`)
  const coldVidMs = performance.now() - coldVidStart
  if (!coldVid.ok) throw new Error(`Cold videoDetail failed: ${coldVid.status}`)

  // 2. Headless Chrome end-to-end benchmark (navigationStart -> first data displayed)
  const chrome = await launchChrome()
  const { cdp } = chrome
  await cdp.send('Page.enable')
  await cdp.send('Network.enable')
  await cdp.send('Runtime.enable')

  for (const { name, value } of cookies) {
    await cdp.send('Network.setCookie', {
      name,
      value,
      url: origin,
      path: '/',
      httpOnly: true,
    })
  }

  const cspViolations: string[] = []
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      const args = (params.args as { value?: string; description?: string }[] | undefined) ?? []
      const text = args.map((arg) => arg.value ?? arg.description ?? '').join(' ')
      if (text.toLowerCase().includes('content security policy')) cspViolations.push(text)
    }
  })

  async function measureBrowserPage(path: string, selector: string, rttMs: number) {
    await cdp.send('Network.clearBrowserCache')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: rttMs,
      downloadThroughput: (10 * 1024 * 1024) / 8,
      uploadThroughput: (5 * 1024 * 1024) / 8,
    })
    const requests: string[] = []
    cdp.on('Network.requestWillBeSent', (params) => {
      const request = params.request as { url: string; method: string }
      const url = new URL(request.url)
      if (url.pathname.startsWith('/api/')) requests.push(`${request.method} ${url.pathname}`)
    })

    await cdp.send('Page.navigate', { url: 'about:blank' })
    await new Promise((done) => setTimeout(done, 50))
    requests.length = 0
    await cdp.send('Page.navigate', { url: `${origin}${path}` })

    const evaluated = await cdp.send<{
      exceptionDetails?: { text: string; exception?: { description?: string } }
      result: { value: { firstDataMs: number; listMs: number; cardsMs: number | null } }
    }>('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `new Promise((resolve, reject) => {
        const deadline = Date.now() + 30000
        let firstDataMs = null
        let listMs = null
        let cardsMs = null
        const check = () => {
          const listEl = document.querySelector(${JSON.stringify(selector)})
          const cardsEl = document.querySelector('.cards:not([aria-busy="true"]) .card-value, [data-slot="card"] dd, dl dd')
          const now = performance.now()
          if (listEl && listMs === null) listMs = now
          if (cardsEl && cardsMs === null) cardsMs = now
          if ((listEl || cardsEl) && firstDataMs === null) firstDataMs = now
          if (listMs !== null) {
            resolve({ firstDataMs: Math.round(firstDataMs), listMs: Math.round(listMs), cardsMs: cardsMs ? Math.round(cardsMs) : null })
            return
          }
          if (Date.now() > deadline) {
            reject(new Error('Timeout waiting for ' + ${JSON.stringify(selector)}))
            return
          }
          requestAnimationFrame(check)
        }
        check()
      })`,
    })
    if (evaluated.exceptionDetails) {
      throw new Error(
        `${evaluated.exceptionDetails.text}: ${evaluated.exceptionDetails.exception?.description ?? ''}`,
      )
    }
    return { ...evaluated.result.value, apiRequests: [...requests] }
  }

  await clearCache()
  const browserCold = await measureBrowserPage('/app/', 'tbody tr th a', CLIENT_RTT_MS)

  const warmBrowserRuns: number[] = []
  let warmApiReqs: string[] = []
  for (let i = 0; i < 3; i++) {
    const run = await measureBrowserPage('/app/', 'tbody tr th a', CLIENT_RTT_MS)
    warmBrowserRuns.push(run.listMs)
    warmApiReqs = run.apiRequests
  }
  warmBrowserRuns.sort((a, b) => a - b)

  console.log(
    'RESULTS:',
    JSON.stringify(
      {
        config: { GOOGLE_LATENCY_MS, CLIENT_RTT_MS, UPLOAD_COUNT },
        api: {
          coldSummaryPlusVideosMs: Math.round(coldApiMs),
          coldGoogleCalls,
          warmSummaryPlusVideosMedianMs: Math.round(warmApiRuns[2] ?? 0),
          coldAudienceMs: Math.round(coldAudMs),
          coldVideoDetailMs: Math.round(coldVidMs),
        },
        browser: {
          coldAppLoadMs: browserCold.listMs,
          coldFirstDataMs: browserCold.firstDataMs,
          warmAppLoadMedianMs: warmBrowserRuns[1],
          warmAppLoadRunsMs: warmBrowserRuns,
          warmApiRequests: warmApiReqs,
          cspViolations,
        },
      },
      null,
      2,
    ),
  )

  await chrome.close()
  server.close()
  await proxy.close()
  await google.close()
  await boss.stop({ graceful: false })
  await pool.end()
  await grantPool.end()
  await container.stop()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
