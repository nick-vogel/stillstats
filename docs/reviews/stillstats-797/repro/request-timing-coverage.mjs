import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const vitestConfigUrl = pathToFileURL(resolve(root, 'vitest.config.ts')).href
const vitestBin = resolve(root, 'node_modules/.bin/vitest')
const tmp = mkdtempSync(join(tmpdir(), 'stillstats-797-rt-'))

const configSource = `import base from ${JSON.stringify(vitestConfigUrl)}

const mode = process.env.MUTATE_MODE
const mutatePlugin = {
  name: 'mutate-request-timing',
  transform(code, id) {
    if (!id.endsWith('/apps/api/src/request-timing.ts')) return null
    if (mode === 'close') {
      const next = code
        .replace('if (closed) return', '// mutated')
        .replace(
          'if (!closed && succeeded && buffer.length >= batchSize)',
          'if (succeeded && buffer.length >= batchSize)',
        )
        .replace('buffer.length = 0', '// mutated')
      if (next === code) throw new Error('close mutation did not apply')
      return next
    }
    if (mode === 'settled') {
      const next = code.replace(
        'while (inFlight || buffer.length > 0) {\\n      await (inFlight ?? startFlush())\\n    }',
        'if (inFlight) await inFlight\\n    else if (buffer.length > 0) await startFlush()',
      )
      if (next === code) throw new Error('settled mutation did not apply')
      return next
    }
    return null
  },
}

export default {
  ...base,
  plugins: [...(base.plugins ?? []), mutatePlugin],
}
`

const configPath = join(tmp, 'vitest.mutate.config.mjs')
writeFileSync(configPath, configSource)

const survived = []
try {
  for (const [mode, label] of [
    ['close', 'close() guards removed (record/finally/buffer clear)'],
    ['settled', 'drain() single-pass (no loop after in-flight flush)'],
  ]) {
    let passed = false
    try {
      execFileSync(
        vitestBin,
        ['run', '--config', configPath, 'apps/api/src/request-timing.test.ts', '--reporter=dot'],
        {
          cwd: root,
          env: { ...process.env, MUTATE_MODE: mode },
          stdio: 'pipe',
        },
      )
      passed = true
    } catch {
      passed = false
    }
    if (passed) {
      survived.push(label)
      console.error(`SURVIVED: ${label}`)
    } else {
      console.log(`CAUGHT: ${label}`)
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

if (survived.length > 0) {
  console.error(`FAIL: ${survived.length} mutation(s) survived apps/api/src/request-timing.test.ts`)
  process.exit(1)
}
console.log('PASS: apps/api/src/request-timing.test.ts caught both mutations')
