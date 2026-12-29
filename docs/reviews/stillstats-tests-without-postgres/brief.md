# Start Postgres only for the tests that use it

It stands in for an issue. Nick chose this on 2026-12-29 from a report on where agents wait.

## 1. What should change, and why?

Every `vitest run` starts a Postgres container and loads the libraries that prepare it, even for one file of pure logic. About two thirds of the test files never use it. A run that holds none of the files that may use Postgres should start none.

## 2. How will we know it works?

- [ ] Given a run of only files that never use Postgres, no container starts, `TEST_DATABASE_ADMIN_URL` is not read, and the tests pass.
- [ ] Given a run with one file or more that may use it, Postgres starts as before.
- [ ] A full `pnpm test`, and each `--shard`, runs the same files as before.
- [ ] A test file outside the list that uses the database harness fails with an error that names the list.
- [ ] A test outside the suite, such as a review's repro with a config of its own on top of `vitest.config.ts`, gets Postgres as before. So does a watch.

## 3. What must stay true?

- Two workers locally (`stillstats#222`), and CI's own count there.
- No CI workflow changes.
- Row-level security tests still run in real Postgres (`.claude/rules/row-level-security-tests.md`).

## 4. What is the risk?

Low. Only test setup changes. The harm to look for is a test that needs Postgres and silently passes, or is skipped, without it.
