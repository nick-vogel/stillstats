import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

// A test here sits outside every workspace package, so a bare import of the web app's packages
// resolves to nothing. Each one is pointed at the copy apps/web itself resolves.
const at = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    alias: [
      { find: '@', replacement: at('apps/web/src') },
      {
        find: /^@creator-analytics\/api-types$/,
        replacement: at('packages/api-types/src/index.ts'),
      },
      { find: /^react$/, replacement: at('apps/web/node_modules/react/index.js') },
      { find: /^react-dom\/server$/, replacement: at('apps/web/node_modules/react-dom/server.js') },
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-357/repro/*.test.ts'],
    globalSetup: [],
  },
})
