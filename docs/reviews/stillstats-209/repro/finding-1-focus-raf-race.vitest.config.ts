import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const web = (path: string) =>
  fileURLToPath(new URL(`../../../../apps/web/${path}`, import.meta.url))

export default defineConfig({
  root,
  resolve: {
    alias: {
      '@': web('src'),
      'react/jsx-dev-runtime': web('node_modules/react/jsx-dev-runtime.js'),
      'react/jsx-runtime': web('node_modules/react/jsx-runtime.js'),
      'react-dom/client': web('node_modules/react-dom/client.js'),
      'react-dom': web('node_modules/react-dom/index.js'),
      react: web('node_modules/react/index.js'),
    },
  },
  test: {
    include: ['docs/reviews/stillstats-209/repro/finding-1-focus-raf-race.test.ts'],
  },
})
