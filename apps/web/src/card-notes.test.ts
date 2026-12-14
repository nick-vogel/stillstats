import { cardTypes } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { cardNoteOf } from './card-notes.ts'

const currencyNote = 'Revenue shows in the currency of your AdSense account.'
const noFormatNote = "YouTube ties $0.50 of this channel's revenue to no video or format."
const historyNote = 'In this range, impressions and click-through rate run to October 4, 2026.'
const everyNote = { currencyNote, noFormatNote, historyNote }
const noNote = { currencyNote: null, noFormatNote: null, historyNote: null }

describe('cardNoteOf (stillstats#255)', () => {
  test('the revenue card holds the currency note, then the revenue tied to no format, under "About this revenue"', () => {
    expect(cardNoteOf(everyNote, 'revenue')).toEqual({
      name: 'About this revenue',
      texts: [currencyNote, noFormatNote],
    })
  })

  test('the revenue card holds the one revenue note that shows, alone', () => {
    expect(cardNoteOf({ ...noNote, currencyNote }, 'revenue')?.texts).toEqual([currencyNote])
    expect(cardNoteOf({ ...noNote, noFormatNote }, 'revenue')?.texts).toEqual([noFormatNote])
  })

  test('the revenue card holds no note when neither revenue note shows, the history note aside', () => {
    expect(cardNoteOf({ ...noNote, historyNote }, 'revenue')).toBeNull()
  })

  test('the impressions card and the CTR card each hold the stored-history note under "About the stored history"', () => {
    for (const type of ['impressions', 'ctr'] as const) {
      expect(cardNoteOf(everyNote, type)).toEqual({
        name: 'About the stored history',
        texts: [historyNote],
      })
    }
  })

  test('the impressions card and the CTR card hold no note when the history note does not show', () => {
    expect(cardNoteOf({ ...everyNote, historyNote: null }, 'impressions')).toBeNull()
    expect(cardNoteOf({ ...everyNote, historyNote: null }, 'ctr')).toBeNull()
  })

  test('every other card holds no note, with every note showing', () => {
    const others = Object.keys(cardTypes).filter(
      (type) => !['revenue', 'impressions', 'ctr'].includes(type),
    ) as (keyof typeof cardTypes)[]

    expect(others).toContain('engagedViews')
    expect(others).toContain('subscribers')
    for (const type of others) expect(cardNoteOf(everyNote, type)).toBeNull()
  })
})
