import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const file = 'apps/site/test/screenshot/browser-walk.ts'
const url = pathToFileURL(resolve(file)).href
const current = readFileSync(file, 'utf8')
const base = execFileSync('git', ['show', `1cf468d6:${file}`], { encoding: 'utf8' })
function between(text, from, to) {
  const start = text.indexOf(from)
  const end = text.indexOf(to, start + 1)
  if (start < 0 || end < 0) throw new Error(`Check walk boundaries for ${from}`)
  return text.slice(start, end)
}

const reach = (text) =>
  between(
    text,
    "  await walk('state: impressions and CTR in the video list",
    '  // The "Upgrade" item\'s text',
  )
const exercise = `
  for (const locale of ['en-US', 'de-DE', 'fr-FR']) {
    await send('Emulation.setLocaleOverride', {locale})
    for (const [which, runStep] of [
      ['base', async () => { ${reach(base)} }],
      ['branch', async () => { ${reach(current)} }]
    ]) {
      const before = result.failedSteps.length
      await runStep()
      console.log(locale, which, result.failedSteps.slice(before))
      if (which === 'branch' && result.failedSteps.length > before) process.exitCode = 1
    }
  }
`
const source =
  between(current, '// The browser walk', '  // Every path `routeOf`').replace(
    /^await run\('pnpm'.*$/gm,
    '',
  ) +
  between(current, '  const productionFlags =', '  // stillstats#677: the sample channel') +
  exercise +
  between(current, '\n  browser.close()\n} finally', 'const { passed, text }')
registerHooks({
  load(id, context, next) {
    if (id !== url) return next(id, context)
    return { format: 'module-typescript', shortCircuit: true, source }
  },
})
await import(url)
