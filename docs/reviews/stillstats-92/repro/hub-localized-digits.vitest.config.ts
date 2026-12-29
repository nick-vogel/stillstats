import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['docs/reviews/stillstats-92/repro/hub-localized-digits-repro.test.ts'],
  },
})
