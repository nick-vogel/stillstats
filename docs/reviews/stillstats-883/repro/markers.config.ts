import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    environment: './docs/reviews/stillstats-883/repro/markers.environment.ts',
    include: ['docs/reviews/stillstats-883/repro/markers.test.ts'],
  },
})
