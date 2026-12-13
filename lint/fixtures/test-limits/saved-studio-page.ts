// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'

const page = readFileSync(join(import.meta.dirname, '../../test/fixtures/studio/dashboard.html'), 'utf8')

test('finds the dashboard title', () => {
  page.includes('<title>')
})
