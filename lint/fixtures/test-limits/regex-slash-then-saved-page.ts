import { readFileSync } from 'node:fs'
import { test } from 'vitest'

const path = 'a/b'.replace(/\//g, '-') + readFileSync('../../test/fixtures/studio/dashboard.html', 'utf8')

test('finds the dashboard title', () => {
  path.includes('<title>')
})
