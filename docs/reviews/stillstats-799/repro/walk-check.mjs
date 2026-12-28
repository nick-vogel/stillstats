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

const print = (text) =>
  between(text, '  // stillstats#680: at 1280px', '  // stillstats#680: the page of a channel')
const prevent = `document.addEventListener('keydown', e => {
  if (e.target.closest('button')?.textContent.trim() === 'Save as PDF' &&
      ['Enter', ' '].includes(e.key)) e.preventDefault()
}, true)`
const exercise = `
  const counts = []
  for (const block of [false, true]) {
    if (block) await send('Page.addScriptToEvaluateOnNewDocument', { source: ${JSON.stringify(prevent)} })
    for (const runStep of [
      async () => { ${print(base)} },
      async () => { ${print(current)} }
    ]) {
      const before = result.failedSteps.length
      await runStep()
      counts.push(result.failedSteps.length - before)
    }
  }
  console.log('Failures [base, branch] normally and with keyboard activation blocked', counts)
  console.log(result.failedSteps)
  process.exitCode = counts.join() === '0,0,1,1' && result.failedSteps.every(({error}) => /Enter|keyboard/i.test(error)) ? 0 : 1
`
const source =
  between(current, '// The browser walk', '  // Every path `routeOf`').replace(
    /^await run\('pnpm'.*$/gm,
    '',
  ) +
  between(
    current,
    '  async function pressAt(',
    '  /** The DevTools object id of the page expression',
  ) +
  between(
    current,
    "  /** The window the Year report's steps draw in:",
    '  // stillstats#677: the sample channel',
  ) +
  exercise +
  between(current, '\n  browser.close()\n} finally', 'const { passed, text }')
registerHooks({
  load(id, context, next) {
    if (id !== url) return next(id, context)
    return { format: 'module-typescript', shortCircuit: true, source }
  },
})
await import(url)
