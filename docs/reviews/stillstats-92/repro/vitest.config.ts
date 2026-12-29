import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['docs/reviews/stillstats-92/repro/hub-period-repro.test.ts'],
  },
})
