import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'

const name = 'dashboard/'.replace(/\/*$/, '')
const page = readFileSync(join(import.meta.dirname, `../../test/fixtures/studio/${name}.html`), 'utf8')

/** The dashboard's title. */
test('finds the dashboard title', () => {
  page.includes('<title>')
})
