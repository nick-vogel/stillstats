import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: [
      'docs/reviews/stillstats-837/repro/rollback-alarm.test.ts',
      'packages/retention-engine/src/subscription-cancellation.test.ts',
      'packages/fake-stripe/src/fake-stripe.test.ts',
    ],
  },
})
