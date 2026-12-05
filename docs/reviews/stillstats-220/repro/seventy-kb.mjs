// Writes a module that exports one string of the given length, in characters a minifier cannot
// fold: a fixed-seed base36 run. Usage: node seventy-kb.mjs <bytes> <outfile>
import { writeFileSync } from 'node:fs'

const bytes = Number(process.argv[2])
const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'
let seed = 220
let text = ''
for (let i = 0; i < bytes; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  text += alphabet[(seed >>> 16) % 36]
}
writeFileSync(process.argv[3], `export const seventyKb = '${text}'\n`)
