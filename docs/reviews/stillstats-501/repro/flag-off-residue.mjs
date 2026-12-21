// stillstats#501, acceptance criterion 3: "No flag-off path is left."
//
// Run from the repo root: node docs/reviews/stillstats-501/repro/flag-off-residue.mjs
//
// It exits 1 while code that only the flag-off date range control used is still in the web app,
// and 0 once it has gone. Two checks:
//
// 1. The members of `RangeShown` (what `rangeFieldsOf` answers) that no source file of the web app
//    reads, tests left out. On the base, `ControlsBar.tsx` read `window` for the native select's
//    value, `open` for the custom range Popover and `applied` for the compact button.
// 2. The test helpers that still fall back to a "Date range" native select when the picker's field
//    is not on the page, and the comments that still describe the select and the compact button.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const webSource = 'apps/web/src'
const modelFile = `${webSource}/controls-bar.ts`
const residue = []

/** Every source file of the web app that is no test, the model's own file left out. */
function sourceFiles(folder = webSource) {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(path)
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return []
    return path === modelFile || entry.name === 'fake-api.ts' ? [] : [path]
  })
}

const model = readFileSync(join(root, modelFile), 'utf8')
const shown = /export interface RangeShown \{([^}]*)\}/.exec(model)
const members = shown ? [...shown[1].matchAll(/^\s*(\w+)\??:/gm)].map((match) => match[1]) : []
if (!shown) console.log('RangeShown is gone from controls-bar.ts: nothing to check there.')

// The members each caller takes: a destructured call names them, and any other use of the answer
// or of the `RangeShown` type counts as a read of every member, so the check never overstates.
const read = new Map(members.map((name) => [name, []]))
for (const file of sourceFiles()) {
  const text = readFileSync(join(root, file), 'utf8')
  const calls = [...text.matchAll(/rangeFieldsOf\(/g)].length
  const taken = [...text.matchAll(/const \{([^}]*)\} = rangeFieldsOf\(/g)]
  const whole = calls > taken.length || /\bRangeShown\b/.test(text)
  for (const name of members) {
    const named = taken.some((match) =>
      match[1].split(',').some((part) => part.trim().split(':')[0].trim() === name),
    )
    if (whole || named) read.get(name).push(file)
  }
}
for (const [name, readers] of read) {
  console.log(`RangeShown.${name}: read by ${readers.join(', ') || 'no source file'}`)
  if (readers.length === 0) {
    residue.push(
      `RangeShown.${name} is worked out for a control that is gone: no source file reads it`,
    )
  }
}

/** Each line of `file` that matches `pattern`, as `file:line`. */
function linesOf(file, pattern) {
  return readFileSync(join(root, file), 'utf8')
    .split('\n')
    .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : []))
}

const textChecks = [
  ['apps/web/src/card-change.test.ts', /No \$\{dateRangeLabel\} select|\(select or picker\)/],
  ['apps/web/src/video-player.test.ts', /No \$\{dateRangeLabel\} select|\(select or picker\)/],
  ['apps/web/src/fake-api.ts', /native select is rendered instead/],
  ['apps/web/src/controls-bar.ts', /compact button|the select\b/],
]
for (const [file, pattern] of textChecks) {
  for (const hit of linesOf(file, pattern)) {
    console.log(hit)
    residue.push(hit)
  }
}

if (residue.length > 0) {
  console.log(`\n${residue.length} leftover(s) of the flag-off date range control.`)
  process.exit(1)
}
console.log('\nNo leftover of the flag-off date range control.')
