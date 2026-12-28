// Run after pnpm test:browser so the walk's web and site builds are present.
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const file = resolve('apps/site/test/screenshot/browser-walk.ts')
const walk = readFileSync(file, 'utf8')
function between(start, end) {
  const i = walk.indexOf(start)
  const j = walk.indexOf(end, i + 1)
  if (i < 0 || j < 0) throw Error(`Cannot isolate the step at ${start}`)
  return walk.slice(i, j)
}

const desktop = between(
  "    await walk(\n      'state: from 40rem up the controls bar",
  '  // stillstats#573:',
)
const scroll = 'window.scrollTo(0, 400)'
if (!desktop.includes(scroll)) throw Error('Cannot find the scroll')
const probe = [
  between('// The browser walk', '  // Every path `routeOf`'),
  between('  const zoomed720 =', '    await walk('),
  desktop,
  walk.slice(walk.lastIndexOf('  browser.close()'), walk.lastIndexOf('const { passed, text }')),
  'export default result',
]
  .join('\n')
  .replace(/^await run\('pnpm'.*$/gm, '')
  .replaceAll('import.meta.url', JSON.stringify(pathToFileURL(file).href))
  .replaceAll("from '.", `from '${dirname(file)}/.`)

const folder = mkdtempSync(join(tmpdir(), 'desktop-bar-'))
try {
  symlinkSync(resolve('apps/site/node_modules'), join(folder, 'node_modules'))
  for (const mutate of [false, true]) {
    const path = join(folder, mutate ? 'moving.mts' : 'normal.mts')
    const source = mutate
      ? probe.replace(
          scroll,
          `if (innerWidth === 720) bar.style.position = 'relative'
                ${scroll}`,
        )
      : probe
    writeFileSync(path, source)
    const { default: run } = await import(pathToFileURL(path).href)
    if (run.steps.length !== 1 || run.unanswered.length || run.violations.length)
      throw Error(JSON.stringify(run))
    const errors = run.failedSteps.map(({ error }) => error).join(' ')
    if (!mutate && errors) throw Error(errors)
    if (mutate) {
      if (
        !['Channel', 'Audience', 'One video'].every((name) =>
          errors.includes(`${name} at 720x450, bar changed`),
        ) ||
        errors.includes('1440x900')
      )
        throw Error(errors || 'The walk accepted a bar that scrolled away at 720x450')
      console.log(errors)
    }
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}
