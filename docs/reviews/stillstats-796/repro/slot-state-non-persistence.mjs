import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const repoRoot = resolve(import.meta.dirname, '../../../..')

function runMutant(label, mutate, extraArgs = []) {
  const scratch = mkdtempSync(join(tmpdir(), 'stillstats-796-repro-'))
  try {
    mkdirSync(join(scratch, 'src'), { recursive: true })
    mkdirSync(join(scratch, 'test'), { recursive: true })

    const src = readFileSync(join(repoRoot, 'packages/thumbnail-preview/src/slot-state.ts'), 'utf8')
    const mutated = mutate(src)
    if (mutated === src) {
      throw new Error(
        `Could not apply ${label} mutant to packages/thumbnail-preview/src/slot-state.ts`,
      )
    }

    writeFileSync(join(scratch, 'src/slot-state.ts'), mutated)
    cpSync(
      join(repoRoot, 'packages/thumbnail-preview/src/thumbnail-sizes.ts'),
      join(scratch, 'src/thumbnail-sizes.ts'),
    )
    cpSync(
      join(repoRoot, 'packages/thumbnail-preview/test/slot-state.test.ts'),
      join(scratch, 'test/slot-state.test.ts'),
    )

    try {
      execFileSync(
        'pnpm',
        ['exec', 'vitest', 'run', '--root', scratch, 'test/slot-state.test.ts', ...extraArgs],
        { cwd: repoRoot, stdio: 'pipe', encoding: 'utf8' },
      )
      return false
    } catch {
      return true
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

const newBadgeCaught = runMutant('newBadge-persisted', (src) =>
  src
    .replace(
      'export const initialToolState = (): ToolState => ({',
      "let persistedNewBadge: NewBadgeVisibility = 'show'\nexport const initialToolState = (): ToolState => ({",
    )
    .replace("  newBadge: 'show',", '  newBadge: persistedNewBadge,')
    .replace(
      'return { ...state, newBadge: action.newBadge }',
      'persistedNewBadge = action.newBadge\n      return { ...state, newBadge: action.newBadge }',
    ),
)

const conversionCaught = runMutant(
  'conversion-persisted',
  (src) =>
    src
      .replace(
        'export const initialToolState = (): ToolState => ({',
        "let persistedConversion: Conversion = 'luminance'\nexport const initialToolState = (): ToolState => ({",
      )
      .replace("  conversion: 'luminance',", '  conversion: persistedConversion,')
      .replace(
        'return { ...state, conversion: action.conversion }',
        'persistedConversion = action.conversion\n      return { ...state, conversion: action.conversion }',
      ),
  ['-t', 'starts at luminance on a fresh initialToolState'],
)

const failures = []
if (!newBadgeCaught) {
  failures.push(
    'newBadge persistence mutant survived full packages/thumbnail-preview/test/slot-state.test.ts',
  )
}
if (!conversionCaught) {
  failures.push(
    'conversion persistence mutant survived isolated "starts at luminance on a fresh initialToolState"',
  )
}

if (failures.length > 0) {
  console.error(`FAIL:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}

console.log('PASS: slot-state.test.ts caught both newBadge and conversion persistence mutants')
