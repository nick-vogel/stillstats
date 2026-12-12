import { expect, test } from 'vitest'
import { card } from '../selectors/card.ts'

test('names the card', () => {
  expect(card).toBe('ytcd-card')
})
