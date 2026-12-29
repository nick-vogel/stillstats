import { describe, expect, test } from 'vitest'
import { durationBadgeText, videoLengthText } from '../src/duration-badge-text.ts'

describe('the text on the duration badge', () => {
  test('with nothing typed, it is a time in the mm:ss shape', () => {
    expect(durationBadgeText('')).toMatch(/^[1-5]\d:[0-5]\d$/)
  })

  test.each([
    ['0:45', '0:45'],
    ['4:05', '4:05'],
    ['59:59', '59:59'],
    ['1:02:25', '1:02:25'],
    ['11:54:07', '11:54:07'],
    [' 8:30 ', '8:30'],
  ])('a typed time shows: %j', (typed, shown) => {
    expect(durationBadgeText(typed)).toBe(shown)
  })

  test.each([
    ['05:12', '5:12'],
    ['00:45', '0:45'],
    ['01:02:25', '1:02:25'],
    ['0:12:34', '12:34'],
    ['75:30', '1:15:30'],
    ['120:00', '2:00:00'],
  ])('a time YouTube writes another way shows its way: %j', (typed, shown) => {
    expect(durationBadgeText(typed)).toBe(shown)
  })

  test.each([
    '12',
    '12:',
    '12:3',
    '12:345',
    '12:60',
    '1:60:00',
    '1:2:03',
    '1:02:25:10',
    '-1:30',
    '1234:00',
    'soon',
    '<b>1:00</b>',
    '9'.repeat(400),
  ])('text that is not a time leaves the default: %j', (typed) => {
    expect(videoLengthText(typed)).toBeNull()
    expect(durationBadgeText(typed)).toBe(durationBadgeText(''))
  })
})
