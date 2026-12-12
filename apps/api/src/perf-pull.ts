/**
 * The timing pull (stillstats#393): reads one window of production timing from its three sources,
 * OpenPanel's web and extension events, GlitchTip's transaction groups and the API's own request
 * timings (stillstats#392), into one folder for the speed baseline's method
 * (`docs/performance/baseline.md`). The CLI that runs it is `perf-pull-cli.ts`, whose header holds
 * the run steps.
 */
import { existsSync, statSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { AdminRequestTiming, AdminRequestTimingsAnswer } from '@creator-analytics/api-types'
import { windowCloseAllowanceMs } from './routes/admin-request-timings.ts'

/** The OpenPanel events the baseline reads: the web app's answers and vitals, the extension's figures. */
export const pulledEvents = ['answer_shown', 'web_vital', 'extension_surface_shown'] as const
export type PulledEvent = (typeof pulledEvents)[number]

/** One event as OpenPanel's export answers it, with `includes=properties`. */
export interface OpenPanelEvent {
  id: string
  name: string
  /** ISO, to the millisecond. */
  createdAt: string
  properties: Record<string, unknown>
  [field: string]: unknown
}

export interface OpenPanelSettings {
  /** The API's base, ending in `/api`, from OPENPANEL_API_URL. */
  apiUrl: string
  clientId: string
  clientSecret: string
  projectId: string
}

export interface GlitchTipSettings {
  /** The organization's API base, ending in `/organizations/<slug>`, from GLITCHTIP_API_URL. */
  apiUrl: string
  token: string
}

/** What the CLI runs the pull with. */
export interface PerfPullSettings {
  from: Date
  /** The window's end, left out: `from <= t < to`, as the admin route reads it. */
  to: Date
  /** An absolute path: the folder the pull writes, which must hold no pull's file yet. */
  out: string
  /** The origin whose admin route holds the request timings. */
  target: string
  /** The whole `Cookie` header of a browser signed in as an admin. */
  cookie: string
  openPanel: OpenPanelSettings
  glitchTip: GlitchTipSettings
}

export const perfPullUsage =
  "Usage: pnpm perf:pull --from <day or ISO time> --to <day or ISO time> [--target <origin>] [--out <folder>], with STILLSTATS_SESSION_COOKIE set to an admin's Cookie header; the root script sets the OpenPanel and GlitchTip names from the secrets repo"

const productionOrigin = 'https://stillstats.com'
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

// A day, or a time in UTC to the millisecond at most: the admin route refuses a finer bound.
const boundPattern = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z)?$/

/** A bound as a Date, or undefined for one the pattern refuses or a day the calendar has not. */
function boundOf(text: string | undefined): Date | undefined {
  if (text === undefined || !boundPattern.test(text)) return undefined
  const date = new Date(text.length === 10 ? `${text}T00:00:00.000Z` : text)
  if (Number.isNaN(date.getTime())) return undefined
  // `Date` rolls 2026-02-30 over to March 2 rather than refusing it.
  if (date.toISOString().slice(0, 10) !== text.slice(0, 10)) return undefined
  return date
}

/** The names the pull reads from the environment, each a credential or a host. */
const environmentNames = [
  'STILLSTATS_SESSION_COOKIE',
  'OPENPANEL_API_URL',
  'OPENPANEL_READ_CLIENT_ID',
  'OPENPANEL_READ_CLIENT_SECRET',
  'OPENPANEL_PROJECT_ID',
  'GLITCHTIP_API_URL',
  'GLITCHTIP_API_TOKEN',
] as const

const folderNameOf = (date: Date) => date.toISOString().replaceAll(':', '-')

/**
 * The CLI's settings, from its arguments and the environment, or a usage line naming the setting
 * it refuses, never the setting's value. The credentials and the hosts come from the environment
 * only, so they never show in the process list, the shell history or the repository.
 */
export function perfPullSettingsOf(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  now: Date,
): { ok: true; settings: PerfPullSettings } | { ok: false; usage: string } {
  const refuse = (reason: string) => ({ ok: false as const, usage: `${reason}\n${perfPullUsage}` })
  let values: { from?: string; to?: string; target?: string; out?: string }
  try {
    ;({ values } = parseArgs({
      // pnpm passes on the `--` before a script's arguments.
      args: argv[0] === '--' ? argv.slice(1) : [...argv],
      options: {
        from: { type: 'string' },
        to: { type: 'string' },
        target: { type: 'string' },
        out: { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    }))
  } catch (error) {
    const option = /'(-[^']*)'/.exec((error as Error).message)?.[1]
    return refuse(option ? `Unknown option ${option.split('=')[0]}.` : 'Unknown argument.')
  }
  const from = boundOf(values.from)
  if (!from) return refuse('--from must be a day (2026-12-11) or a UTC time to the millisecond.')
  const to = boundOf(values.to)
  if (!to) return refuse('--to must be a day (2026-12-28) or a UTC time to the millisecond.')
  if (to <= from) return refuse('--to must come after --from.')
  if (to.getTime() > now.getTime() - windowCloseAllowanceMs) {
    return refuse('--to must be at least a minute ago, so every row of the window has landed.')
  }
  let url: URL
  try {
    url = new URL(values.target ?? productionOrigin)
  } catch {
    return refuse("--target must be the API's origin, a URL.")
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHosts.has(url.hostname))) {
    return refuse(
      '--target must be https, or http on this machine only, so the cookie never crosses a network in clear.',
    )
  }
  for (const name of environmentNames) {
    const value = env[name]
    if (!value) return refuse(`${name} must be set.`)
    // `Headers` refuses a value with CR, LF or NUL by throwing an error that quotes the whole value.
    if (/[\r\n\0]/.test(value))
      return refuse(`${name} must be one line, with no line break or NUL.`)
  }
  // Each sends a credential, so each is https, checked before any request.
  for (const name of ['OPENPANEL_API_URL', 'GLITCHTIP_API_URL'] as const) {
    if (!URL.canParse(env[name] ?? '') || new URL(env[name] ?? '').protocol !== 'https:') {
      return refuse(`${name} must be an https URL.`)
    }
  }
  if (values.out === '') return refuse('--out must name a folder.')
  const named = (name: (typeof environmentNames)[number]) => env[name] ?? ''
  const out =
    values.out === undefined
      ? join(
          homedir(),
          '.cache',
          'stillstats',
          'perf',
          `${folderNameOf(from)}--${folderNameOf(to)}`,
        )
      : // pnpm runs the script inside apps/api, so a relative folder resolves against INIT_CWD:
        // the directory pnpm ran from, the repository root through `pnpm perf:pull`.
        isAbsolute(values.out)
        ? values.out
        : resolve(env.INIT_CWD ?? process.cwd(), values.out)
  return {
    ok: true,
    settings: {
      from,
      to,
      out,
      target: url.origin,
      cookie: named('STILLSTATS_SESSION_COOKIE'),
      openPanel: {
        apiUrl: named('OPENPANEL_API_URL'),
        clientId: named('OPENPANEL_READ_CLIENT_ID'),
        clientSecret: named('OPENPANEL_READ_CLIENT_SECRET'),
        projectId: named('OPENPANEL_PROJECT_ID'),
      },
      glitchTip: { apiUrl: named('GLITCHTIP_API_URL'), token: named('GLITCHTIP_API_TOKEN') },
    },
  }
}

/** Each source's requests carry this, since OpenPanel's host refused a request with none. */
const userAgent = 'stillstats-perf-pull'

interface FetchOptions {
  fetch?: typeof globalThis.fetch
  /** The wait before a retry; a test passes one that returns at once. */
  pause?: (ms: number) => Promise<void>
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Statuses worth one more try: a rate limit or a server that is restarting. */
const retried = new Set([429, 502, 503, 504])

/**
 * GETs `url` with `headers`, trying a network error or a retried status again with a growing wait,
 * four tries in all. Any other status that is not 2xx throws `refusal(status)`, which names the
 * credential to check and never the URL, whose host stays out of the terminal. A redirect is a
 * refusal too, never followed, so a credential goes to no host but its own.
 */
async function getJson(
  url: URL,
  headers: Record<string, string>,
  refusal: (status: number) => string,
  { fetch = globalThis.fetch, pause = sleep }: FetchOptions,
): Promise<{ body: unknown; response: Response }> {
  for (let attempt = 1; ; attempt++) {
    let response: Response
    try {
      response = await fetch(url, {
        headers: { ...headers, 'user-agent': userAgent },
        redirect: 'manual',
      })
    } catch (error) {
      if (attempt === 4)
        throw new Error(`${refusal(0)} The request failed: ${(error as Error).name}.`)
      await pause(2_000 * attempt)
      continue
    }
    if (response.ok) return { body: await response.json(), response }
    if (!retried.has(response.status) || attempt === 4) throw new Error(refusal(response.status))
    await pause(2_000 * attempt)
  }
}

/** Runs `work` on every item, at most `limit` at once, and keeps the results in item order. */
async function inPool<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

const pagesUpTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/**
 * How the pull got the whole export: in wide pages; in wide pages with the first page's rows read
 * again one row a page; or one row a page throughout.
 */
export type OpenPanelPaging = 'wide' | 'first page one row a page' | 'one row a page'

export interface PulledOpenPanelEvents {
  events: OpenPanelEvent[]
  /** The export's own count of the event, for every time it holds. */
  totalCount: number
  paging: OpenPanelPaging
  /** The rows the export counts and no paging returned: 0 for a whole export. */
  missing: number
}

/**
 * Every event of one name the project holds, for all time: the export's date filter did not hold
 * on 2026-12-11, so the window is cut from `createdAt` afterwards. OpenPanel's export left rows out
 * of its first page of 100 rows, and of no later page, for each of the three events on 2026-12-11
 * (stillstats#393's probe). So a pull whose distinct ids fall short of the export's count reads the
 * first page again one row a page, and if still short, the whole export one row a page. `paging`
 * and `missing` say which it took and what it still lacks. The export's count is the largest any of
 * its answers gave, since an event sent during the pull raises it and moves every older row a place
 * on, which could take a dropped row out of the first page's reach. So after a one-row-a-page read
 * whose count grew, it reads the new rows at the front and the rows moved past its reach, while each
 * round finds fewer new rows than the last.
 */
export async function pullOpenPanelEvents(
  { apiUrl, clientId, clientSecret, projectId }: OpenPanelSettings,
  event: PulledEvent,
  { pageSize = 100, ...options }: FetchOptions & { pageSize?: number } = {},
): Promise<PulledOpenPanelEvents> {
  const refusal = (status: number) =>
    `OpenPanel answered ${status} to the ${event} export: check OPENPANEL_API_URL, OPENPANEL_READ_CLIENT_ID, OPENPANEL_READ_CLIENT_SECRET and OPENPANEL_PROJECT_ID.`
  const headers = { 'openpanel-client-id': clientId, 'openpanel-client-secret': clientSecret }
  const read = async (limit: number, page: number) => {
    const url = new URL(`${apiUrl.replace(/\/$/, '')}/export/events`)
    url.search = new URLSearchParams({
      projectId,
      event,
      includes: 'properties',
      limit: String(limit),
      page: String(page),
    }).toString()
    const { body } = await getJson(url, headers, refusal, options)
    const answer = body as { meta: { totalCount: number }; data: OpenPanelEvent[] }
    totalCount = Math.max(totalCount, answer.meta.totalCount)
    return answer
  }
  let totalCount = 0
  const byId = new Map<string, OpenPanelEvent>()
  const keep = (rows: readonly OpenPanelEvent[]) => {
    for (const row of rows) byId.set(row.id, row)
  }
  const first = await read(pageSize, 1)
  keep(first.data)
  const widePages = pagesUpTo(Math.ceil(totalCount / pageSize)).slice(1)
  for (const page of await inPool(widePages, 6, (page) => read(pageSize, page))) keep(page.data)
  const readOneRowAPage = async (reach: number) => {
    let before = totalCount
    let lastArrived = Number.POSITIVE_INFINITY
    for (const page of await inPool(pagesUpTo(reach), 6, (page) => read(1, page))) keep(page.data)
    while (byId.size < totalCount && totalCount > before && totalCount - before < lastArrived) {
      lastArrived = totalCount - before
      const arrived = pagesUpTo(lastArrived)
      const pages = [...new Set([...arrived, ...arrived.map((place) => reach + place)])]
      reach += arrived.length
      before = totalCount
      for (const page of await inPool(pages, 6, (page) => read(1, page))) keep(page.data)
    }
  }
  let paging: OpenPanelPaging = 'wide'
  if (byId.size < totalCount) {
    paging = 'first page one row a page'
    await readOneRowAPage(Math.min(pageSize, totalCount))
  }
  if (byId.size < totalCount) {
    paging = 'one row a page'
    await readOneRowAPage(totalCount)
  }
  return {
    events: [...byId.values()],
    totalCount,
    paging,
    missing: Math.max(0, totalCount - byId.size),
  }
}

/**
 * The organization's transaction groups, each a route's count, p50 and p95, as GlitchTip answers
 * them, page by page while its `Link` header names a next page with results. GlitchTip gave no
 * split by date on 2026-12-11, so these cover all the time it keeps, never the window.
 */
export async function pullTransactionGroups(
  { apiUrl, token }: GlitchTipSettings,
  options: FetchOptions = {},
): Promise<unknown[]> {
  const refusal = (status: number) =>
    `GlitchTip answered ${status} to the transaction groups: check GLITCHTIP_API_URL and GLITCHTIP_API_TOKEN.`
  const groups: unknown[] = []
  const origin = new URL(apiUrl).origin
  let url: URL | undefined = new URL(`${apiUrl.replace(/\/$/, '')}/transaction-groups/`)
  url.searchParams.set('limit', '100')
  while (url) {
    const { body, response }: { body: unknown; response: Response } = await getJson(
      url,
      { authorization: `Bearer ${token}` },
      refusal,
      options,
    )
    groups.push(...(body as unknown[]))
    const next = (response.headers.get('link') ?? '')
      .split(',')
      .find((part) => /rel="next"/.test(part) && /results="true"/.test(part))
    const href = next && /<([^>]+)>/.exec(next)?.[1]
    url = href ? new URL(href, url) : undefined
    // The token goes to GlitchTip's own origin only, whatever a Link header names.
    if (url && url.origin !== origin) {
      throw new Error(
        "GlitchTip's next page named another origin than GLITCHTIP_API_URL's; the pull stops there.",
      )
    }
  }
  return groups
}

/** The window cut at each UTC midnight into back-to-back windows, so the route reads a day at most. */
export function utcDayWindowsOf(from: Date, to: Date): { from: Date; to: Date }[] {
  const windows: { from: Date; to: Date }[] = []
  let start = from
  while (start < to) {
    const midnight = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1),
    )
    const end = midnight < to ? midnight : to
    windows.push({ from: start, to: end })
    start = end
  }
  return windows
}

/**
 * Every API request timing in `[from, to)`, read from the admin route a UTC day at a time, oldest
 * first. The route holds the last 30 days. A refusal stops the pull: a 404 is the route's answer to
 * anyone it does not take as an admin, a signed-out cookie included.
 */
export async function pullRequestTimings(
  { target, cookie }: { target: string; cookie: string },
  { from, to }: { from: Date; to: Date },
  options: FetchOptions = {},
): Promise<AdminRequestTiming[]> {
  const refusal = (status: number) =>
    status === 404
      ? "The admin route answered 404: the cookie in STILLSTATS_SESSION_COOKIE is not an admin's signed-in session, or the target runs a release from before stillstats#392."
      : `The admin route answered ${status} to the request timings: check STILLSTATS_SESSION_COOKIE and --target.`
  const timings: AdminRequestTiming[] = []
  for (const day of utcDayWindowsOf(from, to)) {
    const url = new URL('/api/admin/request-timings', target)
    url.search = new URLSearchParams({
      from: day.from.toISOString(),
      to: day.to.toISOString(),
    }).toString()
    const { body } = await getJson(url, { cookie }, refusal, options)
    timings.push(...(body as AdminRequestTimingsAnswer).timings)
  }
  return timings
}

/** What each source held, written beside the sources so a short window shows as short. */
export interface PerfPullManifest {
  from: string
  to: string
  pulledAt: string
  target: string
  openPanel: Record<
    PulledEvent,
    {
      exportCount: number
      pulled: number
      inWindow: number
      paging: OpenPanelPaging
      missing: number
    }
  >
  glitchTip: { groups: number; covers: string }
  requestTimings: { rows: number }
}

/** One pull's files, each written as JSON under its own name. */
export interface PerfPull {
  openPanel: Record<PulledEvent, OpenPanelEvent[]>
  glitchTip: unknown[]
  requestTimings: AdminRequestTiming[]
  manifest: PerfPullManifest
}

// The manifest last, so a folder that holds one holds the whole pull.
const pullFiles = {
  openPanel: 'openpanel.json',
  glitchTip: 'glitchtip.json',
  requestTimings: 'request-timings.json',
  manifest: 'manifest.json',
} as const satisfies Record<keyof PerfPull, string>

/**
 * Why the pull may not write to `out`, or undefined when it may: a file in its place, or a pull's
 * file already in it. The CLI asks before any request, so a long pull is never thrown away.
 */
export function outRefusalOf(out: string): string | undefined {
  if (existsSync(out) && !statSync(out).isDirectory()) {
    return `${out} is a file; name a folder with --out.`
  }
  if (Object.values(pullFiles).some((file) => existsSync(join(out, file)))) {
    return `${out} already holds a pull; name a new --out, so no pull is written over.`
  }
  return undefined
}

/**
 * Reads the window from every source: GlitchTip and the admin route first, since each is quick and
 * a refusal there stops the pull before OpenPanel's long export, then each OpenPanel event, cut to
 * the window by its `createdAt`. `missing` is the OpenPanel rows still lacking after every paging.
 */
export async function perfPull(
  settings: PerfPullSettings,
  {
    log = () => {},
    now = () => new Date(),
    ...options
  }: FetchOptions & { log?: (line: string) => void; now?: () => Date; pageSize?: number } = {},
): Promise<{ pull: PerfPull; missing: number }> {
  const { from, to } = settings
  const glitchTip = await pullTransactionGroups(settings.glitchTip, options)
  log(`GlitchTip: ${glitchTip.length} transaction groups, for all the time it keeps`)
  const requestTimings = await pullRequestTimings(settings, { from, to }, options)
  log(`Admin route: ${requestTimings.length} request timings`)
  const inWindow = ({ createdAt }: OpenPanelEvent) => {
    const time = new Date(createdAt).getTime()
    return time >= from.getTime() && time < to.getTime()
  }
  const openPanel = {} as PerfPull['openPanel']
  const counts = {} as PerfPullManifest['openPanel']
  let missing = 0
  for (const event of pulledEvents) {
    const pulled = await pullOpenPanelEvents(settings.openPanel, event, options)
    openPanel[event] = pulled.events.filter(inWindow)
    counts[event] = {
      exportCount: pulled.totalCount,
      pulled: pulled.events.length,
      inWindow: openPanel[event].length,
      paging: pulled.paging,
      missing: pulled.missing,
    }
    missing += pulled.missing
    log(
      `OpenPanel ${event}: ${pulled.events.length} of ${pulled.totalCount} pulled (${pulled.paging}), ${openPanel[event].length} in the window`,
    )
  }
  const manifest: PerfPullManifest = {
    from: from.toISOString(),
    to: to.toISOString(),
    pulledAt: now().toISOString(),
    target: settings.target,
    openPanel: counts,
    glitchTip: { groups: glitchTip.length, covers: 'all the time GlitchTip keeps, not the window' },
    requestTimings: { rows: requestTimings.length },
  }
  return { pull: { openPanel, glitchTip, requestTimings, manifest }, missing }
}

/** Writes the pull's files, and refuses one that exists, so a rerun never overwrites a pull. */
export async function writePerfPull(out: string, pull: PerfPull): Promise<void> {
  const refusal = outRefusalOf(out)
  if (refusal) throw new Error(refusal)
  await mkdir(out, { recursive: true })
  for (const [key, file] of Object.entries(pullFiles) as [keyof PerfPull, string][]) {
    try {
      await writeFile(join(out, file), `${JSON.stringify(pull[key], null, 2)}\n`, { flag: 'wx' })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error(`${join(out, file)} exists; name a new --out, so no pull is written over.`)
      }
      throw error
    }
  }
}
