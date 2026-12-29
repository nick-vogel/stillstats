/**
 * The cold-cache walk (creator-analytics#1055): requests every read each budget screen makes, in
 * every preset window, once with the channel's read cache cleared and once warm, and keeps each
 * request's timing from its `Server-Timing` header. The CLI that runs it is
 * `cold-cache-walk-cli.ts`, whose header holds the run steps.
 */
import { writeFile } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import {
  type VideoListAnswer,
  type VideoWindow,
  videoWindows,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import { isInternalId } from '@creator-analytics/database'
import type { ReadCacheResult } from '@creator-analytics/reporter'
import { isOneOf } from './one-of.ts'

/** One read of a request, as its `Server-Timing` header names it. */
export interface WalkRead {
  name: string
  cache: ReadCacheResult
  googleMs: number
  databaseMs: number
}

/** A request's total and its reads, from its `Server-Timing` header. */
export interface HeaderTiming {
  /** Null when the answer carried no header. */
  totalMs: number | null
  reads: WalkRead[]
}

interface TimingEntry {
  name: string
  description: string | undefined
  durationMs: number
}

function entriesOf(header: string): TimingEntry[] {
  return header.split(',').map((entry) => {
    const [name = '', ...parameters] = entry.trim().split(';')
    const parameter = (key: string) =>
      parameters.find((part) => part.startsWith(`${key}=`))?.slice(key.length + 1)
    return {
      name,
      description: parameter('desc')?.replace(/^"|"$/g, ''),
      durationMs: Number(parameter('dur')),
    }
  })
}

/**
 * Reads the header `serverTimingOf` (`request-timing.ts`) writes: `total`, then a `read<i>-google`
 * and a `read<i>-db` entry for each read, each description the read's name, its cache result and
 * where the time went. The stored history's `history<i>-db` entries are no gateway read, and stay out.
 */
export function timingOfServerTiming(header: string | null): HeaderTiming {
  if (header === null) return { totalMs: null, reads: [] }
  const entries = entriesOf(header)
  const total = entries.find(({ name }) => name === 'total')
  const reads: WalkRead[] = []
  for (const google of entries.filter(({ name }) => /^read\d+-google$/.test(name))) {
    const [name = '', cache] = (google.description ?? '').split(' ')
    const database = entries.find(
      ({ name: other }) => other === google.name.replace(/-google$/, '-db'),
    )
    reads.push({
      name,
      cache: cache === 'hit' || cache === 'stale' ? cache : 'miss',
      googleMs: google.durationMs,
      databaseMs: database?.durationMs ?? Number.NaN,
    })
  }
  return { totalMs: total ? total.durationMs : null, reads }
}

/** The read a step makes, one per route the budget screens call on opening. */
export type WalkReadName =
  | 'summary'
  | 'videoList'
  | 'videoDetail'
  | 'audience'
  | 'retentionCurves'
  | 'retentionPicker'

/** A preset window: every window a route takes but a custom range, which has no fixed value. */
export type PresetWindow = Exclude<VideoWindow, 'custom'>

/** One request of a pass: the screen that makes it, its read, its route and its query. */
export interface WalkStep {
  /** The web app's route template, as #1053 names it. */
  screen: '/app/' | '/app/videos/:id' | '/app/audience' | '/app/retention'
  read: WalkReadName
  /** The API's route template. The walk fills in the ids, and never writes them. */
  route: string
  /** Null for the retention comparison, which takes no window. */
  window: PresetWindow | null
  /** The query string, with no leading `?`, the window alone, left to the API's defaults else. */
  query: string
}

const channelRoute = '/api/channels/:channelId'
const presetWindows = videoWindows.filter((window): window is PresetWindow => window !== 'custom')

/**
 * Every request of one pass, in order: for each preset window, the channel screen's summary (in a
 * window the summary takes, lifetime and the calendar windows) and video list, a video's detail,
 * and Audience (calendar windows only); then the retention comparison once, its curves with no
 * picks and its picker's list. The windows come from the api-types lists, so a new one is walked
 * with no edit here.
 */
export function walkStepsOf(): WalkStep[] {
  const steps: WalkStep[] = []
  for (const window of presetWindows) {
    const query = `window=${window}`
    const afterPublish = isOneOf(windowsAfterPublish, window)
    if (!afterPublish) {
      steps.push({
        screen: '/app/',
        read: 'summary',
        route: `${channelRoute}/summary`,
        window,
        query,
      })
    }
    steps.push({
      screen: '/app/',
      read: 'videoList',
      route: `${channelRoute}/videos`,
      window,
      query,
    })
    steps.push({
      screen: '/app/videos/:id',
      read: 'videoDetail',
      route: `${channelRoute}/videos/:videoId`,
      window,
      query,
    })
    if (!afterPublish && window !== 'lifetime') {
      steps.push({
        screen: '/app/audience',
        read: 'audience',
        route: `${channelRoute}/audience`,
        window,
        query,
      })
    }
  }
  steps.push(
    {
      screen: '/app/retention',
      read: 'retentionCurves',
      route: `${channelRoute}/retention-curves`,
      window: null,
      query: '',
    },
    {
      screen: '/app/retention',
      read: 'retentionPicker',
      route: `${channelRoute}/videos`,
      window: null,
      query: 'window=lifetime&withRetentionCurve=true&sort=-publishedAt',
    },
  )
  return steps
}

/**
 * The one statement that clears the channel's read cache, for Nick to run as the superuser in the
 * staging database terminal: no app role sees those rows outside the channel's own scope, and the
 * walk holds no database credential. Throws on anything but a uuid, so the statement holds nothing
 * but the id.
 */
export function cacheClearSqlOf(channelId: string): string {
  if (!isInternalId(channelId)) {
    throw new Error('The channel must be an internal channel id, a uuid')
  }
  return `DELETE FROM read_cache WHERE channel_id = '${channelId}';`
}

/**
 * The one statement that moves the channel's read cache back by `hours`, as if the creator came
 * back that much later: a value past its cache window answers stale or misses, as each read's
 * windows say (ADR 0025). Fetched and expiry times move together, so every row keeps within the
 * read cache's 24-hour constraint. Nick runs it as the superuser, as with `cacheClearSqlOf`.
 */
export function cacheAgeSqlOf(channelId: string, hours: number): string {
  if (!isInternalId(channelId)) {
    throw new Error('The channel must be an internal channel id, a uuid')
  }
  if (!isAgeHours(hours)) throw new Error('The age must be a whole number of hours, 1 to 22')
  const interval = `interval '${hours} hours'`
  return `UPDATE read_cache SET fetched_at = fetched_at - ${interval}, expires_at = expires_at - ${interval} WHERE channel_id = '${channelId}';`
}

/** 1 to 22 whole hours: an age of 23 or more expires every row, which is the clear. */
const isAgeHours = (hours: number) => Number.isInteger(hours) && hours >= 1 && hours <= 22

/** A pass over every step: `cold` after a clear, `fill` before an age, `aged` after it. */
export type WalkPass = 'cold' | 'fill' | 'aged' | 'warm'

/** The statement Nick runs before the timed pass, what it does, and the pass it starts. */
export interface CachePreparation {
  statement: string
  /** Such as "to clear the channel's read cache". */
  purpose: string
  nextPass: WalkPass
}

/** The credentials the walk sends on every request. It writes neither anywhere. */
export interface WalkCredentials {
  /** The whole `Cookie` header value of a signed-in browser. */
  cookie: string
  /** Staging's Cloudflare Access service token; a local API needs none. */
  access?: { clientId: string; clientSecret: string }
}

/** One request's timing. It names the route's template, never an address, an id or a credential. */
export interface WalkTiming {
  pass: WalkPass
  screen: WalkStep['screen']
  read: WalkReadName
  route: string
  window: PresetWindow | null
  /** The answer's status, or `skipped` for a video's detail when no list named a video. */
  status: number | 'skipped'
  /** The walk's own clock from the request to the answer's last byte, a trip `totalMs` leaves out. */
  elapsedMs: number | null
  /** The header's `total`, the API's own time; null with no header. */
  totalMs: number | null
  reads: WalkRead[]
}

/** The walk's output file. */
export interface WalkFile {
  /** The target's origin. */
  target: string
  startedAt: string
  finishedAt: string
  timings: WalkTiming[]
}

export interface WalkOptions {
  /** The API's origin, such as `https://staging.stillstats.com` or `http://localhost:3000`. */
  target: string
  /** The internal channel id. */
  channelId: string
  credentials: WalkCredentials
  /**
   * Unset, the walk clears the cache and times a cold pass. Set, it fills the cache with a pass,
   * moves it back by these hours, and times an aged pass.
   */
  ageHours?: number | undefined
  /** Gets the clear or age statement, and resolves once it has run. The walk runs nothing itself. */
  prepareCache: (preparation: CachePreparation) => Promise<void>
  /** One progress line per request. */
  log: (line: string) => void
  fetch?: typeof globalThis.fetch
}

/** Why the target refused the first request, naming the credential, never its value. */
function refusalOf(status: number, credentials: WalkCredentials): string | undefined {
  if (status === 401) {
    return 'The target answered 401 to the first request: the session cookie in STILLSTATS_SESSION_COOKIE is signed out or expired. Copy a fresh one from the browser.'
  }
  if (status === 403) {
    return credentials.access
      ? 'The target answered 403 to the first request: it refused the Access service token in CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET.'
      : 'The target answered 403 to the first request: it needs the Access service token in CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET.'
  }
  if (status >= 300 && status < 400) {
    return `The target answered ${status} to the first request, a redirect to sign in: Cloudflare Access did not accept a service token. Check CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET in the local env, which pnpm env:check reports.`
  }
  return undefined
}

const msOf = (ms: number | null) => (ms === null ? 'no total' : `total ${ms} ms`)

/**
 * Clears the channel's read cache through `prepareCache`, once, then walks every step of
 * `walkStepsOf` as the cold pass and again as the warm pass, one request at a time. With
 * `ageHours`, it walks a fill pass first, ages the cache through `prepareCache` in place of the
 * clear, and walks the aged pass in place of the cold one. A video's detail reads the first video
 * of the first pass's first video list, in every pass. A 401, a 403 or a redirect on the first
 * request stops the walk, as every later timing would be a refusal's; any other answer is recorded
 * with its status, and the walk goes on.
 */
export async function walk({
  target,
  channelId,
  credentials,
  ageHours,
  prepareCache,
  log,
  fetch = globalThis.fetch,
}: WalkOptions): Promise<WalkFile> {
  const origin = new URL(target).origin
  const steps = walkStepsOf()
  const headers = new Headers({ cookie: credentials.cookie })
  if (credentials.access) {
    headers.set('cf-access-client-id', credentials.access.clientId)
    headers.set('cf-access-client-secret', credentials.access.clientSecret)
  }
  const preparation: CachePreparation =
    ageHours === undefined
      ? {
          statement: cacheClearSqlOf(channelId),
          purpose: "to clear the channel's read cache",
          nextPass: 'cold',
        }
      : {
          statement: cacheAgeSqlOf(channelId, ageHours),
          purpose: `to move the channel's read cache back by ${ageHours} hours`,
          nextPass: 'aged',
        }
  const passes: WalkPass[] = ageHours === undefined ? ['cold', 'warm'] : ['fill', 'aged', 'warm']
  const startedAt = new Date().toISOString()
  const timings: WalkTiming[] = []
  let videoId: string | undefined
  let listAnswered = false
  for (const pass of passes) {
    if (pass === preparation.nextPass) await prepareCache(preparation)
    for (const step of steps) {
      const { screen, read, route, window, query } = step
      if (read === 'videoDetail' && videoId === undefined) {
        timings.push({
          pass,
          screen,
          read,
          route,
          window,
          status: 'skipped',
          elapsedMs: null,
          totalMs: null,
          reads: [],
        })
        const reason = listAnswered ? 'the channel lists no video' : 'no video list answered'
        log(`${pass} ${screen} ${read} ${window} skipped: ${reason}`)
        continue
      }
      const path = route
        .replace(':channelId', encodeURIComponent(channelId))
        .replace(':videoId', encodeURIComponent(videoId ?? ''))
      const url = new URL(query ? `${path}?${query}` : path, origin)
      const started = performance.now()
      const response = await fetch(url, { headers, redirect: 'manual' })
      const body = await response.text()
      const elapsedMs = performance.now() - started
      if (timings.length === 0) {
        const refusal = refusalOf(response.status, credentials)
        if (refusal) throw new Error(refusal)
      }
      if (pass === passes[0] && read === 'videoList' && videoId === undefined && response.ok) {
        listAnswered = true
        videoId = (JSON.parse(body) as VideoListAnswer).videos[0]?.id
      }
      const { totalMs, reads } = timingOfServerTiming(response.headers.get('server-timing'))
      timings.push({
        pass,
        screen,
        read,
        route,
        window,
        status: response.status,
        elapsedMs,
        totalMs,
        reads,
      })
      log(`${pass} ${screen} ${read} ${window ?? 'no window'} ${response.status} ${msOf(totalMs)}`)
    }
  }
  return { target: origin, startedAt, finishedAt: new Date().toISOString(), timings }
}

/** Writes the walk's file, and refuses one that exists, so a rerun never overwrites a baseline. */
export function writeWalkFile(path: string, file: WalkFile): Promise<void> {
  return writeFile(path, `${JSON.stringify(file, null, 2)}\n`, { flag: 'wx' })
}

/** What the CLI runs the walk with. */
export interface WalkSettings {
  channelId: string
  target: string
  /** An absolute path. */
  out: string
  credentials: WalkCredentials
  /** Set, the walk times an aged pass in place of the cold one. */
  ageHours?: number
}

export const walkUsage =
  "Usage: pnpm cold-cache-walk --channel <internal channel id> --target <origin> --out <file> [--age-hours <1 to 22>], with STILLSTATS_SESSION_COOKIE set; the root script sets staging's Access token from the secrets repo"

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

/** The origin `--target` names, or why a tool that sends the session cookie refuses it. */
export function targetOriginOf(target: string): { origin: string } | { refusal: string } {
  if (!URL.canParse(target)) return { refusal: "--target must be the API's origin, a URL." }
  const { protocol, hostname, origin } = new URL(target)
  if (protocol !== 'https:' && !(protocol === 'http:' && localHosts.has(hostname))) {
    return {
      refusal:
        '--target must be https, or http on this machine only, so the cookie never crosses a network in clear.',
    }
  }
  return { origin }
}

// The one origin behind staging's Access application. `pnpm cold-cache-walk` always sets the token
// from the secrets repo, so the walk sends it nowhere else, whatever `--target` names.
const stagingOrigin = 'https://staging.stillstats.com'

/**
 * The CLI's settings, from its arguments and the environment, or a usage line naming the setting
 * it refuses, never the setting's value. The credentials come from the environment only, so they
 * never show in the process list or the shell history.
 */
export function walkSettingsOf(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): { ok: true; settings: WalkSettings } | { ok: false; usage: string } {
  const refuse = (reason: string) => ({ ok: false as const, usage: `${reason}\n${walkUsage}` })
  let values: { channel?: string; target?: string; out?: string; 'age-hours'?: string }
  try {
    ;({ values } = parseArgs({
      // pnpm passes on the `--` before a script's arguments.
      args: argv[0] === '--' ? argv.slice(1) : [...argv],
      options: {
        channel: { type: 'string' },
        target: { type: 'string' },
        out: { type: 'string' },
        'age-hours': { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    }))
  } catch (error) {
    const option = /'(-[^']*)'/.exec((error as Error).message)?.[1]
    return refuse(option ? `Unknown option ${option.split('=')[0]}.` : 'Unknown argument.')
  }
  const { channel, target, out, 'age-hours': age } = values
  if (!channel || !isInternalId(channel)) {
    return refuse('--channel must be the internal channel id, a uuid.')
  }
  const checked = targetOriginOf(target ?? '')
  if ('refusal' in checked) return refuse(checked.refusal)
  const { origin } = checked
  if (!out) return refuse('--out must name the file to write.')
  const ageHours = age === undefined ? undefined : Number(age)
  if (ageHours !== undefined && (!/^\d+$/.test(age ?? '') || !isAgeHours(ageHours))) {
    return refuse('--age-hours must be a whole number of hours, 1 to 22.')
  }
  const cookie = env.STILLSTATS_SESSION_COOKIE
  if (!cookie)
    return refuse(
      "STILLSTATS_SESSION_COOKIE must hold the signed-in browser's whole Cookie header.",
    )
  const clientId = env.CF_ACCESS_CLIENT_ID
  const clientSecret = env.CF_ACCESS_CLIENT_SECRET
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    return refuse('CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET must both be set, or neither.')
  }
  // `Headers` refuses a value with CR, LF or NUL by throwing an error that quotes the whole value.
  for (const [name, value] of [
    ['STILLSTATS_SESSION_COOKIE', cookie],
    ['CF_ACCESS_CLIENT_ID', clientId],
    ['CF_ACCESS_CLIENT_SECRET', clientSecret],
  ] as const) {
    if (value && /[\r\n\0]/.test(value)) {
      return refuse(`${name} must be one line, with no line break or NUL.`)
    }
  }
  return {
    ok: true,
    settings: {
      channelId: channel,
      target: origin,
      // pnpm runs the script inside apps/api, so a relative file resolves against INIT_CWD: the
      // directory pnpm ran from, or the repository root through `pnpm cold-cache-walk`, whose
      // wrapper starts the inner pnpm there.
      out: isAbsolute(out) ? out : resolve(env.INIT_CWD ?? process.cwd(), out),
      credentials: {
        cookie,
        ...(clientId &&
          clientSecret &&
          origin === stagingOrigin && { access: { clientId, clientSecret } }),
      },
      ...(ageHours !== undefined && { ageHours }),
    },
  }
}

/**
 * Prints the clear or age statement and how to run it, and resolves when Nick presses Enter, once
 * it has run. It runs nothing itself.
 */
export async function promptPrepare(
  { statement, purpose, nextPass }: CachePreparation,
  { input, output }: { input: NodeJS.ReadableStream; output: NodeJS.WritableStream },
): Promise<void> {
  const lines = createInterface({ input, output, terminal: false })
  try {
    output.write(
      `Run this as the superuser in the staging database terminal, ${purpose}:\n\n  ${statement}\n\n`,
    )
    await lines.question(`Press Enter once it has run, to start the ${nextPass} pass. `)
    output.write('\n')
  } finally {
    lines.close()
  }
}
