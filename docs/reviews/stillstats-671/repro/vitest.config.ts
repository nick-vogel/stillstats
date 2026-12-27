import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    alias: [
      { find: '@', replacement: root('apps/web/src') },
      {
        find: /^@creator-analytics\/api-types$/,
        replacement: root('packages/api-types/src/index.ts'),
      },
      {
        find: /^@creator-analytics\/database\/testing$/,
        replacement: root('packages/database/test/harness.ts'),
      },
      {
        find: /^@creator-analytics\/database$/,
        replacement: root('packages/database/src/index.ts'),
      },
      {
        find: /^@creator-analytics\/entitlements$/,
        replacement: root('packages/entitlements/src/index.ts'),
      },
      {
        find: /^@creator-analytics\/fake-stripe$/,
        replacement: root('packages/fake-stripe/src/index.ts'),
      },
      {
        find: /^@creator-analytics\/reporter$/,
        replacement: root('packages/reporter/src/index.ts'),
      },
      {
        find: /^@creator-analytics\/retention-engine$/,
        replacement: root('packages/retention-engine/src/index.ts'),
      },
      { find: /^drizzle-orm$/, replacement: root('packages/database/node_modules/drizzle-orm') },
      { find: /^stripe$/, replacement: root('apps/api/node_modules/stripe') },
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-671/repro/*.test.ts'],
  },
})
