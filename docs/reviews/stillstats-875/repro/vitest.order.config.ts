import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    globalSetup: [],
    fsModuleCache: false,
    include: ['apps/web/src/app-screens-loaded-ahead*.test.ts'],
    sequence: { shuffle: { tests: true }, seed: 42 },
  },
})
