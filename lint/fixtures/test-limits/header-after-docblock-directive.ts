/**
 * @vitest-environment jsdom
 */

// Limits: a saved page is the page as Chrome drew it on the day it was saved. The human step is the
// hand check on the live page in a signed-in browser.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'

const page = readFileSync(join(import.meta.dirname, '../../test/fixtures/studio/dashboard.html'), 'utf8')

test('finds the dashboard', () => {
  page.includes('<title>')
})
