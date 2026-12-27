import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from './repo-root.mjs'

// THE ENFORCEMENT HALF OF `repo-root.mjs`.
//
// That module normalises the working directory only for scripts that CALL it, so
// the rule is checked here: a script that spawns a child process must run in its
// own checkout first, because a child inherits the parent's working directory and
// will otherwise resolve its own relative paths against whatever directory the
// operator was standing in. For the migration gates that meant running ANOTHER
// checkout's migration against a database, which is a wrong write rather than a
// wrong verdict.

const SCRIPTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Scripts that read the checkout they are CALLED from, on purpose, so they must not move to
 * their own. `check-private-terms.mjs` checks the repository its caller is in: the local
 * pre-push hook runs a copy of the pushed commit's version from a temporary folder, inside the
 * repository being pushed, and its tests run it inside scratch repositories. Moving it to its own
 * checkout would check the wrong repository and pass. Its test spawns it the same way.
 */
const READS_THE_CALLERS_CHECKOUT = ['check-private-terms.mjs', 'check-private-terms.test.mjs']

/** Every `.mjs` in `scripts/`, excluding the `lib/` helpers themselves and the scripts above. */
const scriptFiles = readdirSync(SCRIPTS_DIR)
  .filter((f) => f.endsWith('.mjs'))
  .filter((f) => !READS_THE_CALLERS_CHECKOUT.includes(f))
  .map((f) => ({ name: f, source: readFileSync(join(SCRIPTS_DIR, f), 'utf8') }))

/** Comment lines stripped, so a mention in prose is never mistaken for a call. */
const codeOf = (source) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')

/** The child_process entry points that launch something. */
const SPAWN_NAMES = ['execSync', 'execFileSync', 'spawnSync', 'execFile', 'spawn', 'exec', 'fork']

/**
 * Does this source spawn a child process, and where does it first do so?
 * Returns `-1` when it does not.
 *
 * It asks two questions: does the file name `child_process` at all, in any
 * spelling, and does it then call one of the launcher names as a bare identifier?
 * It must not parse the import: a dynamic import, `require`, a namespace import
 * or another quote style would each slip past, and the checks below would skip
 * that file and pass.
 */
const firstSpawnIndex = (code) => {
  // A file that never names the module cannot spawn through it. This is what keeps
  // `re.exec(...)` in an unrelated script from being considered at all.
  if (!code.includes('child_process')) return -1

  // Bare identifier only: `re.exec(` and `foo.spawn(` are excluded by the lookbehind.
  const call = new RegExp(String.raw`(?<![.\w$])(${SPAWN_NAMES.join('|')})\s*\(`)
  return code.search(call)
}

describe('repo-root', () => {
  it('resolves the checkout containing scripts/', () => {
    expect(SCRIPTS_DIR).toBe(join(REPO_ROOT, 'scripts'))
  })

  it('names a checkout that has this project in it', () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'))
    expect(pkg.name).toBe('creator-analytics')
  })
})

describe('every script that spawns a child runs in its own checkout first', () => {
  // Anti-vacuity. If the detector ever stops matching, this whole block passes by
  // finding nothing to check, which is the failure mode it exists to prevent.
  // The env wrapper spawns through `lib/run-child.mjs`, which this detector does not see.
  it('finds the spawning scripts at all', () => {
    const spawners = scriptFiles
      .filter((f) => firstSpawnIndex(codeOf(f.source)) !== -1)
      .map((f) => f.name)
    expect(spawners).toContain('check-local-env.mjs')
  })

  it('does not mistake RegExp.prototype.exec for spawning a process', () => {
    expect(firstSpawnIndex('const m = /x/.exec(s)\nconst n = re.exec(s)')).toBe(-1)
    expect(firstSpawnIndex("import { readFileSync } from 'node:fs'\nre.exec(s)")).toBe(-1)
  })

  it('sees a spawn however the module was brought in', () => {
    const spellings = [
      "import { execSync } from 'node:child_process'\nexecSync('ls')",
      'import { execSync } from "node:child_process"\nexecSync("ls")',
      "import { execSync } from 'child_process'\nexecSync('ls')",
      "const { execFileSync } = await import('node:child_process')\nexecFileSync('git', [])",
      "import * as cp from 'node:child_process'\nspawnSync('ls')",
      "const { spawn } = require('child_process')\nspawn('ls')",
    ]
    for (const code of spellings) {
      expect(firstSpawnIndex(code), `missed: ${code.split('\n')[0]}`).toBeGreaterThan(-1)
    }
  })

  // The call has to come BEFORE the spawn, or the child is already launched from
  // the wrong directory by the time it happens.
  it('calls it before the first spawn, not after', () => {
    const outOfOrder = scriptFiles
      .filter((f) => firstSpawnIndex(codeOf(f.source)) !== -1)
      .filter((f) => {
        const code = codeOf(f.source)
        const call = code.search(/runFromRepoRoot\s*\(/)
        return call === -1 || call > firstSpawnIndex(code)
      })
      .map((f) => f.name)

    expect(
      outOfOrder,
      `runFromRepoRoot must run before the first spawn in: ${outOfOrder.join(', ')}`,
    ).toEqual([])
  })
})
