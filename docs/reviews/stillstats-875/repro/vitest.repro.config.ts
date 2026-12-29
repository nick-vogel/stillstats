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
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-875/repro/preload-report-during-load-ahead.test.ts'],
    globalSetup: [],
  },
})
