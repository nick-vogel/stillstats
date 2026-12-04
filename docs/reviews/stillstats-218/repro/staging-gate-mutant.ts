// Pre-PR review 1, finding 2 (stillstats#218). The walk sends staging's Access token to staging's
// origin only (`url.origin === stagingOrigin` in apps/api/src/cold-cache-walk.ts). This builds a
// copy of the walk with a looser gate, a host prefix, and asks whether any target the shipped test
// names ("send staging's Access token to staging only") would catch it.
// Run from the repo root: node docs/reviews/stillstats-218/repro/staging-gate-mutant.ts
// Exits 1 while the looser gate passes every target the test names, and 0 once the test names one
// that receives the token from it.
// Limits: one mutant, read from the test's source text. It runs no test, so the suite still has to
// run after the test changes.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const source = readFileSync(join(root, 'apps/api/src/cold-cache-walk.ts'), 'utf8')
const gate = 'url.origin === stagingOrigin'
if (!source.includes(gate)) {
  console.error(`The gate "${gate}" is no longer in cold-cache-walk.ts: rewrite this repro.`)
  process.exit(2)
}
const mutant = source
  .replace(gate, "url.host.startsWith('staging.stillstats.com')")
  .replaceAll("from './", `from '${join(root, 'apps/api/src')}/`)
  .replace(
    "from '@creator-analytics/api-types'",
    `from '${join(root, 'packages/api-types/src/index.ts')}'`,
  )
const mutantFile = join(mkdtempSync(join(tmpdir(), 'staging-gate-')), 'mutant.ts')
writeFileSync(mutantFile, mutant)
const { walkSettingsOf } = await import(pathToFileURL(mutantFile).href)

const test = readFileSync(join(root, 'apps/api/src/cold-cache-walk.test.ts'), 'utf8')
const named =
  /send staging's Access token to staging only[\s\S]*?for \(const target of \[([\s\S]*?)\]\)/
    .exec(test)?.[1]
    ?.match(/'[^']+'/g)
    ?.map((quoted) => quoted.slice(1, -1))
if (!named?.length) {
  console.error('The staging-only test names no target this repro can read: rewrite this repro.')
  process.exit(2)
}

const env = {
  STILLSTATS_SESSION_COOKIE: 'a=b',
  CF_ACCESS_CLIENT_ID: 'the-client-id.access',
  CF_ACCESS_CLIENT_SECRET: 'the-client-secret',
}
const receivesToken = (target: string) => {
  const parsed = walkSettingsOf(
    [
      '--channel',
      '0b9d7c1e-3f4a-4b6c-8d2e-5a1f0c9e7b3d',
      '--target',
      target,
      '--out',
      '/tmp/w.json',
    ],
    env,
  )
  return parsed.ok && 'access' in parsed.settings.credentials
}
for (const target of [...named, 'https://staging.stillstats.com.evil.example']) {
  console.log(`${receivesToken(target) ? 'token ' : 'cookie'}  ${target}`)
}
const caught = named.filter(receivesToken)
if (caught.length === 0) {
  console.error(
    `The looser gate passes all ${named.length} targets the test names, and sends the token to staging.stillstats.com.evil.example.`,
  )
  process.exit(1)
}
console.log(`The test would catch the looser gate on: ${caught.join(', ')}`)
