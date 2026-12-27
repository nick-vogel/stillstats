import { test } from '@creator-analytics/database/testing'
import { createLogger } from '@creator-analytics/reporter'
import { sql } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { scrubEvent } from '../../../../packages/reporter/src/scrub.ts'

describe('repro: Postgres refused-value scrubbing bypasses (stillstats#669)', () => {
  test.for<[string, string]>([
    ['quoted " for " inside time zone value', 'my "private" for "today"'],
    ['quoted invalid: " inside time zone value', 'my "private" invalid: "a"'],
    ['quoted " not recognized inside time zone value', 'a" not recognized "secret'],
  ])(
    'real Postgres time zone error leaves no refused value in the log (%s)',
    async ([_label, value], { web }) => {
      const failed = await web
        .asAnonymous((scope) => scope.sql.execute(sql`select now() at time zone ${value}::text`))
        .then(
          () => undefined,
          (error: Error) => error.cause as Error,
        )
      expect(failed?.message).toContain(value)
      const lines: string[] = []

      createLogger((_level, line) => lines.push(line)).error('A read failed', {}, failed)

      const { error } = JSON.parse(lines[0] ?? '{}') as { error: string }
      expect(error).toBe('error: time zone [value] not recognized')
    },
  )

  test.for<[string, string]>([
    [
      'invalid value "my "private" words: "a",\nand more" for "YYYY"',
      'invalid value [value] for "YYYY"',
    ],
    ['invalid value "a" for "secret" for "YYYY"', 'invalid value [value] for "YYYY"'],
    [
      'value "a" for "secret" is out of range for type integer',
      'value [value] is out of range for type integer',
    ],
  ])('scrubEvent masks middle-quoted Postgres message %s completely', ([message, expected]) => {
    const { exception } = scrubEvent({
      type: undefined,
      exception: { values: [{ type: 'error', value: message }] },
    })

    expect(exception?.values?.[0]?.value).toBe(expected)
  })
})
