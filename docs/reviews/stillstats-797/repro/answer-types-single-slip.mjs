import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const repoRoot = resolve('.')
const src = readFileSync(join(repoRoot, 'apps/api/test/answer-types.ts'), 'utf8')

const fixtures = [
  [
    'wrongType',
    (text) =>
      text.replace(
        '  // @ts-expect-error The web app reads a date as an ISO string, never a Date.\n  fetchedAt: new Date(),',
        "  fetchedAt: '2026-10-06T00:00:00.000Z',",
      ),
  ],
  [
    'googleFormatName',
    (text) =>
      text.replace(
        "      // @ts-expect-error The web app knows the product's formats, never Google's content types.\n      format: 'shorts',",
        "      format: 'short',",
      ),
  ],
  [
    'summaryAfterPublish',
    (text) =>
      text.replace(
        "  // @ts-expect-error A channel has no publish date: the summary covers calendar windows and lifetime.\n  window: 'first7',",
        "  window: 'last7',",
      ),
  ],
]

const workDir = mkdtempSync(join(tmpdir(), 'answer-types-repro-'))
let failures = 0

try {
  writeFileSync(join(workDir, 'package.json'), '{"type":"module"}\n')
  for (const [name, fixSingleSlip] of fixtures) {
    const patched = fixSingleSlip(src)
    if (patched === src) {
      console.error(`FAIL ${name}: fixture text not matched`)
      failures += 1
      continue
    }
    const caseDir = join(workDir, name)
    mkdirSync(caseDir, { recursive: true })
    const file = join(caseDir, 'answer-types.ts')
    writeFileSync(file, patched)
    const tsconfig = join(caseDir, 'tsconfig.json')
    writeFileSync(
      tsconfig,
      JSON.stringify({
        extends: join(repoRoot, 'apps/api/tsconfig.json'),
        compilerOptions: {
          noEmit: true,
          types: [],
          paths: {
            '@creator-analytics/accounts': [join(repoRoot, 'packages/accounts/src/index.ts')],
            '@creator-analytics/api-types': [join(repoRoot, 'packages/api-types/src/index.ts')],
          },
        },
        include: [file],
      }),
    )
    try {
      execFileSync(join(repoRoot, 'node_modules/.bin/tsc'), ['-p', tsconfig], {
        stdio: 'pipe',
        encoding: 'utf8',
      })
      console.log(`PASS ${name}`)
    } catch (error) {
      failures += 1
      const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim()
      console.log(`FAIL ${name}:\n${output}`)
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true })
}

if (failures > 0) process.exit(1)
