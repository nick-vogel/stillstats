import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'

const highlights = readdirSync(join(import.meta.dirname, '..', 'test', 'fixtures', 'highlights'))

test('lists the highlights', () => {
  highlights.includes('index.md')
})
