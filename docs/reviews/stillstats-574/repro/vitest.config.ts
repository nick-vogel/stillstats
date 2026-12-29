import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const react = fileURLToPath(new URL('../../../../apps/web/node_modules/react', import.meta.url))

export default defineConfig({
  ...base,
  resolve: { alias: { ...base.resolve?.alias, react } },
  test: { ...base.test, include: ['docs/reviews/stillstats-574/repro/*.test.ts'], globalSetup: [] },
})
