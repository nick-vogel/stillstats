import assert from 'node:assert/strict'
import {
  coloursIn,
  declarationsIn,
  withoutImports,
} from '../../../../packages/visual-system/test/testing.ts'

const css = withoutImports(
  '/* #128 */ .sample::before { content: "/*"; } .notice { color: #123456; }',
)
const literals = declarationsIn(css).flatMap(({ colours }) => colours.map(({ written }) => written))
assert.deepEqual(literals, ['#123456'])
assert.deepEqual(
  coloursIn(css).map(({ written }) => written),
  literals,
)
