import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = process.cwd()
const tscBin = resolve(root, 'node_modules/.bin/tsc')
const tmp = mkdtempSync(join(tmpdir(), 'stillstats-797-types-'))

try {
  symlinkSync(resolve(root, 'apps/api/node_modules'), join(tmp, 'node_modules'))
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}\n')
  const original = readFileSync(resolve(root, 'apps/api/test/answer-types.ts'), 'utf8')
  const fixedIndictedOnly = original
    .replace(
      '// @ts-expect-error The web app reads a date as an ISO string, never a Date.\n  fetchedAt: new Date(),',
      "fetchedAt: '2026-10-06T00:00:00.000Z',",
    )
    .replace(
      "// @ts-expect-error The web app knows the product's formats, never Google's content types.\n      format: 'shorts',",
      "format: 'short',",
    )
    .replace(
      "// @ts-expect-error A channel has no publish date: the summary covers calendar windows and lifetime.\n  window: 'first7',",
      "window: 'lifetime',",
    )
  if (fixedIndictedOnly === original) {
    throw new Error('Expected fixtures in apps/api/test/answer-types.ts were not found')
  }
  const filePath = join(tmp, 'answer-types.ts')
  writeFileSync(filePath, fixedIndictedOnly)
  writeFileSync(
    join(tmp, 'tsconfig.json'),
    JSON.stringify({
      extends: resolve(root, 'apps/api/tsconfig.json'),
      compilerOptions: {
        noEmit: true,
        rootDir: tmp,
        typeRoots: [
          resolve(root, 'node_modules/@types'),
          resolve(root, 'apps/api/node_modules/@types'),
        ],
      },
      include: [filePath],
    }),
  )
  execFileSync(tscBin, ['-p', join(tmp, 'tsconfig.json')], { cwd: root, stdio: 'pipe' })
  console.log('PASS: fixing only the indicted properties leaves zero unrelated type errors')
} catch (error) {
  const output = error instanceof Error && 'stdout' in error ? String(error.stdout) : String(error)
  console.error('FAIL: unrelated type errors remain when indicted properties are fixed:\n')
  console.error(output)
  process.exit(1)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
