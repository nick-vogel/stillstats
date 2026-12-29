# Tell agents that most tests run without Docker

It stands in for an issue. Nick asked on 2026-12-29 for fixes to the failures that come back in the agent history, each scored with the eval of #891.

## 1. What should change, and why?

Since #897, `pnpm test <file>` starts Postgres only for the files that `packages/database/test/uses-postgres.ts` names, and nothing told an agent so. It saw a `globalSetup` and wrote a Vitest config of its own to get past Docker. A short section in `AGENTS.md` says what the command runs and when it needs Docker.

## 2. How will we know it works?

- [ ] Every statement in the section is true of the repository as it stands.
- [ ] A throwaway `*.test.ts` file beside code in `apps/web/src` runs with `pnpm test <file>` while Docker is off, with no config of its own.
- [ ] It contradicts nothing in `.claude/rules/testing.md`.

## 3. What must stay true?

- No test, config or CI workflow changes.

## 4. What is the risk?

Low. Every session reads these lines, so the harm to look for is a false statement, or one that sends an agent to do the wrong thing.
