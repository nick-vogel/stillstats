import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const vitestConfigUrl = pathToFileURL(resolve(root, 'vitest.config.ts')).href
const vitestBin = resolve(root, 'node_modules/.bin/vitest')
const tmp = mkdtempSync(join(tmpdir(), 'stillstats-800-emdash-'))
const markerFile = join(tmp, 'applied.log')

const configSource = `import base from ${JSON.stringify(vitestConfigUrl)}
import { appendFileSync } from 'node:fs'

const markerFile = ${JSON.stringify(markerFile)}
const mutatePlugin = {
  name: 'mutate-phone-disclosure-emdash',
  enforce: 'pre',
  transform(code, id) {
    if (!id.split('?')[0].endsWith('/apps/web/src/phone-video-list.ts')) return null
    const next = code.replace('More figures for ', 'More figures \\u2014 ')
    if (next === code) throw new Error('phoneRowDisclosureNameOf mutation did not apply')
    appendFileSync(markerFile, 'applied\\n')
    return next
  },
}

export default {
  ...base,
  plugins: [mutatePlugin, ...(base.plugins ?? [])],
  test: { ...base.test, globalSetup: [] },
}
`

const configPath = join(tmp, 'vitest.mutate.config.mjs')
writeFileSync(configPath, configSource)
writeFileSync(markerFile, '')

let survived = false
try {
  try {
    execFileSync(
      vitestBin,
      [
        'run',
        '--no-fsModuleCache',
        '--config',
        configPath,
        '--reporter=dot',
        'apps/web/src/phone-video-list-helpers.test.ts',
        'apps/web/src/phone-video-list.test.ts',
      ],
      { cwd: root, stdio: 'pipe' },
    )
    survived = true
  } catch {
    survived = false
  }
  const applied = readFileSync(markerFile, 'utf8').trim()
  if (!applied) {
    console.error('ERROR: mutation never ran')
    process.exit(2)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

if (survived) {
  console.error(
    'FAIL: em-dash mutation in phoneRowDisclosureNameOf survived phone-video-list-helpers.test.ts and phone-video-list.test.ts',
  )
  process.exit(1)
}
console.log('PASS: em-dash mutation in phoneRowDisclosureNameOf was caught')
