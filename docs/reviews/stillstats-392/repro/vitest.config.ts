import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  test: { ...base.test, include: ['docs/reviews/stillstats-392/repro/*.test.ts'] },
})
