import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const webModule = (name: string) =>
  fileURLToPath(new URL(`../../../../apps/web/node_modules/${name}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    alias: [
      {
        find: '@',
        replacement: fileURLToPath(new URL('../../../../apps/web/src', import.meta.url)),
      },
      { find: /^react$/, replacement: webModule('react') },
      {
        find: /^@creator-analytics\/api-types$/,
        replacement: webModule('@creator-analytics/api-types'),
      },
    ],
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-295/repro/*.test.ts'],
    globalSetup: [],
  },
})
