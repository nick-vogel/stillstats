import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-671/repro/running-worker.test.ts'],
    testTimeout: 60_000,
  },
})
