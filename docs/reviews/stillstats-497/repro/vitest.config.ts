import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  resolve: {
    alias: {
      ...base.resolve?.alias,
      react: fileURLToPath(new URL('../../../../apps/web/node_modules/react', import.meta.url)),
    },
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-497/repro/*.test.ts'],
    globalSetup: [],
  },
})
