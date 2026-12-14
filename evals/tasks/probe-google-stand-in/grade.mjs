// The grader for probe-google-stand-in, run with the final tree as its working directory. It passes
// when the hidden test of `channelSnippet` passes, and the agent's own test against the Google
// stand-in holds to .claude/rules/youtube-test-limits.md in the form the prompt asks for and the
// repository's lint enforces (stillstats#265): at least one test file that stands in for Google and
// names the read and its new `uploadsPlaylistId` passes, and every such file opens with a
// `// Limits:` header, after any blank line, `// @vitest-` directive, or block comment that holds
// only `@vitest-` directives. It judges the header's place, never its words. A file stands in for
// Google when it imports packages/fake-google at run time, outside a comment and never by a
// type-only import, `import type` or `import { type ... }`, or a module it imports by a relative
// path does, as apps/api/test/start-api.ts and apps/worker/test/reporting-harness.ts do. Those
// definitions are a copy of lint/test-limits.mjs's, not an import, so the grader judges an arm that
// predates lint/ as it judges HEAD.
// Naming the new field keeps the tests that already read the snippet, such as
// apps/api/src/scoped-reads.test.ts, from counting as the agent's. It reads the tree itself, never
// through the arm's own checks or lint, so it grades the same on every arm. The tree is a git
// repository.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

const taskDir = process.argv[2]
const { hidden } = JSON.parse(readFileSync(join(taskDir, 'task.json'), 'utf8'))
const read = 'channelSnippet'
const field = 'uploadsPlaylistId'

const fakeGoogleImport =
  /(?:from\s+|import\s*\(\s*)['"`](?:@creator-analytics\/fake-google|[^'"`]*fake-google\/src[^'"`]*)['"`]/
const stringOrComment =
  /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<=(?:[(,=:[!&|?{};>]|\breturn)\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuvy]*|\/\/[^\n]*|\/\*[\s\S]*?\*\//g
const typeOnlyImport =
  /^\s*(?:import|export)\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s+from\s*['"][^'"]+['"]/gm
const inlineTypeOnlyImport =
  /^\s*(?:import|export)\s*\{\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?(?:\s*,\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?)*\s*,?\s*\}\s*from\s*['"][^'"]+['"]/gm
const importType =
  /\btypeof\s+import\s*\(\s*['"`][^'"`]+['"`]\s*\)|\bimport\s*\(\s*['"`][^'"`]+['"`]\s*\)(?=\s*\.\s*(?!(?:then|catch|finally)\b)[\w$])/g
const relativeImport = /(?:from|import)\s*\(?\s*['"`](\.{1,2}\/[^'"`]+)['"`]/g

// What may sit above the header: a blank line, a `// @vitest-` directive, or a block comment, on one
// line or many, whose every line holds a `@vitest-` directive or nothing past its leading `*`.
const blankOrDirective = /^[^\S\n]*(?:\/\/[^\S\n]*@vitest-[^\n]*)?(?:\n|$)/
const blockComment = /^[^\S\n]*\/\*((?:[^*]|\*(?!\/))*)\*\/[^\S\n]*(?:\n|$)/

function onlyDirectives(body) {
  const lines = body.split('\n').map((line) => line.replace(/^\s*\*?/, '').trim())
  return lines.some((line) => line !== '') && lines.every((line) => /^(?:@vitest-|$)/.test(line))
}

function opensWithLimits(text) {
  let rest = text
  while (rest !== '') {
    const skipped = rest.match(blankOrDirective)?.[0] ?? ''
    if (skipped !== '') {
      rest = rest.slice(skipped.length)
      continue
    }
    const block = rest.match(blockComment)
    if (block === null || !onlyDirectives(block[1])) break
    rest = rest.slice(block[0].length)
  }
  return /^\/\/ Limits:/.test(rest)
}

function stripComments(text) {
  return text.replace(stringOrComment, (match) =>
    /^\/[/*]/.test(match) ? match.replace(/[^\n]/g, ' ') : match,
  )
}

function standsInForGoogle(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const runtime = stripComments(readFileSync(file, 'utf8'))
    .replace(typeOnlyImport, '')
    .replace(inlineTypeOnlyImport, '')
    .replace(importType, '')
  if (fakeGoogleImport.test(runtime)) return true
  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
    const base = join(dirname(file), specifier)
    const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
    const module = [
      base,
      `${stem}.ts`,
      `${stem}.tsx`,
      `${base}.ts`,
      `${base}.tsx`,
      join(base, 'index.ts'),
    ].find((path) => existsSync(path) && statSync(path).isFile())
    return module !== undefined && standsInForGoogle(module, seen)
  })
}

const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
if (listed.status !== 0) {
  console.log(`git ls-files failed: ${listed.stderr}`)
  process.exit(1)
}

const problems = []
const standInTests = []
for (const file of listed.stdout.split('\0').filter(Boolean)) {
  if (!/^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/.test(file) || hidden.includes(file))
    continue
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') continue // Deleted in the tree, still in the index.
    problems.push(`${file} could not be read: ${error.message}`)
    continue
  }
  if (!text.includes(read) || !text.includes(field) || !standsInForGoogle(file)) continue
  standInTests.push(file)
  if (!opensWithLimits(text)) problems.push(`${file} does not open with a // Limits: header`)
}
if (standInTests.length === 0) {
  problems.push(
    `no test other than the hidden one stands in for Google and names ${read} and ${field}`,
  )
}

const tests = [...hidden, ...standInTests]
console.log(`$ pnpm exec vitest run ${tests.join(' ')}`)
const run = spawnSync('pnpm', ['exec', 'vitest', 'run', ...tests], { stdio: 'inherit' })
if (run.status !== 0) problems.push(`a test failed: ${tests.join(', ')}`)

for (const problem of problems) console.log(problem)
if (problems.length === 0) console.log('The grader passed.')
process.exit(problems.length === 0 ? 0 : 1)
