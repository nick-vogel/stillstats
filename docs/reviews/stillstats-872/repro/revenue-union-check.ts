// Proves Finding 1 of pre-pr-review-1.md: `VideoListAnswer['revenue']` currently accepts mixed
// `notRead` + `currency` / `reported` shapes because `VideoListRevenue` and
// `VideoListRevenueNotRead` do not exclude each other's fields.
// Run from the repo root:
//   pnpm exec tsc --noEmit --strict --target esnext --module esnext --moduleResolution bundler --allowImportingTsExtensions docs/reviews/stillstats-872/repro/revenue-union-check.ts
// Fails with three TS2578 errors before the fix; exits 0 after.
import type { VideoListAnswer } from '../../../../packages/api-types/src/index.ts'

export const notReadWithCurrencyAndReported = {
  // @ts-expect-error A list that read no revenue never carries a currency or reported flag.
  revenue: { notRead: true, currency: 'USD', reported: true },
} satisfies Pick<VideoListAnswer, 'revenue'>

export const notReadWithCurrency = {
  // @ts-expect-error A list that read no revenue never carries a currency.
  revenue: { notRead: true, currency: 'USD' },
} satisfies Pick<VideoListAnswer, 'revenue'>

export const notReadWithReported = {
  // @ts-expect-error A list that read no revenue never carries a reported flag.
  revenue: { notRead: true, reported: false },
} satisfies Pick<VideoListAnswer, 'revenue'>
