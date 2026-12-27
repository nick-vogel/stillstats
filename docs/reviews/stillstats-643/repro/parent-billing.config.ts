import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  resolve: {
    alias: [
      ...Object.entries(base.resolve?.alias ?? {}).map(([find, replacement]) => ({
        find,
        replacement,
      })),
      { find: /^\.\/routes\/billing\.ts$/, replacement: process.env.BILLING_ROUTE as string },
    ],
  },
  test: { ...base.test, include: ['apps/api/src/checkout.test.ts'], maxWorkers: 1 },
})
