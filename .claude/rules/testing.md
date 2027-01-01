# Testing

Before a commit, run only the test files for what you changed: `pnpm test <files>` for apps and packages, and
`pnpm exec vitest run --config vitest.tooling.config.ts <files>` for `scripts/`, `lint/` and `evals/`. Give each command
only its own files, since it skips the other's and still passes. CI runs the whole suite on the pull request before every
merge (`docs/merge-rules.md`). Keep `pnpm test` fast, low-friction, and focused on real runtime regressions, so that
neither makes a laptop chug or a pull request wait.

## Rules

1. **Test behavior at the cheapest honest seam.** Unit-test pure logic, config parsing, validation, formatting, and
   state transitions in-process. Reserve Postgres, HTTP servers, WXT/Vite builds, child processes, and the headless
   Chrome walk (`pnpm test:browser`) for thin integration rings covering real database/RLS rules, HTTP/OAuth/Stripe
   wiring, build outputs, and browser layout. Row-level security tests always stay in real Postgres
   (`.claude/rules/row-level-security-tests.md`).
2. **Do not test prose or CSS property values.** Do not assert exact sentences, headings, or copy wording in site
   pages, `README.md`, `docs/`, or research markdown files, and do not assert raw stylesheet property values or
   placeholder pixel heights (`pnpm test:browser` checks real rendered layout in Chrome). Small structural and
   security checks that catch real regressions (such as CSP directives, no inline scripts/styles, no Tailwind
   Preflight, valid JSON-LD/sitemap/robots, and token-only colour guards) are fine.
3. **Do not exhaustively test fakes or manual helper scripts.** Keep compact wire- and SDK-conformance checks for
   `packages/fake-google` and `packages/fake-stripe` so test doubles stay honest, and keep `// Limits:` headers on
   Google stand-in tests (`.claude/rules/youtube-test-limits.md`). Avoid maintaining large unit suites for test
   double internals.
4. **Avoid per-test filesystem churn, redundant builds/HTML parses, and real-time sleeps in the default suite.**
   Share read-only fixtures, parsed DOM templates, and build outputs via Vitest `globalSetup` or file-scoped setup
   with proper teardown (never `process.once('exit')` inside worker helpers). Inject clocks/timers, disable network
   retry backoffs on local test fakes, and do not shrink real async settle or negative-assertion windows to
   razor-thin margins that flake under saturated CI runners.
5. **Keep slow non-app tooling checks out of the default `pnpm test` loop, and keep `maxWorkers: 2` locally.**
   Repo script and Biome lint fixture checks (`pnpm test:tooling`) and the eval grader suite (`pnpm test:evals`) run
   through their own Vitest config without Postgres `globalSetup`, and remain gated in CI's parallel `tooling` job
   feeding `Lint, type check and test`. Keep `maxWorkers: 2` in `vitest.config.ts` so concurrent local worktrees do
   not starve a laptop (`stillstats#222`); CI runners override via `VITEST_MAX_WORKERS`.
