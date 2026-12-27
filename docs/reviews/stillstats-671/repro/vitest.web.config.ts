import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    alias: [
      { find: '@', replacement: root('apps/web/src') },
      { find: /^react$/, replacement: root('apps/web/node_modules/react') },
      { find: /^react-dom\/client$/, replacement: root('apps/web/node_modules/react-dom/client') },
      { find: /^react-dom$/, replacement: root('apps/web/node_modules/react-dom') },
      {
        find: /^@creator-analytics\/api-types$/,
        replacement: root('packages/api-types/src/index.ts'),
      },
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-671/repro/admin-grants-404-race.test.ts'],
    globalSetup: [],
  },
})
