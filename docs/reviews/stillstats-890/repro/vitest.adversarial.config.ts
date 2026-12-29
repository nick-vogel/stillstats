import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const siteModule = (pkg: string) =>
  fileURLToPath(new URL(`../../../../apps/site/node_modules/${pkg}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    ...base.resolve,
    alias: {
      ...(base.resolve?.alias as Record<string, string>),
      react: siteModule('react'),
      'react-dom': siteModule('react-dom'),
    },
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-890/repro/adversarial-*.test.tsx'],
    globalSetup: [],
  },
})
