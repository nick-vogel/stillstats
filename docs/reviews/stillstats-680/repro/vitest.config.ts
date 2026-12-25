import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../../../../apps/web/src', import.meta.url)),
    },
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-680/repro/*.test.ts'],
    globalSetup: [],
  },
})
