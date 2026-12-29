import { describe, expect, test } from 'vitest'
import { lastDayOn, spanSincePublish } from '../../../../apps/extension/src/surfaces/chart-scale.ts'

describe('spanSincePublish ordered matching and month verification (Finding 1)', () => {
  const publishedAt = '2026-12-01T14:30:00Z'
  const now = Date.parse('2026-12-28T22:20:00Z')
  const zone = 'America/New_York'

  test('does not swap hour and minute on a 12-hour clock when chart end lags behind now', () => {
    const span = spanSincePublish({
      labels: ['Dec 1, 2026, 9:30 AM', 'Dec 28, 2026, 4:05 PM'],
      publishedAt,
      now,
      language: 'en',
      zone,
    })
    expect(span?.to).toBe(Date.parse('2026-12-28T21:05:00Z'))
  })

  test('does not swap hour and minute on a 24-hour clock when chart end lags behind now', () => {
    const span = spanSincePublish({
      labels: ['1. Dez. 2026, 09:30', '28. Dez. 2026, 15:17'],
      publishedAt,
      now,
      language: 'de',
      zone,
    })
    expect(span?.to).toBe(Date.parse('2026-12-28T20:17:00Z'))
  })

  test('does not permute day, hour and minute across adjacent days within 24 hours', () => {
    const span = spanSincePublish({
      labels: ['Dec 1, 2026, 9:30 AM', 'Dec 3, 2026, 5:04 PM'],
      publishedAt,
      now: Date.parse('2026-12-04T21:00:00Z'),
      language: 'en',
      zone,
    })
    expect(span?.to).toBe(Date.parse('2026-12-03T22:04:00Z'))
  })

  test('does not accept an end label more than 24 hours old via day/hour/minute permutation', () => {
    expect(
      spanSincePublish({
        labels: ['Dec 1, 2026, 9:30 AM', 'Dec 3, 2026, 4:05 PM'],
        publishedAt,
        now: Date.parse('2026-12-04T22:20:00Z'),
        language: 'en',
        zone,
      }),
    ).toBeUndefined()
  })

  test('rejects a first label whose month word disagrees with publishedAt', () => {
    expect(
      spanSincePublish({
        labels: ['Jan 1, 2026, 9:30 AM', 'Dec 28, 2026, 5:14 PM'],
        publishedAt,
        now,
        language: 'en',
        zone,
      }),
    ).toBeUndefined()
  })

  test('rejects a first label whose day and hour are swapped relative to publishedAt', () => {
    expect(
      spanSincePublish({
        labels: ['Dec 1, 2026, 9:30 AM', 'Dec 28, 2026, 5:14 PM'],
        publishedAt: '2026-12-09T06:30:00Z',
        now,
        language: 'en',
        zone,
      }),
    ).toBeUndefined()
  })
})

describe('lastDayOn ordered numeric date matching (Finding 2)', () => {
  test('rejects a swapped day and month on the same month (2026/27/12)', () => {
    expect(
      lastDayOn({
        labels: ['2026/12/21', '2026/27/12'],
        length: 7,
        now: Date.parse('2026-12-28T22:14:00Z'),
        language: 'ja',
      }),
    ).toBeUndefined()
  })

  test('rejects a 185-day numeric span whose swapped month and day match a 7-day range', () => {
    expect(
      lastDayOn({
        labels: ['2026/05/01', '2026/11/01'],
        length: 7,
        now: Date.parse('2026-01-12T22:14:00Z'),
        language: 'ja',
      }),
    ).toBeUndefined()
  })
})
