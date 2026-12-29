import assert from 'node:assert/strict'
import { onlyOf } from '../../../../apps/site/test/screenshot/walk-only.ts'

for (const argv of [['--'], ['--only', 'account menu', '--']]) {
  assert.throws(
    () => onlyOf(argv),
    `Expected onlyOf(${JSON.stringify(argv)}) to refuse the "--" option terminator`,
  )
}
