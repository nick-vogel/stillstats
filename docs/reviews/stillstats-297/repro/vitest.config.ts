import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const root = fileURLToPath(new URL('../../../../', import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    ...base.resolve,
    alias: [
      { find: '@', replacement: `${root}apps/web/src` },
      {
        find: '@creator-analytics/api-types/testing',
        replacement: `${root}packages/api-types/test/testing.ts`,
      },
      {
        find: '@creator-analytics/api-types',
        replacement: `${root}packages/api-types/src/index.ts`,
      },
      { find: /^react$/, replacement: `${root}apps/web/node_modules/react/index.js` },
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-297/repro/*.test.ts'],
    globalSetup: [],
  },
})
