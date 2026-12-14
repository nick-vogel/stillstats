import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'

const page = readFileSync(
  join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'youtube', 'watch.html'),
  'utf8',
)

test('finds the watch page title', () => {
  page.includes('<title>')
})
