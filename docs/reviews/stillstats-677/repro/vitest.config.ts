import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const web = (path: string) =>
  fileURLToPath(new URL(`../../../../apps/web/node_modules/${path}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: { ...base.resolve, alias: { ...base.resolve?.alias, react: web('react') } },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-677/repro/*.test.ts'],
    globalSetup: [],
  },
})
