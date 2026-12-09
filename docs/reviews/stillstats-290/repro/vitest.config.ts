import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const at = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    alias: [
      { find: '@', replacement: at('apps/web/src') },
      { find: /^react$/, replacement: at('apps/web/node_modules/react') },
      {
        find: /^@creator-analytics\/api-types$/,
        replacement: at('packages/api-types/src/index.ts'),
      },
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-290/repro/*.test.ts'],
    globalSetup: [],
  },
})
