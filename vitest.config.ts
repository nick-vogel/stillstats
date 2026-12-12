import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { buildHighlights } from './apps/web/highlights-plugin.ts'
import { buildSiteShell } from './apps/web/site-shell-plugin.ts'

const webFixtures = fileURLToPath(new URL('./apps/web/test/fixtures/', import.meta.url))

export default defineConfig({
  // The web app's highlights, for its tests that render the app here: its own fixtures, two app
  // releases on different days, each listing one highlight, and a second release on the later day
  // listing none (apps/web/vite.config.ts).
  // The site's header and footer for its signed-out screen, from the same fixtures.
  plugins: [buildHighlights(webFixtures), buildSiteShell(webFixtures)],
  // The web app's `@/` alias (apps/web/vite.config.ts), for its tests that render the app here.
  resolve: { alias: { '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)) } },
  test: {
    // The env wrapper's tests (scripts/lib), with the packages', so CI runs them bare. The eval
    // task set's own tests (evals/), never the hidden tests its tasks hold. The lint rules' fixture
    // tests (lint/).
    include: [
      '{apps,packages}/*/{src,test}/**/*.test.ts',
      'scripts/**/*.test.mjs',
      'evals/**/*.test.mjs',
      'lint/**/*.test.mjs',
    ],
    globalSetup: ['packages/database/test/global-setup.ts'],
    hookTimeout: 120_000,
    maxWorkers: 2,
    server: {
      deps: {
        inline: [
          /\/node_modules\/wxt\/dist\/(browser|utils\/)/,
          /\/node_modules\/@wxt-dev\/browser\//,
        ],
      },
    },
  },
})
