// Adversarial pass (stillstats#831): the history part of a warm video list, base against head.
// It times the work historyPartOf in apps/api/src/video-list.ts does per request, on the real module
// at HEAD and on the base's apps/api/src/video-history.ts (written by `git show` into a temporary
// folder, its import specifiers pointed at the same packages), alternated in one process:
// newestHistoryAverageOf over every upload, then videoReachOf for each upload's counted days. The
// held set is what readVideoHistory returns: the held days over the span of every upload's window.
// Run from the repo root:
//   node docs/reviews/stillstats-831/repro/after-publish-held-scan.ts
// Each line: the window, the uploads, the history days, then base and head medians in ms, and head
// over base. It exits 1 when head is slower than base by more than 2x on any window after publish.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '../../../..')
const base = execFileSync('git', ['merge-base', 'origin/main', 'HEAD'], { cwd: root })
  .toString()
  .trim()
const apiSrc = join(root, 'apps/api/src')

function packageEntry(name: string): string {
  const folder = join(root, 'apps/api/node_modules', name)
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
  const entry = typeof pkg.exports === 'string' ? pkg.exports : pkg.exports['.']
  return pathToFileURL(join(folder, typeof entry === 'string' ? entry : entry.default)).href
}

const baseSource = execFileSync('git', ['show', `${base}:apps/api/src/video-history.ts`], {
  cwd: root,
})
  .toString()
  .replace(/from '(@creator-analytics\/[\w-]+)'/g, (_, name) => `from '${packageEntry(name)}'`)
  .replace(
    /from 'drizzle-orm'/g,
    () =>
      `from '${pathToFileURL(createRequire(join(apiSrc, 'x.ts')).resolve('drizzle-orm')).href}'`,
  )
  .replace(
    /from '\.\/([\w-]+\.ts)'/g,
    (_, file) => `from '${pathToFileURL(join(apiSrc, file)).href}'`,
  )
const folder = mkdtempSync(join(tmpdir(), 'stillstats-831-base-'))
writeFileSync(join(folder, 'video-history.ts'), baseSource)

const head = await import(pathToFileURL(join(apiSrc, 'video-history.ts')).href)
const old = await import(pathToFileURL(join(folder, 'video-history.ts')).href)
const { addDays } = await import(packageEntry('@creator-analytics/api-types'))

type Window = 'first1' | 'first7' | 'first28' | 'last28' | 'lifetime'

function scenario(window: Window, uploadCount: number, historyDays: number) {
  const historyStart = '2024-01-01'
  const newestDay = addDays(historyStart, historyDays - 1)
  const uploads = Array.from({ length: uploadCount }, (_, i) => {
    const publishDay = addDays(historyStart, Math.floor((i * historyDays) / uploadCount))
    return {
      video: {
        id: `video-${i}`,
        publishedAt: `${publishDay}T15:00:00Z`,
        privacy: 'public',
        scheduled: false,
        format: 'long',
      },
      publishDay,
      sources: [
        { type: 'YT_SEARCH', impressions: 100 + i, clicks: 5 },
        { type: 'SUBSCRIBER', impressions: 50, clicks: 3 },
      ],
    }
  })
  const afterPublish = window.startsWith('first') ? window : null
  const calendar =
    window === 'last28'
      ? { startDate: addDays(newestDay, -27), endDate: newestDay }
      : { startDate: historyStart, endDate: newestDay }
  const counted = uploads.map(({ publishDay }) =>
    afterPublish
      ? head.wholeWindowOf(afterPublish, publishDay)
      : head.videoRangeOf(calendar, publishDay),
  )
  const spanStart = counted.map((range) => range.startDate).toSorted()[0]
  const spanEnd = counted.map((range) => range.endDate).toSorted()[counted.length - 1]
  const held = new Set<string>()
  for (let day = historyStart; day <= newestDay; day = addDays(day, 1)) {
    if (day >= spanStart && day <= spanEnd) held.add(day)
  }
  const history = {
    firstDay: historyStart,
    newestDay,
    held,
    sourcesByVideo: new Map(uploads.map(({ video, sources }) => [video.id, sources])),
  }
  return { afterPublish, uploads, counted, history }
}

function run(module: typeof head, s: ReturnType<typeof scenario>) {
  const average = s.afterPublish
    ? module.newestHistoryAverageOf(s.uploads, 'all', s.afterPublish, s.history.held)
    : undefined
  const rows = s.uploads.map(({ video }, i) =>
    module.videoReachOf(s.history, video.id, s.counted[i], null),
  )
  return JSON.stringify({ average, rows })
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

const cases: [Window, number, number][] = [
  ['first1', 400, 120],
  ['first7', 400, 120],
  ['first1', 400, 730],
  ['first7', 400, 730],
  ['first28', 400, 730],
  ['first1', 2000, 730],
  ['first7', 2000, 730],
  ['first28', 2000, 730],
  ['first7', 2000, 1095],
  ['first1', 2000, 365],
  ['first1', 5000, 1095],
  ['first7', 5000, 1095],
  ['last28', 2000, 730],
  ['lifetime', 2000, 730],
]

let failed = false
for (const [window, uploadCount, historyDays] of cases) {
  const s = scenario(window, uploadCount, historyDays)
  if (run(old, s) !== run(head, s)) {
    console.log(`${window} ${uploadCount} ${historyDays}: ANSWERS DIFFER`)
    failed = true
    continue
  }
  const times: Record<'base' | 'head', number[]> = { base: [], head: [] }
  for (let rep = 0; rep < 7; rep += 1) {
    for (const [name, module] of [
      ['base', old],
      ['head', head],
    ] as const) {
      const start = performance.now()
      run(module, s)
      times[name].push(performance.now() - start)
    }
  }
  const b = median(times.base)
  const h = median(times.head)
  const ratio = h / b
  console.log(
    `${window.padEnd(8)} uploads ${String(uploadCount).padStart(4)} history ${String(historyDays).padStart(4)} days: base ${b.toFixed(1).padStart(7)} ms, head ${h.toFixed(1).padStart(7)} ms, head/base ${ratio.toFixed(2)}`,
  )
  if (window.startsWith('first') && ratio > 2) failed = true
}
rmSync(folder, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
