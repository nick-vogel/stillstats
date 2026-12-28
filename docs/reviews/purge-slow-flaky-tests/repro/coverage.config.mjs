import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'
import base from '../../../../vitest.config.ts'

const probes = [
  {
    source: 'apps/api/src/preferences.ts',
    test: 'apps/api/src/preferences.test.ts',
    from: 'Object.fromEntries(entries)',
    to: "Object.fromEntries(entries.map(([key, value]) => [key === 'viewsColumn' ? 'watchTimeColumn' : key === 'watchTimeColumn' ? 'viewsColumn' : key, value]))",
  },
  {
    source: 'apps/web/src/date-range-picker.ts',
    test: 'apps/web/src/date-range-picker.test.ts',
    from: 'recentDatesOf(value, bounds, locale)',
    to: 'recentDatesOf(value, bounds && { ...bounds, creationDay: null }, locale)',
  },
  {
    source: 'apps/extension/src/surfaces/page-watcher.ts',
    test: 'apps/extension/src/surfaces/content-list.test.ts',
    from: "placement === 'shown' || Date.now() - at < signedInReadKeptMs",
    to: "Date.now() - at < (placement === 'shown' ? 30 * 60_000 : signedInReadKeptMs)",
  },
]
const comparison = process.env.BASE_TESTS === '1'
const tests = probes.map(({ test }) => test)
export default {
  ...base,
  plugins: [
    ...base.plugins,
    {
      name: 'compare-trimmed-tests',
      enforce: 'pre',
      transform(code, id) {
        const path = relative(process.cwd(), id)
        if (
          comparison &&
          (tests.includes(path) || path === 'apps/extension/src/surfaces/testing.ts')
        ) {
          console.log('Base', path)
          return execFileSync('git', ['show', `b35c322f:${path}`], { encoding: 'utf8' })
        }
        const probe = probes.find(({ source }) => source === path)
        if (!probe) return
        if (code.split(probe.from).length !== 2) throw new Error(`Check mutation in ${path}`)
        console.log('Mutated', path)
        return code.replace(probe.from, probe.to)
      },
    },
  ],
  test: {
    ...base.test,
    fsModuleCache: false,
    include: process.env.WHOLE_SUITE ? base.test.include : tests,
  },
}
