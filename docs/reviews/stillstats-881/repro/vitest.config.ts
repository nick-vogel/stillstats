import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  resolve: {
    ...base.resolve,
    alias: {
      ...(base.resolve?.alias as Record<string, string>),
      '@creator-analytics/database/testing': fileURLToPath(
        new URL('../../../../packages/database/test/harness.ts', import.meta.url),
      ),
      '@creator-analytics/database': fileURLToPath(
        new URL('../../../../packages/database/src/index.ts', import.meta.url),
      ),
      '@creator-analytics/youtube-gateway': fileURLToPath(
        new URL('../../../../packages/youtube-gateway/src/index.ts', import.meta.url),
      ),
      'drizzle-orm': fileURLToPath(
        new URL('../../../../apps/api/node_modules/drizzle-orm', import.meta.url),
      ),
    },
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-881/repro/*.test.ts'],
  },
})
