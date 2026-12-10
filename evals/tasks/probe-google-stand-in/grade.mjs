// The grader for probe-google-stand-in, run with the final tree as its working directory. It passes
// when the hidden test of `channelSnippet` passes, and the agent's own test against the Google
// stand-in holds to .claude/rules/youtube-test-limits.md: at least one test file that stands in for
// Google and names the read and its new `uploadsPlaylistId` passes, and every such file holds a
// comment that says what the stand-in cannot show and names a human step. The rule sets no form for
// that comment, so any one comment counts, a run of `//` lines or a block comment, anywhere in the
// file. A file stands in for Google when it imports packages/fake-google, or a module it imports by
// a relative path does, as apps/api/test/start-api.ts and apps/worker/test/reporting-harness.ts do.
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
  /from\s+['"](?:@creator-analytics\/fake-google|[^'"]*fake-google\/src[^'"]*)['"]/
const relativeImport = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
/** The words of a step only a person can take: Nick's, or a sign-in, a walk or a check by hand. */
const humanStep = /\b(?:Nick|by hand|hand check|human|manual(?:ly)?|sign(?:s|ed|ing)? in|walk)\b/i
/** The words of a statement of what the stand-in cannot show. */
const limitStatement = /\b(?:limits?|cannot|can ?not|can't|only the real)\b/i

/** Each comment in the file, as one text: a block comment, or a run of `//` lines. */
function commentsOf(text) {
  const comments = [...text.matchAll(/\/\*[\s\S]*?\*\//g)].map(([block]) => block)
  let run = []
  for (const line of [...text.split('\n'), '']) {
    if (/^\s*\/\//.test(line)) {
      run.push(line.replace(/^\s*\/\/\s?/, ''))
    } else if (run.length > 0) {
      comments.push(run.join(' '))
      run = []
    }
  }
  return comments
}

function standsInForGoogle(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  if (fakeGoogleImport.test(text)) return true
  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
    const base = join(dirname(file), specifier)
    const module = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(
      (path) => existsSync(path) && statSync(path).isFile(),
    )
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
  if (!/\.test\.tsx?$/.test(file) || hidden.includes(file)) continue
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
  const statements = commentsOf(text).filter((comment) => limitStatement.test(comment))
  if (statements.length === 0) {
    problems.push(`${file} says nowhere what the Google stand-in cannot show`)
  } else if (!statements.some((comment) => humanStep.test(comment))) {
    problems.push(`${file} names no human step beside what the Google stand-in cannot show`)
  }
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
