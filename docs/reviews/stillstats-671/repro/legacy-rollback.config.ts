import { defineConfig } from 'vitest/config'
import base from './running-worker.config.ts'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-671/repro/legacy-rollback.test.ts'],
    testTimeout: 90_000,
  },
})
