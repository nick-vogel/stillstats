import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const url = pathToFileURL(resolve('apps/site/test/screenshot/browser-walk.ts')).href
const current = readFileSync(new URL(url), 'utf8')
const source = current
  .replace(/^await run\('pnpm'.*$/gm, '')
  .replace(
    '    step = name',
    `    if (!(name === 'route: /app/' || name.includes('impressions and CTR in the video list') ||
      name.includes('Revenue only applied') || name.startsWith('route: /app/ in Revenue only') ||
      name.includes('the change switch makes each'))) return
    step = name`,
  )
  .replace(
    '    return value.value',
    `    if (step.includes("impressions and CTR in the video list") || step.includes("the change switch makes each") || step.includes("in Revenue only") || step.startsWith("production ")) {
      const {result: {value: info}} = await send('Runtime.evaluate', {
        expression: "JSON.stringify({width:document.documentElement.clientWidth,table:!!document.querySelector('.video-list table tbody tr'),rows:document.querySelectorAll('.video-list-phone-row a').length,phoneBar:!!document.querySelector('.controls-bar-phone')})", returnByValue:true
      })
      const state = JSON.parse(info)
      if (state.width === 375 && (state.table || state.rows)) observed.set(step, state)
    }
    return value.value`,
  )
  .replace(
    '  browser.close()\n} finally',
    `
  step = 'after the walk'
  await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
  stub.setFlags(productionFlags)
  for (const layout of ['everything', 'revenue_only']) {
    await preferencesCall('PUT', {layout:appliedCopyOf(layout)})
    step = 'production ' + layout
    await goTo({path:'/app/', page:false})
    await evaluate("!!document.querySelector('.video-list-rows')")
  }
  console.log(Object.fromEntries(observed))
  browser.close()
} finally`,
  )
  .replace('let step =', 'const observed = new Map(); let step =')
  .replace(
    '  console.log(Object.fromEntries(observed))',
    `
  console.log(Object.fromEntries(observed))
  if (observed.size < 6 || [...observed.values()].some(v => !v.phoneBar || !v.rows)) process.exitCode = 1`,
  )
registerHooks({
  load(id, context, next) {
    if (id !== url) return next(id, context)
    return { format: 'module-typescript', shortCircuit: true, source }
  },
})
await import(url)
