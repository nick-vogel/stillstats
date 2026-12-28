import assert from 'node:assert/strict'
import vm from 'node:vm'
import { testedSelector } from '../../../../apps/extension/test/screenshot/tested-selector.ts'

// Runs the same selector-matching logic as apps/extension/test/screenshot/extract-studio-styles.ts
// with `testedSelector` serialized into the page script.
const script = `(() => {
  const testedSelector = ${testedSelector}
  function matches(selector) {
    const tested = testedSelector(selector)
    try {
      return tested.split(',').some((part) => document.querySelector(part.trim() || '*') !== null)
    } catch {
      return true
    }
  }
  return {
    tested: testedSelector('input:placeholder-shown'),
    matched: matches('input:placeholder-shown'),
  }
})()`

const result = vm.runInNewContext(script, {
  document: {
    querySelector(selector) {
      // Simulate a Studio DOM that contains `<input placeholder="...">` matching `input` and
      // `input:placeholder-shown`, and no custom element `<input-shown>`.
      return selector === 'input' || selector === 'input:placeholder-shown' ? {} : null
    },
  },
})

assert.notEqual(
  result.tested,
  'input-shown',
  `testedSelector mangled "input:placeholder-shown" into "${result.tested}"`,
)
assert.equal(
  result.matched,
  true,
  `extract-studio-styles dropped "input:placeholder-shown" (rewritten to "${result.tested}")`,
)
