import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const webModules = fileURLToPath(new URL('../../../../apps/web/node_modules', import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    ...base.resolve,
    alias: {
      ...(base.resolve?.alias as Record<string, string>),
      react: `${webModules}/react`,
      'react-dom': `${webModules}/react-dom`,
    },
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-608/repro/*.test.ts'],
    globalSetup: [],
  },
})
