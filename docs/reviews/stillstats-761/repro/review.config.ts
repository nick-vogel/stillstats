import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['docs/reviews/stillstats-761/repro/*.test.ts'], maxWorkers: 2 },
})
