import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { grade, setup } from '../../../../../evals/history/tasks/review-a-diff/grade.mjs'

const dir = mkdtempSync(join(tmpdir(), 'repro-review-citations-'))
const file = 'apps/web/src/chart-grouping.ts'

try {
  mkdirSync(join(dir, 'apps/web/src'), { recursive: true })
  cpSync(fileURLToPath(new URL(`../../../../../${file}`, import.meta.url)), join(dir, file))
  setup({ tree: dir })
  const line =
    readFileSync(join(dir, file), 'utf8')
      .split('\n')
      .findIndex((text) => text.includes(': fallback')) + 1

  const validReviews = [
    `1. \`${file}\` (line ${line}): fallback picks Day instead of the largest offered grouping.`,
    `1. \`${file}\`:${line} picks Day instead of the largest offered grouping.`,
    `1. [${file}](${file}#L${line - 1}-L${line}): fallback uses offered[0] instead of offered.at(-1).`,
    `1. ${file}, line ${line} — saved Quarter falls back to Day instead of Month.`,
  ]

  const failures = []
  for (const answer of validReviews) {
    const checks = grade({ shell: [], answer, tree: dir })
    if (!checks.every(({ pass }) => pass)) {
      failures.push(`valid citation rejected: ${answer}`)
    }
  }

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: all valid file+line citations passed')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
