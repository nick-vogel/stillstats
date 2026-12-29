import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const webReact = fileURLToPath(new URL('../../../../apps/web/node_modules/react', import.meta.url))

export default defineConfig({
  ...base,
  resolve: { ...base.resolve, alias: { ...(base.resolve?.alias as object), react: webReact } },
  test: { ...base.test, include: ['docs/reviews/stillstats-571/repro/*.test.ts'], globalSetup: [] },
})
