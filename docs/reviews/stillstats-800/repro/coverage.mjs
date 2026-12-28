import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const cases = {
  report: [
    'SponsorReport.tsx',
    'sponsorDataThroughOf(answer)',
    'dataThroughOf(answer.lastProcessedDay)',
    ['sponsor-report'],
  ],
  consent: [
    'consent.ts',
    'return consentScreens[consent].openedEvent',
    'return { ...consentScreens[consent].openedEvent, ...(arguments[0].landing ? { landing: arguments[0].landing } : {}) }',
    ['consent', 'app-upgrade-and-feedback'],
  ],
  feedback: [
    'admin-feedback.ts',
    'if (!response.ok) return { ok: false, alert: doneFailedText }',
    'if (response.status >= 500) return { ok: false, alert: doneFailedText }',
    ['admin-feedback', 'app-upgrade-and-feedback'],
  ],
  thumbnail: [
    'thumbnail.ts',
    'timeLabelOf(durationSeconds, locale)',
    "timeLabelOf(durationSeconds, 'en-US')",
    ['thumbnail', 'retention'],
  ],
}

const key = process.argv[2]
if (!Object.hasOwn(cases, key)) throw new Error(Object.keys(cases).join(' | '))
const [file, before, after, suites] = cases[key]
const dir = mkdtempSync(join(tmpdir(), 'web-coverage-'))
const config = join(dir, 'probe.mts')
const results = join(dir, 'results.json')
const target = resolve('apps/web/src', file)
const prefix = key === 'report' ? "import { dataThroughOf } from './processing.ts'\n" : ''
const include = suites.map((name) => `apps/web/src/${name}.test.ts`)

try {
  writeFileSync(
    config,
    `import base from ${JSON.stringify(resolve('vitest.config.ts'))}
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'
const include = ${JSON.stringify(include)}
export default {
  ...base,
  test: { ...base.test, include, globalSetup: [], fsModuleCache: false, cache: false },
  plugins: [...base.plugins, {
    name: 'web-coverage', enforce: 'pre',
    transform(code, id) {
      const path = relative(process.cwd(), id)
      if (${process.argv[3] === 'base'} && include.includes(path)) {
        return execFileSync('git', ['show', '0c0b1116261573da28bccba5a0b72ff0d696aaaf:' + path], { encoding: 'utf8' })
      }
      if (id !== ${JSON.stringify(target)}) return
      const from = ${JSON.stringify(before)}
      if (code.split(from).length !== 2) throw new Error('Expected one replacement in ' + path)
      writeFileSync(${JSON.stringify(join(dir, 'ran'))}, path)
      return ${JSON.stringify(prefix)} + code.replace(from, ${JSON.stringify(after)})
    },
  }],
}`,
  )
  const run = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--root',
      '.',
      '--config',
      config,
      '--reporter=json',
      '--outputFile',
      results,
    ],
    { stdio: 'inherit' },
  )
  const report = JSON.parse(readFileSync(results, 'utf8'))
  const failures = report.testResults.flatMap((suite) =>
    suite.assertionResults.filter((test) => test.status === 'failed'),
  )
  console.log(readFileSync(join(dir, 'ran'), 'utf8'), report.numTotalTests, 'tests')
  if (run.status === 0 && report.success && report.numTotalTests > 0) {
    throw new Error(`Missed regression: ${key}`)
  }
  if (
    run.status !== 1 ||
    !failures.some((test) => test.failureMessages.join('').includes('AssertionError'))
  ) {
    throw new Error('Inconclusive run')
  }
  for (const test of failures) console.log(test.fullName, test.failureMessages[0].split('\n')[0])
} finally {
  rmSync(dir, { recursive: true, force: true })
}
