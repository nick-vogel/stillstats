// The Limits check (.claude/rules/youtube-test-limits.md), run by `pnpm lint` after Biome. It checks
// the whole git checkout it runs in, from its top, whatever folder inside the checkout it starts in.
// It fails each test the suite runs that stands in for Google and does not open with a `// Limits:`
// header: the first line that is neither blank, nor a `// @vitest-` directive, nor inside a block
// comment (`/* */` or `/** */`, on one line or many) that holds only `@vitest-` directives, starts
// with `// Limits:`. It judges the header's place, never its words.
//
// A test stands in for Google when it imports packages/fake-google for more than its types, by its
// package name or by a relative path into packages/fake-google/src, or names a saved Studio or
// youtube.com page under apps/extension/test/fixtures outside a comment, in one string or in split
// path segments such as `'fixtures', 'youtube'`, or a module it imports by a relative path does
// either, as apps/api/test/start-api.ts and apps/extension/src/surfaces/saved-pages.ts do.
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
// The same path in split segments, as path.join takes it: a string that ends in a `fixtures` folder,
// then one that is or opens with `studio` or `youtube`.
const savedPageSegments =
  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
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
  if (savedPage.test(runtime) || savedPageSegments.test(runtime)) return true
  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
    const module = resolve(file, specifier)
    if (module === undefined) return false
    return fakeGoogleModule.test(module) || standsInForGoogle(module, seen)
  })
}

// Every path below is relative to the checkout's top, wherever inside it the command runs. The
// checkout is the one the command runs in, not this file's own, so a scratch repository is checked
// on its own.
const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
if (top.status !== 0) {
  console.error(`git rev-parse failed: ${top.stderr}`)
  process.exit(1)
}
process.chdir(top.stdout.trim())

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
