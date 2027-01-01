import { defineConfig } from 'vitest/config'
import { pastGitLauncher } from './scripts/lib/past-git-launcher.mjs'

// Non-app tooling suites (scripts, Biome lint plugin fixtures, and eval graders). Kept out of the
// default `pnpm test` loop so local runs skip them and never boot Postgres for them; CI gates all
// three in the parallel `tooling` job feeding `Lint, type check and test`.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.mjs', 'lint/**/*.test.mjs', 'evals/**/*.test.mjs'],
    env: { PATH: pastGitLauncher(process.env.PATH ?? '') },
    provide: { pathBefore: process.env.PATH ?? '' },
    maxWorkers: process.env.VITEST_MAX_WORKERS ? Number(process.env.VITEST_MAX_WORKERS) : 2,
    // Most of these tests start other programs, whose own limits run to 10 seconds, and a busy laptop
    // starts them slowly. Vitest's 5 seconds failed healthy tests there, and each took a rerun.
    testTimeout: 30_000,
  },
})
