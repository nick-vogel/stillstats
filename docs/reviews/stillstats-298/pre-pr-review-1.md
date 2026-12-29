# stillstats#298 pre-PR review 1 (Gemini)

Review of `stillstats-298-stop-writing-chart-card` at 29948294 against origin/main 944aec4c (one commit, nine files). Reviewer: Gemini 4 Neon (high).

## Standards

Checks: `pnpm typecheck` and `pnpm lint` pass; `pnpm check:private --range origin/main..HEAD` and `--stdin` on the PR title and body pass. `~/.claude/bin/red-check origin/main`: 2 of 7 new tests green on origin/main, both #289 tests in `apps/web/src/preferences.test.ts` (`:132`, `:481`) whose title or input changed only to drop `chartCard`; not a `tests-can-go-red.md` violation. The #417 regression test in `apps/web/src/chart-toggles.test.ts` is red on origin/main and green at HEAD.

1. **LOW** (`whole-surface-of-a-change.md`). `apps/web/src/App.tsx:814` still types `preferences.save` as taking `Preferences`, though `SavedPreferences['save']`, `chartChoiceSaveOf` and `savePreferences` take `PreferencesUpdate`. Function parameter assignability lets it compile, so the eight `preferences.save(...)` calls in App.tsx would still compile with `chartCard`. `columnPreferenceOf` (`apps/web/src/preferences.ts:362`) still returns `Preferences`.
2. **LOW** (`comments-must-be-load-bearing.md`). New comments in `apps/api/src/preferences.ts:68-71` and `packages/api-types/src/preferences.ts:108-111` say the API accepts `chartCard` "until #246's removal ticket drops it". No ticket of #246 drops `chartCard`.
3. **LOW** (`comments-must-be-load-bearing.md`, `leave-the-code-better.md`). Stale comments still say `chartCard` is written beside the chart choice: `apps/api/src/preferences.test.ts:512-513` and `packages/database/src/preferences.ts:48-50`.

## Spec

- AC 1, a choice writes only the set: pass. `chartChoiceSaveOf` returns `{ chartChoice }` alone; no other caller writes `chartCard`.
- AC 2, a stored single `chartCard` with no set reads as a set of one, and `?card=` one chart reads as a set of one: pass, held by existing tests (`apps/web/src/preferences.test.ts:86-88`, `apps/web/src/app.test.ts:3351-3367`, `apps/web/src/route.test.ts:132-135`, `:161`).
- AC 3, the preferences type no longer lists `chartCard` as a key the app writes: partial, the same gap as Standards 1 (LOW).
- The API still accepting `chartCard` on write: sound, since `preferencesOf` refuses a whole body with an unknown key and a tab on the prior release sends both keys; held by `apps/api/src/preferences.test.ts:345`, `:442-453` and `:514-526`.
- #417: fixed, with the regression test at `apps/web/src/chart-toggles.test.ts:318-331` red on origin/main.
- Removing `chartCard` from `preferenceDefaults` changes nothing a creator sees: it had no reader.

**Summary:** Standards 3 findings (LOW). Spec 1 finding (LOW, the same as Standards 1).
