import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const siteModules = fileURLToPath(new URL('../../../../apps/site/node_modules/', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      react: `${siteModules}react`,
      'react-dom': `${siteModules}react-dom`,
    },
  },
  test: {
    environment: 'happy-dom',
    include: ['docs/reviews/stillstats-890/repro/*.test.tsx'],
  },
})
