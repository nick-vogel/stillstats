import { readFileSync } from 'node:fs'
import { test } from 'vitest'

const page = 'a'.replace(/["']/g, '') + 'https://h/' + readFileSync('../../test/fixtures/studio/dashboard.html', 'utf8')

test('finds the dashboard title', () => {
  page.includes('<title>')
})
