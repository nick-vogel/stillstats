import { expect, test } from 'vitest'
import { type YouTubePage } from './saved-pages.ts'

test('names the page type only', () => {
  const page: YouTubePage | undefined = undefined
  expect(page).toBeUndefined()
})
