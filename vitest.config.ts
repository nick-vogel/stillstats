import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { buildHighlights } from './apps/web/highlights-plugin.ts'
import { buildSiteShell } from './apps/web/site-shell-plugin.ts'
import { DurationSequencer } from './scripts/lib/shard-by-duration.mjs'

const webFixtures = fileURLToPath(new URL('./apps/web/test/fixtures/', import.meta.url))

export default defineConfig({
  // The web app's highlights (`virtual:highlights` and `virtual:newest-highlight`), for its tests
  // that render the app here: its own fixtures, two app releases on different days, each listing
  // one highlight, and a second release on the later day listing none (apps/web/vite.config.ts).
  // The site's header and footer for its signed-out screen, from the same fixtures.
  plugins: [buildHighlights(webFixtures), buildSiteShell(webFixtures)],
  // The web app's `@/` alias (apps/web/vite.config.ts), for its tests that render the app here.
  resolve: { alias: { '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)) } },
  test: {
    // App and package suites only; non-app tooling suites (scripts, lint fixtures, eval graders)
    // run through vitest.tooling.config.ts (`pnpm test:tooling`, `pnpm test:evals`) and CI's
    // parallel `tooling` job without booting Postgres.
    include: ['{apps,packages}/*/{src,test}/**/*.test.ts'],
    globalSetup: ['packages/database/test/global-setup.ts'],
    hookTimeout: 120_000,
    // Read only with `--shard`, as CI runs the suite: it balances the shards by time.
    sequence: { sequencer: DurationSequencer },
    // Capped at 2 locally so concurrent worktree runs do not starve a laptop (stillstats#222);
    // CI overrides via VITEST_MAX_WORKERS=4 on its 4-vCPU runners.
    maxWorkers: process.env.VITEST_MAX_WORKERS ? Number(process.env.VITEST_MAX_WORKERS) : 2,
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
