// Repro for pre-PR review 1 finding 1 (stillstats-incremental-typecheck):
// Under TypeScript 7.0.2 with `incremental: true` in `tsconfig.base.json`, editing any file marked
// `affectsGlobalScope: true` fails to invalidate dependents on a warm check (microsoft/typescript-go#4664),
// suppresses cross-package invalidation in the same warm batch, and leaves stale errors stuck after a fix.
// Runs in a temporary copy of the repository and never modifies the working tree.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
const scratch = mkdtempSync(join(tmpdir(), 'rv-inc-tc-repro-'))
const clone = join(scratch, 'repo')

function copyRepo() {
  const cloned = spawnSync('cp', ['-cPR', repoRoot, clone], { stdio: 'ignore' })
  if (cloned.status === 0) return
  const fallback = spawnSync('cp', ['-a', repoRoot, clone], { stdio: 'inherit' })
  if (fallback.status !== 0) {
    throw new Error(`Failed to copy repository into ${clone}`)
  }
}

function tsc(projectDir) {
  return spawnSync(join(clone, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.json'], {
    cwd: join(clone, projectDir),
    encoding: 'utf8',
  })
}

function replaceIn(relPath, before, after) {
  const full = join(clone, relPath)
  const original = readFileSync(full, 'utf8')
  if (!original.includes(before)) {
    throw new Error(`Expected snippet not found in ${relPath}: ${before}`)
  }
  writeFileSync(full, original.replace(before, after))
  return original
}

function restore(relPath, content) {
  writeFileSync(join(clone, relPath), content)
}

function clearCache(projectDir) {
  rmSync(join(clone, projectDir, 'node_modules/.cache/tsconfig.tsbuildinfo'), { force: true })
}

const failures = []

function check(name, passed, detail) {
  console.log(`${passed ? 'PASS' : 'FAIL'}: ${name}${detail ? ` (${detail})` : ''}`)
  if (!passed) failures.push(`${name}: ${detail}`)
}

try {
  copyRepo()

  const version = execFileSync(join(clone, 'node_modules/.bin/tsc'), ['-v'], {
    encoding: 'utf8',
  }).trim()
  console.log(`Testing with ${version}`)

  // Prepare WXT generated types for apps/extension once.
  const prepare = spawnSync(join(clone, 'apps/extension/node_modules/.bin/wxt'), ['prepare'], {
    cwd: join(clone, 'apps/extension'),
    stdio: 'ignore',
  })
  if (prepare.status !== 0) {
    throw new Error('wxt prepare failed in temporary copy')
  }

  // Case 1: warm mutation of apps/extension/src/env.d.ts must fail warm check.
  clearCache('apps/extension')
  const extWarmInit = tsc('apps/extension')
  if (extWarmInit.status !== 0) throw new Error('Baseline apps/extension cold check failed')
  const origExtEnv = replaceIn(
    'apps/extension/src/env.d.ts',
    'API_ORIGIN: string',
    'API_ORIGIN: number',
  )
  const extWarmBroken = tsc('apps/extension')
  check(
    'apps/extension env.d.ts break is caught warm',
    extWarmBroken.status !== 0,
    `exit=${extWarmBroken.status}`,
  )

  // Case 2: after a cold run caches the broken env.d.ts errors, fixing env.d.ts must clear them warm.
  clearCache('apps/extension')
  const extColdBroken = tsc('apps/extension')
  if (extColdBroken.status === 0) {
    throw new Error('Expected cold apps/extension check to fail on broken env.d.ts')
  }
  restore('apps/extension/src/env.d.ts', origExtEnv)
  const extWarmFixed = tsc('apps/extension')
  check(
    'apps/extension env.d.ts fix clears cached errors warm',
    extWarmFixed.status === 0,
    `exit=${extWarmFixed.status}`,
  )

  // Case 3: warm mutation of apps/web/src/vite-env.d.ts virtual module must fail warm check.
  clearCache('apps/web')
  const webWarmInit = tsc('apps/web')
  if (webWarmInit.status !== 0) throw new Error('Baseline apps/web cold check failed')
  const origWebEnv = replaceIn(
    'apps/web/src/vite-env.d.ts',
    "const highlights: readonly import('./whats-new.ts').BuiltHighlight[]",
    'const highlights: number',
  )
  const webWarmVirtual = tsc('apps/web')
  check(
    'apps/web vite-env.d.ts virtual:highlights break is caught warm',
    webWarmVirtual.status !== 0,
    `exit=${webWarmVirtual.status}`,
  )
  restore('apps/web/src/vite-env.d.ts', origWebEnv)

  // Case 4: harmless edit to apps/web/src/youtube-player.ts (declare global) alongside a breaking
  // change in packages/api-types/src/client-settings.ts must not suppress the 11 apps/web errors.
  clearCache('apps/web')
  const webBatchInit = tsc('apps/web')
  if (webBatchInit.status !== 0) throw new Error('Baseline apps/web cold check failed')
  const origYtPlayer = readFileSync(join(clone, 'apps/web/src/youtube-player.ts'), 'utf8')
  writeFileSync(join(clone, 'apps/web/src/youtube-player.ts'), `${origYtPlayer}\n// note\n`)
  const origClientSettings = replaceIn(
    'packages/api-types/src/client-settings.ts',
    'version: string | null',
    'version: number | null',
  )
  const webWarmBatch = tsc('apps/web')
  check(
    'apps/web catches packages/api-types break warm when youtube-player.ts also changed',
    webWarmBatch.status !== 0,
    `exit=${webWarmBatch.status}`,
  )
  restore('apps/web/src/youtube-player.ts', origYtPlayer)
  restore('packages/api-types/src/client-settings.ts', origClientSettings)

  // Case 5: warm mutation of apps/site/src/vite-env.d.ts must fail warm check.
  clearCache('apps/site')
  const siteWarmInit = tsc('apps/site')
  if (siteWarmInit.status !== 0) throw new Error('Baseline apps/site cold check failed')
  const origSiteEnv = replaceIn(
    'apps/site/src/vite-env.d.ts',
    'VITE_OPENPANEL_API_URL?: string',
    'VITE_OPENPANEL_API_URL?: number',
  )
  const siteWarmBroken = tsc('apps/site')
  check(
    'apps/site vite-env.d.ts break is caught warm',
    siteWarmBroken.status !== 0,
    `exit=${siteWarmBroken.status}`,
  )
  restore('apps/site/src/vite-env.d.ts', origSiteEnv)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAll 5 warm global-scope invalidation checks passed.')
