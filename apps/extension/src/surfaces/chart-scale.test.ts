// Limits: these tests give the chart's edge labels as Studio wrote them in US English on 2026-12-28,
// with sample figures, and as Intl writes them in a few other languages, so they do not show how
// Studio itself words a date or shortens a number in those languages. A label that differs from what
// is expected gives no line. Days are Pacific, as YouTube's are.
import { describe, expect, test } from 'vitest'
import {
  lastDayOn,
  linePoints,
  pointAt,
  runningPoints,
  scaleTopOf,
  spanSincePublish,
} from './chart-scale.ts'

describe('the top of the scale', () => {
  test.each([
    ['plain numbers', ['540', '360', '180', '0'], 'en', 540],
    ['a top shortened to thousands, over a plain step', ['2.1K', '1.4K', '700', '0'], 'en', 2100],
    ['every step shortened', ['6K', '4K', '2K', '0'], 'en', 6000],
    ['whole thousands with a zero decimal', ['6.0K', '4.0K', '2.0K', '0'], 'en', 6000],
    [
      'whole thousands with a zero after a comma',
      ['6,0 mil', '4,0 mil', '2,0 mil', '0'],
      'es',
      6000,
    ],
    ['a top that rounding shortened, over an exact step', ['1.4K', '900', '450', '0'], 'en', 1350],
    ['millions', ['1.5M', '1M', '500K', '0'], 'en', 1_500_000],
    ['a decimal comma', ['2,1\u00a0mil', '1,4\u00a0mil', '700', '0'], 'es', 2100],
    ['ten thousands', ['6万', '4万', '2万', '0'], 'ja', 60_000],
    ["a language's own digits", ['৫৪০', '৩৬০', '১৮০', '০'], 'bn', 540],
  ])('is read from %s', (_, labels, language, top) => {
    expect(scaleTopOf(labels, language)).toBe(top)
  })

  test.each([
    ['steps that rounding made unequal', ['3.8K', '2.5K', '1.3K', '0'], 'en'],
    ['a top that is not its steps', ['1.5K', '900', '450', '0'], 'en'],
    ['a word it does not know', ['6 lots', '4 lots', '2 lots', '0'], 'en'],
    ['a scale that does not end at 0', ['540', '360', '180'], 'en'],
    ['a scale of percentages', ['60%', '40%', '20%', '0%'], 'en'],
    ['one label', ['0'], 'en'],
    ['none', [], 'en'],
    ['a language the browser does not know', ['6K', '4K', '2K', '0'], 'not a language'],
  ])('is unknown for %s', (_, labels, language) => {
    expect(scaleTopOf(labels, language)).toBeUndefined()
  })
})

describe('the last day on the chart', () => {
  // 2026-12-28 17:14 in New York, 14:14 in Los Angeles.
  const now = Date.parse('2026-12-28T22:14:00Z')

  test.each([
    ['yesterday', ['Dec 21, 2026', 'Dec 27, 2026'], 'en', '2026-12-27'],
    ['the day before', ['Dec 20, 2026', 'Dec 26, 2026'], 'en', '2026-12-26'],
    ['a day before the month', ['21 dic 2026', '27 dic 2026'], 'es', '2026-12-27'],
    ['numbers only', ['2026/12/21', '2026/12/27'], 'ja', '2026-12-27'],
    ["a language's own digits", ['২১ ডিসেম্বর, ২০২৬', '২৭ ডিসেম্বর, ২০২৬'], 'bn', '2026-12-27'],
  ])('is found when the labels name %s', (_, labels, language, day) => {
    expect(lastDayOn({ labels, length: 7, now, language })).toBe(day)
  })

  test('is a Pacific day, though the creator is already in the next one', () => {
    expect(
      lastDayOn({
        labels: ['Dec 21, 2026', 'Dec 27, 2026'],
        length: 7,
        now: Date.parse('2026-12-29T06:00:00Z'),
        language: 'en',
      }),
    ).toBe('2026-12-27')
  })

  test.each([
    ["a first day that is not the period's", ['Dec 20, 2026', 'Dec 27, 2026']],
    ['a range from another year', ['Dec 21, 2025', 'Dec 27, 2025']],
    ['a range that ended weeks ago', ['Nov 21, 2026', 'Nov 27, 2026']],
    ['no year', ['Dec 21', 'Dec 27']],
    ['another calendar', ['21 ธ.ค. 2569', '27 ธ.ค. 2569']],
    ['one label', ['Dec 27, 2026']],
  ])('is unknown for %s', (_, labels) => {
    expect(lastDayOn({ labels, length: 7, now, language: 'en' })).toBeUndefined()
  })

  test.each([
    [
      "a month whose name is in another's",
      'sq',
      ['14 gusht 2026', '20 gusht 2026'],
      Date.parse('2026-09-21T22:14:00Z'),
    ],
    ['a month before the day', 'es', ['dic 21, 2026', 'dic 27, 2026'], now],
  ])('is unknown for %s, in a language that writes it otherwise', (_, language, labels, at) => {
    expect(lastDayOn({ labels, length: 7, now: at, language })).toBeUndefined()
  })

  test.each([
    ['the wrong way round', ['2026/12/21', '2026/27/12'], now],
    [
      'the wrong way round, over a range of half a year',
      ['2026/05/01', '2026/11/01'],
      Date.parse('2026-01-12T22:14:00Z'),
    ],
  ])('is unknown for a day and month %s', (_, labels, at) => {
    expect(lastDayOn({ labels, length: 7, now: at, language: 'ja' })).toBeUndefined()
  })
})

describe('the time a chart since publish covers', () => {
  const publishedAt = '2026-12-01T14:30:00Z'
  const now = Date.parse('2026-12-28T22:20:00Z')
  const labels = ['Dec 1, 2026, 9:30 AM', 'Dec 28, 2026, 5:14 PM']
  const zone = 'America/New_York'

  test('runs from the publish time to the minute the last label names', () => {
    expect(spanSincePublish({ labels, publishedAt, now, language: 'en', zone })).toEqual({
      from: Date.parse(publishedAt),
      to: Date.parse('2026-12-28T22:14:00Z'),
    })
  })

  test('tells morning from evening', () => {
    const morning = ['Dec 1, 2026, 9:30 AM', 'Dec 28, 2026, 5:14 AM']
    expect(spanSincePublish({ labels: morning, publishedAt, now, language: 'en', zone })?.to).toBe(
      Date.parse('2026-12-28T10:14:00Z'),
    )
  })

  test("tells morning from evening where the evening's letter is in the month's name", () => {
    const arabic = ['1 ديسمبر 2026، 9:30 ص', '28 ديسمبر 2026، 5:07 ص']
    expect(spanSincePublish({ labels: arabic, publishedAt, now, language: 'ar', zone })?.to).toBe(
      Date.parse('2026-12-28T10:07:00Z'),
    )
  })

  test('reads a 24-hour clock', () => {
    const german = ['1. Dez. 2026, 09:30', '28. Dez. 2026, 17:14']
    expect(spanSincePublish({ labels: german, publishedAt, now, language: 'de', zone })?.to).toBe(
      Date.parse('2026-12-28T22:14:00Z'),
    )
  })

  test.each([
    ['an hour and minute that swap', 'en', 'Dec 28, 2026, 4:05 PM', now, '2026-12-28T21:05:00Z'],
    ['a 24-hour clock', 'de', '28. Dez. 2026, 15:17', now, '2026-12-28T20:17:00Z'],
    [
      'a day, hour and minute that swap',
      'en',
      'Dec 3, 2026, 5:04 PM',
      Date.parse('2026-12-04T21:00:00Z'),
      '2026-12-03T22:04:00Z',
    ],
  ])('reads each number in its own place, with %s', (_, language, last, at, to) => {
    const first = language === 'de' ? '1. Dez. 2026, 09:30' : 'Dec 1, 2026, 9:30 AM'
    expect(
      spanSincePublish({ labels: [first, last], publishedAt, now: at, language, zone })?.to,
    ).toBe(Date.parse(to))
  })

  test.each([
    [
      'a half day on a 24-hour clock',
      { labels: ['1. Dez. 2026, 09:30', '28. Dez. 2026, 5:14 PM'], language: 'de' },
    ],
    ['a publish month that differs', { labels: ['Jan 1, 2026, 9:30 AM', 'Dec 28, 2026, 5:14 PM'] }],
    ['a publish day and hour that swap', { publishedAt: '2026-12-09T06:30:00Z' }],
    [
      'an end more than a day ago, whose numbers name a later time in another order',
      {
        labels: ['Dec 1, 2026, 9:30 AM', 'Dec 3, 2026, 4:05 PM'],
        now: Date.parse('2026-12-04T22:20:00Z'),
      },
    ],
    ['another publish time', { labels: ['Dec 1, 2026, 9:31 AM', 'Dec 28, 2026, 5:14 PM'] }],
    ['an end more than a day ago', { labels: ['Dec 1, 2026, 9:30 AM', 'Dec 27, 2026, 5:14 PM'] }],
    ['no publish time', { publishedAt: null }],
    ['a language the browser does not know', { language: 'not a language' }],
  ])('is unknown for %s', (_, change) => {
    expect(
      spanSincePublish({ labels, publishedAt, now, language: 'en', zone, ...change }),
    ).toBeUndefined()
  })
})

const days = (...engaged: [string, number][]) =>
  engaged.map(([day, engagedViews]) => ({ day, engagedViews }))

describe('the line of a period of days', () => {
  test("puts each day over Studio's point for it, at the scale's height, and stops at the last processed day", () => {
    expect(
      linePoints({
        days: days(['2026-12-20', 9], ['2026-12-21', 3], ['2026-12-22', 6], ['2026-12-23', 0]),
        lastDay: '2026-12-27',
        length: 7,
        top: 6,
      }),
    ).toEqual([
      { x: 0, y: 0.5, engagedViews: 3 },
      { x: 1 / 6, y: 1, engagedViews: 6 },
      { x: 2 / 6, y: 0, engagedViews: 0 },
    ])
  })

  test('starts at the first day the video has', () => {
    expect(
      linePoints({ days: days(['2026-12-26', 3]), lastDay: '2026-12-27', length: 7, top: 6 }),
    ).toEqual([{ x: 5 / 6, y: 0.5, engagedViews: 3 }])
  })

  test.each([
    ['a day above the scale, so the scale was misread', days(['2026-12-22', 7])],
    ['no day in the period', days(['2026-11-22', 3])],
    ['no days', []],
  ])('is none for %s', (_, given) => {
    expect(linePoints({ days: given, lastDay: '2026-12-27', length: 7, top: 6 })).toBeUndefined()
  })
})

describe('the day at a place on the chart', () => {
  const points = [0, 1, 3].map((index) => ({ x: index / 364, y: 0, engagedViews: index }))
  const at = (day: number) => pointAt(points, { x: day / 364, length: 365 })?.engagedViews

  test('is the one that stands there, also where a year puts the days close together', () => {
    expect([0, 1, 1.1, 2.9, 3].map(at)).toEqual([0, 1, 1, 3, 3])
  })

  test('is none for a day with no figure, between two days, and off the chart', () => {
    expect([2, 0.5, 4, -1, Number.NaN].map(at)).toEqual(Array(5).fill(undefined))
  })
})

describe('the running total since publish', () => {
  const from = Date.parse('2026-12-01T20:00:00Z')
  const to = from + 4 * 86_400_000

  test('starts at 0 at the publish time and adds each day at its Pacific end', () => {
    expect(
      runningPoints({
        days: days(['2026-12-01', 10], ['2026-12-02', 20], ['2026-12-03', 0]),
        from,
        to,
        top: 60,
      }),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 0.125, y: 10 / 60 },
      { x: 0.375, y: 0.5 },
      { x: 0.625, y: 0.5 },
    ])
  })

  test('places a day of 23 hours, when the clocks go forward', () => {
    const published = Date.parse('2026-03-08T08:00:00Z')
    const points = runningPoints({
      days: days(['2026-03-08', 5]),
      from: published,
      to: published + 46 * 3_600_000,
      top: 10,
    })
    expect(points?.at(-1)).toEqual({ x: 0.5, y: 0.5 })
  })

  test.each([
    ['a total above the scale', days(['2026-12-01', 50], ['2026-12-02', 20])],
    ['no day that has ended', days(['2026-12-06', 5])],
    ['no days', []],
  ])('is none for %s', (_, given) => {
    expect(runningPoints({ days: given, from, to, top: 60 })).toBeUndefined()
  })
})
