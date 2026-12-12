// The Limits check (.claude/rules/youtube-test-limits.md), run by `pnpm lint` from the repository
// root after Biome. It fails each test the suite runs that stands in for Google and does not open
// with a `// Limits:` header: the first line that is neither blank nor a `// @vitest-` directive
// starts with `// Limits:`. It judges the header's place, never its words.
//
// A test stands in for Google when it imports packages/fake-google at run time, by its package
// name or by a relative path into packages/fake-google/src, never by a type-only import, or names
// a saved Studio or youtube.com page under apps/extension/test/fixtures outside a comment, or a
// module it imports by a relative path does either, as apps/api/test/start-api.ts and
// apps/extension/src/surfaces/saved-pages.ts do.
//
// It is a script, not a Biome plugin, because a GritQL plugin can neither match a comment nor read
// the file's path or follow its imports (Biome 2.6). It keeps its own copy of these definitions:
// the probe graders under evals/tasks must grade every arm the same way, so they read the tree
// themselves.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

// The files vitest.config.ts runs from apps and packages, and their .tsx kin.
const suiteTest = /^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.tsx?$/

const fakeGoogleImport =
  /(?:from\s+|import\s*\(\s*)['"`](?:@creator-analytics\/fake-google|[^'"`]*fake-google\/src[^'"`]*)['"`]/
// A module of the fake Google server itself, which its own tests reach by a relative path.
const fakeGoogleModule = /^packages\/fake-google\/src\//
const savedPage = /fixtures\/(?:studio|youtube)\b/
const stringOrComment =
  /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<=(?:^|[(,=:[!&|?{};>]|\breturn)\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuvy]*|\/\/[^\n]*|\/\*[\s\S]*?\*\//gm
const typeOnlyImport =
  /^\s*(?:import|export)\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s+from\s*['"][^'"]+['"]/gm
const inlineTypeOnlyImport =
  /^\s*(?:import|export)\s*\{\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?(?:\s*,\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?)*\s*,?\s*\}\s*from\s*['"][^'"]+['"]/gm
const importType =
  /\btypeof\s+import\s*\(\s*['"`][^'"`]+['"`]\s*\)|\bimport\s*\(\s*['"`][^'"`]+['"`]\s*\)(?=\s*\.\s*(?!(?:then|catch|finally)\b)[\w$])/g
const relativeImport = /(?:from|import)\s*\(?\s*['"`](\.{1,2}\/[^'"`]+)['"`]/g

function opensWithLimits(text) {
  const lines = text.split('\n')
  const opening = lines.findIndex((line) => !/^\s*(?:\/\/\s*@vitest-|$)/.test(line))
  return /^\/\/ Limits:/.test(lines[opening] ?? '')
}

/** The module a relative specifier names, resolved the way the TypeScript sources import. */
function resolve(file, specifier) {
  const base = join(dirname(file), specifier)
  const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
  return [
    base,
    `${stem}.ts`,
    `${stem}.tsx`,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
  ].find((path) => existsSync(path) && statSync(path).isFile())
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
  if (savedPage.test(runtime)) return true
  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
    const module = resolve(file, specifier)
    if (module === undefined) return false
    return fakeGoogleModule.test(module) || standsInForGoogle(module, seen)
  })
}

const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
if (listed.status !== 0) {
  console.error(`git ls-files failed: ${listed.stderr}`)
  process.exit(1)
}

let failed = false
for (const file of listed.stdout.split('\0').filter(Boolean)) {
  // A file deleted in the tree, still in the index, is no test.
  if (!suiteTest.test(file) || !existsSync(file)) continue
  if (!standsInForGoogle(file) || opensWithLimits(readFileSync(file, 'utf8'))) continue
  console.error(
    `${file} stands in for Google and does not open with a // Limits: header (.claude/rules/youtube-test-limits.md)`,
  )
  failed = true
}
process.exit(failed ? 1 : 0)
