import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const webModules = (pkg: string) =>
  fileURLToPath(new URL(`../../../../apps/web/node_modules/${pkg}`, import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    alias: {
      ...base.resolve?.alias,
      react: webModules('react'),
      'react-dom': webModules('react-dom'),
      '@tanstack/charts/cursor': webModules('@tanstack/charts/dist/cursor-public.js'),
      '@tanstack/charts/scene': webModules('@tanstack/charts/dist/scene.js'),
    },
  },
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-534/repro/*.test.ts'],
    globalSetup: [],
  },
})
