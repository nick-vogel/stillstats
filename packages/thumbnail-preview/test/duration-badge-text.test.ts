import { describe, expect, test } from 'vitest'
import { durationBadgeText, typedVideoLength, videoLengthText } from '../src/duration-badge-text.ts'

describe('the Video length field while it is typed in', () => {
  test('digits alone fill a time from the right', () => {
    const shown: (string | null)[] = []
    let field = ''
    for (const digit of '10225') {
      field = typedVideoLength(field + digit) ?? field
      shown.push(field)
    }
    expect(shown).toEqual(['0:01', '0:10', '1:02', '10:22', '1:02:25'])
  })

  test('Backspace takes the digits off again, down to an empty field', () => {
    const shown: (string | null)[] = []
    let field = '12:34'
    while (field) {
      field = typedVideoLength(field.slice(0, -1)) ?? field
      shown.push(field)
    }
    expect(shown).toEqual(['1:23', '0:12', '0:01', ''])
  })

  test.each([
    ['8:30', '8:30'],
    ['1:02:25', '1:02:25'],
    ['0:45', '0:45'],
    ['05:12', '5:12'],
  ])('a time typed or pasted with its colons is the same time: %j', (text, shown) => {
    let field = ''
    for (const key of text) field = typedVideoLength(field + key) ?? field
    expect(field).toBe(shown)
    expect(typedVideoLength(` ${text}\n`)).toBe(shown)
  })

  test.each(['soon', ':', '0', '-', ''])('text with no time in it leaves it empty: %j', (text) => {
    expect(typedVideoLength(text)).toBe('')
  })

  test('more digits than hh:mm:ss holds are refused, not cut to another time', () => {
    expect(typedVideoLength('10:02:25')).toBe('10:02:25')
    expect(typedVideoLength('10:02:251')).toBeNull()
    expect(typedVideoLength('9'.repeat(400))).toBeNull()
  })
})

describe('the text on the duration badge', () => {
  test('with nothing typed, it is a time in the mm:ss shape', () => {
    expect(durationBadgeText('')).toMatch(/^[1-5]\d:[0-5]\d$/)
  })

  test.each([
    ['0:08', '0:08'],
    ['8:30', '8:30'],
    ['59:59', '59:59'],
    ['1:02:25', '1:02:25'],
    ['11:54:07', '11:54:07'],
  ])('a time YouTube writes shows as it is: %j', (typed, shown) => {
    expect(durationBadgeText(typed)).toBe(shown)
  })

  test.each([
    ['0:60', '1:00'],
    ['0:90', '1:30'],
    ['75:30', '1:15:30'],
    ['59:75', '1:00:15'],
    ['1:75:00', '2:15:00'],
  ])('seconds and minutes past 59 carry over: %j', (typed, shown) => {
    expect(videoLengthText(typed)).toBe(shown)
    expect(durationBadgeText(typed)).toBe(shown)
  })

  test('the longest typed length still fits hh:mm:ss, so the field can be edited', () => {
    expect(videoLengthText('99:99:99')).toBe('99:59:59')
  })
})
