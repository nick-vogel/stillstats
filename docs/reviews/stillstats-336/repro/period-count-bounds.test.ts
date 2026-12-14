// @vitest-environment happy-dom
// stillstats#336 adversarial pass — Finding 2 repro (periodCountOf infinite loop, wide-range stall, inverted range).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . period-count-bounds
import { spawnSync } from 'node:child_process'
import { describe, expect, test } from 'vitest'
import { periodCountOf } from '../../../../apps/web/src/chart-grouping.ts'
import { numbersTableRowsOf } from '../../../../apps/web/src/numbers-table.ts'
import { listRouteOf } from '../../../../apps/web/src/route.ts'

function runNumbersTableRowsWithTimeout(from: string, to: string, grouping: string) {
  const code = `
    import { numbersTableRowsOf } from './apps/web/src/numbers-table.ts';
    const rows = numbersTableRowsOf({ window: 'custom', range: { from: ${JSON.stringify(from)}, to: ${JSON.stringify(to)} } }, false, ${JSON.stringify(grouping)}, null);
    console.log(JSON.stringify({ rows }));
  `
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: process.cwd(),
    timeout: 1200,
    encoding: 'utf8',
  })
}

describe('Finding 2: periodCountOf boundary infinite loops, wide-range stall, and inverted ranges', () => {
  test.each([
    ['9999-12-01', '9999-12-31', 'week'],
    ['9999-12-01', '9999-12-31', 'month'],
    ['9999-12-01', '9999-12-31', 'quarter'],
    ['0000-01-01', '0000-01-20', 'week'],
  ] as const)(
    'valid route custom range %s..%s under %s finishes without hanging',
    (from, to, grouping) => {
      const route = listRouteOf(`?window=custom&from=${from}&to=${to}&group=${grouping}`)
      expect(route.window).toBe('custom')
      const result = runNumbersTableRowsWithTimeout(from, to, grouping)
      expect({ status: result.status, signal: result.signal }).toEqual({ status: 0, signal: null })
    },
  )

  test('0000-01-01..0000-01-20 under month and quarter counts 1 period, not 0', () => {
    expect(periodCountOf('0000-01-01', '0000-01-20', 'month')).toBe(1)
    expect(periodCountOf('0000-01-01', '0000-01-20', 'quarter')).toBe(1)
  })

  test('0001-01-01..9999-12-26 under week completes in < 50ms', () => {
    const start = performance.now()
    const rows = numbersTableRowsOf(
      { window: 'custom', range: { from: '0001-01-01', to: '9999-12-26' } },
      false,
      'week',
      null,
    )
    expect(rows).toBe(12)
    expect(performance.now() - start).toBeLessThan(50)
  })

  test('inverted range (from > to, e.g. brand-new channel creationDay > lastProcessedDay) returns 0 periods', () => {
    expect(periodCountOf('2026-10-07', '2026-10-06', 'week')).toBe(0)
    expect(periodCountOf('2026-10-07', '2026-10-06', 'month')).toBe(0)
    expect(periodCountOf('2026-10-07', '2026-10-06', 'quarter')).toBe(0)
  })
})
