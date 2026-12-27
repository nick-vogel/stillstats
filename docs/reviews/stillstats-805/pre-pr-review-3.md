# Pre-PR review: stillstats#805 derive state during render in nine web app effects (adversarial)

**Branch:** `stillstats-805-derive-in-render` vs `origin/main` (merge-base `9c6afee7`)
**Reviewed at:** HEAD `40becf5a` (`stillstats#805 pre-PR review 2`), 23 files total, +966 / −174 (clean working tree at start)
**Reviewed against:** `nick-vogel/stillstats#805`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                     | Method                                                                                                                                                                                                                                                             | Result                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Branch test suites on HEAD                                                                                                                | `pnpm exec vitest run apps/web/src/selection-change.test.ts apps/web/src/layout-dialog.test.ts apps/web/src/sponsor-report.test.ts apps/web/src/phone-video-list.test.ts apps/web/src/placeholder.test.ts apps/web/src/video-detail.test.ts --no-file-parallelism` | pass (6 files)                                                                                            |
| Web typecheck                                                                                                                             | `pnpm --filter @creator-analytics/web typecheck`                                                                                                                                                                                                                   | pass                                                                                                      |
| Repo lint                                                                                                                                 | `pnpm lint`                                                                                                                                                                                                                                                        | pass (0 errors)                                                                                           |
| Web production build                                                                                                                      | `pnpm --filter @creator-analytics/web build`                                                                                                                                                                                                                       | pass                                                                                                      |
| Public repository guard                                                                                                                   | `pnpm check:private`                                                                                                                                                                                                                                               | pass                                                                                                      |
| Attack 1: `ChannelSummaryFigures` refresh across `last28 -> first7 -> last28` and currency switch                                         | Vitest happy-dom attack harness against `App` and `useViewInSavedCurrency`                                                                                                                                                                                         | held                                                                                                      |
| Attack 2: `useViewInSavedCurrency` `selection` `[null]` to `[undefined]` collision                                                        | `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/adversarial.config.mts --root .`                                                                                                                                                                  | **broke** (Finding 1, LOW)                                                                                |
| Attack 3: `useViewInSavedCurrency` `read` `null` to function with unchanged `selection`                                                   | `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/adversarial.config.mts --root .`                                                                                                                                                                  | **broke** (Finding 2, LOW)                                                                                |
| Attack 4: `VideoDetail` channel switch clearing figures and `channelBounds`, `lastProcessedDay` update, and `invalid-range` fallback      | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 5: `SponsorReport` concurrent `choose()` follow-up read across `video-1 -> video-2 -> video-1` and choice refusal navigation       | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 6: `Audience` channel switch clearing countries in every draw and `invalid-range` fallback                                         | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 7: `Upgrade` channel switch clearing comparisons and prices while format switch retains prices                                     | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 8: `App` `failedSave` render-phase reset across `A -> B -> A`, revert-to-address toast preservation, and `lost` isolation          | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 9: `VideoList` `silentPhoneSort` render-phase reset across window change and return                                                | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 10: `VideoSheets` `Filters` close/reopen reset, unsafe integer and spaces-only Enter focus, and Clear button when `applied === ''` | Vitest happy-dom attack harness against `App`                                                                                                                                                                                                                      | held                                                                                                      |
| Attack 11: `VideoSheets` `Filters` `history` toggle `true -> false -> true` while sheet stays open                                        | `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/adversarial.config.mts --root .`                                                                                                                                                                  | **broke** (Finding 3, LOW)                                                                                |
| Attack 12: `LayoutDialog` `SavedLayoutChoices` stale in-flight `onRename` across close/reopen and Cancel focus return                     | Vitest happy-dom attack harness against `LayoutDialog`                                                                                                                                                                                                             | held                                                                                                      |
| Attack 13: `useRequestState` discarded render exposing previous `held.value` to caller render body                                        | Code inspection of `apps/web/src/api.ts` and all 5 callers                                                                                                                                                                                                         | cleared                                                                                                   |
| Attack 14: `eslint-plugin-react-hooks` `set-state-in-effect` rule on the nine changed sites                                               | Checked `node_modules` for `eslint-plugin-react-hooks`                                                                                                                                                                                                             | not run (package absent; manual check shows no synchronous local `setState` in effects at the nine sites) |

**Overall:** Every user-facing selection-change, concurrency, focus, and navigation path across all nine refactored sites held under execution, including `ChannelSummaryFigures`, `VideoDetail`, `Audience`, `SponsorReport`, `Upgrade`, `App`, `VideoList`, `VideoSheets`, and `LayoutDialog`. Three LOW edge-case defects were proved by execution: one introduced helper-contract collision (`null` vs `undefined` in `useViewInSavedCurrency`) and two pre-existing edge cases (`useViewInSavedCurrency` enabling `read` without changing `selection`, and `VideoSheets` keeping stale validation text if `history` toggles off and back on while the sheet remains open). No CRITICAL, HIGH, or MEDIUM breaks were found.

## Confirmed Issues

### 1. `useViewInSavedCurrency` collapses `null` and `undefined` in `selection` via `JSON.stringify` — LOW

- **Location:** `apps/web/src/preferences.ts:423`
- **Attribution:** introduced by `8db57835` (`stillstats#805 show no old answer under a new selection, and derive state in render`). On `$BASE` (`9c6afee7:apps/web/src/preferences.ts:410-425`), `useViewInSavedCurrency` forwarded `deps` directly to React's `useEffect`, which compares elements with `Object.is` (`Object.is(null, undefined) === false`). `git log --oneline --reverse -S'JSON.stringify([...selection, currency])' 9c6afee7..HEAD` returns `8db57835`.
- **Real-world trigger:** No current caller in the repo passes a `selection` slot that transitions between `null` and `undefined`: `ChannelSummaryFigures.tsx:673-676` passes `channelId: string | null`, `range?.from: string | undefined`, `range?.to: string | undefined`, and non-null strings; `VideoDetail.tsx:774-777` passes the same slot types. Capped at LOW as a manufactured input under the current callers: upgrade to MEDIUM if a caller passes a `selection` element where `null` and `undefined` denote distinct selections (check via `git grep -n 'useViewInSavedCurrency' apps/`).

**Evidence** — `apps/web/src/preferences.ts:417-432`

```ts
export function useViewInSavedCurrency<V>(
  read: (() => Promise<V>) | null,
  selection: readonly (string | null | undefined)[],
): [V | RefusedView | null, (view: V | RefusedView) => void] {
  const { saved, settled } = usePreferences()
  const currency = currencyOf(saved)
  const [view, setView] = useRequestState<V | RefusedView>(JSON.stringify([...selection, currency]))
```

**Failure mode** — Rendering a component using `useViewInSavedCurrency(read, [null])` with a stable `settled` function (as `App.tsx:639` provides) resolves `'answer-1'`; re-rendering with `selection = [undefined]` serializes both keys to `'[null,"USD"]'`, so `useRequestState` keeps the same request token, keeps `'answer-1'` on view, and never invokes `read` again (`calls === 1` instead of `2`).

**Recommended fix**

```diff
--- a/apps/web/src/preferences.ts
+++ b/apps/web/src/preferences.ts
@@ -420,7 +420,13 @@ export function useViewInSavedCurrency<V>(
 ): [V | RefusedView | null, (view: V | RefusedView) => void] {
   const { saved, settled } = usePreferences()
   const currency = currencyOf(saved)
-  const [view, setView] = useRequestState<V | RefusedView>(JSON.stringify([...selection, currency]))
+  const [view, setView] = useRequestState<V | RefusedView>(
+    JSON.stringify([
+      read !== null,
+      ...selection.map((each) => (each === undefined ? ['u'] : each)),
+      currency,
+    ]),
+  )
   // biome-ignore lint/correctness/useExhaustiveDependencies: `setView` is another one for each selection and currency, which name what `read` reads
   useEffect(() => {
     if (!read) return
```

**Remediation brief**

- **Design intent:** `useViewInSavedCurrency` owns the request identity for screens whose API read depends on a caller-supplied `selection` tuple plus the saved currency. Distinct `(read !== null, selection, currency)` tuples must produce distinct string keys for `useRequestState` so the previous answer clears on the first render and the effect re-runs. Mapping `undefined` to `['u']` separates it unambiguously from `null` (`null`) and every `string` (`"..."`) in JSON.
- **Full surface:** `apps/web/src/preferences.ts:423` (shared with Finding 2). Callers verified via `git grep -n 'useViewInSavedCurrency' apps/`: `apps/web/src/ChannelSummaryFigures.tsx:673-676`, `apps/web/src/VideoDetail.tsx:774-777`. Neither caller needs changes.
- **Must preserve:** Selection-change clearing, refusal clearing, leave-and-return re-fetching, and currency re-fetching in `apps/web/src/selection-change.test.ts`, `apps/web/src/card-change.test.ts`, `apps/web/src/app-video.test.ts`, and `apps/web/src/preferences.test.ts`. Inline `read` closures passed with an unchanged `selection` and `currency` must still not re-trigger fetches while `read !== null` remains true.
- **Do not touch:** `useRequestState` in `apps/web/src/api.ts:43-49` (Attack 13 cleared).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/adversarial.config.mts --root .` (`Finding 1` in `docs/reviews/stillstats-805/repro/adversarial.test.ts:19-56`).

### 2. `useViewInSavedCurrency` never fetches when `read` transitions from `null` to a function with unchanged `selection` — LOW

- **Location:** `apps/web/src/preferences.ts:423-431`
- **Attribution:** pre-existing, untouched. On `$BASE` (`9c6afee7:apps/web/src/preferences.ts:417-424`), the effect dependency array `[...deps, currency, settled]` already omitted `read !== null`, so toggling `read` from `null` to a function without changing `deps` did not re-run the effect either. This branch replaced `...deps, currency` with `setView` derived from `JSON.stringify([...selection, currency])`, keeping the same omission.
- **Real-world trigger:** Neither current caller can hit this because both derive `read === null` purely from values already included in `selection` (`summary && channelId !== null` in `ChannelSummaryFigures.tsx:674` and `channelId === null` in `VideoDetail.tsx:775`). Capped at LOW as a manufactured input under current callers: upgrade to MEDIUM if a caller gates `read` on a flag omitted from `selection` (check via `git grep -n 'useViewInSavedCurrency' apps/`).

**Evidence** — `apps/web/src/preferences.ts:423-431`

```ts
  const [view, setView] = useRequestState<V | RefusedView>(JSON.stringify([...selection, currency]))
  // biome-ignore lint/correctness/useExhaustiveDependencies: `setView` is another one for each selection and currency, which name what `read` reads
  useEffect(() => {
    if (!read) return
    return latestOnly(settled().then(read), setView, (message) =>
      setView({ kind: 'refused', message }),
    )
  }, [setView, settled])
```

**Failure mode** — Mounting with `useViewInSavedCurrency(null, ['c-1', 'last28'])` and a stable `settled`, then re-rendering with `useViewInSavedCurrency(readFn, ['c-1', 'last28'])`, keeps the same `setView` identity so the effect never re-runs (`calls === 0`, view remains `null`). Conversely, transitioning from a function back to `null` with unchanged `selection` would keep the old view on screen.

**Recommended fix** — Same single-expression change at `apps/web/src/preferences.ts:423` shown in Finding 1 (`read !== null` included in the key passed to `useRequestState`).

**Remediation brief**

- **Design intent:** Including `read !== null` in the `useRequestState` key ensures enabling `read` allocates a new request token and runs the effect, disabling `read` clears the view immediately on render, and normal re-renders that create a new inline `read` closure while `read !== null` stays `true` do not re-fetch.
- **Full surface:** `apps/web/src/preferences.ts:423` (same edit as Finding 1). Callers verified: `apps/web/src/ChannelSummaryFigures.tsx:673-676`, `apps/web/src/VideoDetail.tsx:774-777`.
- **Must preserve:** Same suites as Finding 1 (`apps/web/src/selection-change.test.ts`, `apps/web/src/card-change.test.ts`, `apps/web/src/app-video.test.ts`, `apps/web/src/preferences.test.ts`). Do not put `read` itself in the `useEffect` dependency array, because both callers pass inline arrow functions that change identity on every render.
- **Do not touch:** `useRequestState` in `apps/web/src/api.ts:43-49` (Attack 13 cleared).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/adversarial.config.mts --root .` (`Finding 2` in `docs/reviews/stillstats-805/repro/adversarial.test.ts:59-103`).

### 3. `VideoSheets` `Filters` keeps stale `text` and `aria-invalid` after `history` toggles `false` then `true` while open — LOW

- **Location:** `apps/web/src/VideoSheets.tsx:26-32`
- **Attribution:** pre-existing, untouched. On `$BASE` (`9c6afee7:apps/web/src/VideoSheets.tsx:22-28`), `const [invalid, setInvalid] = useState(false)` also lived in `Filters` above `{history && ...}` and was reset only in `useLayoutEffect([applied])` and the Clear button, never when `history` turned `false`. Commit `8db57835` replaced `invalid` + `useLayoutEffect` with `text` + `lastApplied`, preserving the same lifetime across `history` toggles.
- **Real-world trigger:** On a phone viewport with `release_phone_controls` enabled and a paid channel whose stored history exists on unlisted/private videos (`visibility='all'` returns `answer.history`) but not on public videos (`visibility='public'` omits `answer.history`), the creator opens Filters with no applied minimum, types an invalid draft such as `0` (triggering the error alert), toggles "Show unlisted and private" off inside the sheet (which hides and unmounts the input), and toggles it back on. The remounted input is empty (`""`) yet renders `aria-invalid="true"` and the error alert.

**Evidence** — `apps/web/src/VideoSheets.tsx:26-32`

```tsx
  const [text, setText] = useState(applied)
  const [lastApplied, setLastApplied] = useState(applied)
  if (lastApplied !== applied) {
    setLastApplied(applied)
    setText(applied)
  }
  const invalid = minimumChange(text) === null
```

**Failure mode** — With `route.minImpressions === undefined` (`applied === ''`) and `history === true`, entering `'0'` sets `text = '0'` and `invalid = true`. Toggling `history` to `false` unmounts the `<input>`, then toggling `history` back to `true` remounts `<input defaultValue="" />` with `field.value === ''` while `text` remains `'0'`, leaving `aria-invalid="true"` and `[role="alert"]` visible on an empty valid field.

**Recommended fix**

```diff
--- a/apps/web/src/VideoSheets.tsx
+++ b/apps/web/src/VideoSheets.tsx
@@ -25,7 +25,7 @@ function Filters({ route, history, visibilitySwitch, changeControl }: VideoChoic
   // its own value, and a newly applied minimum replaces both.
   const [text, setText] = useState(applied)
   const [lastApplied, setLastApplied] = useState(applied)
-  if (lastApplied !== applied) {
+  if (lastApplied !== applied || (!history && text !== applied)) {
     setLastApplied(applied)
     setText(applied)
   }
```

**Remediation brief**

- **Design intent:** `text` tracks the mounted minimum-impressions `<input>`'s draft so `invalid` stays derived during render. Once `history` becomes `false`, that `<input>` unmounts and discards any uncommitted DOM value, so `text` must return to `applied` to match the `defaultValue={applied}` a later remount will display.
- **Full surface:** `apps/web/src/VideoSheets.tsx:28`. Desktop `MinImpressionsField` in `apps/web/src/VideoList.tsx:136-175` mounts inside `{history && <HistoryFilters ... />}` and holds no separate invalid state, so it is unaffected.
- **Must preserve:** Focus staying in the minimum-impressions input on Enter (valid and invalid drafts), focus moving to `[role="switch"]` when `hadHistory.current && !history` (`apps/web/src/VideoSheets.tsx:39-44`), Clear resetting both `field.current.value` and `text`, and sheet close/reopen reset. Pinned by `apps/web/src/phone-video-list.test.ts`.
- **Do not touch:** `useLayoutEffect` syncing `field.current.value = applied` (`apps/web/src/VideoSheets.tsx:33-35`) and the focus-rescue `useLayoutEffect` (`apps/web/src/VideoSheets.tsx:39-44`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/adversarial.config.mts --root .` (`Finding 3` in `docs/reviews/stillstats-805/repro/adversarial.test.ts:105-163`).

## Reviewed and Dismissed

- held: Attack 1 (`ChannelSummaryFigures` refresh across `last28 -> first7 -> last28` and currency switch) — a held compare refresh from `last28` neither fills the return placeholder nor clobbers the return read after visiting `first7` where `summary === null`, and changing currency from `USD` to `EUR` clears the old figure on the first committed render.
- held: Attack 4 (`VideoDetail` channel switch, `channelBounds` propagation, and `invalid-range` fallback) — switching `c-1` to `c-2` clears both video figures and `Data through` bounds in every committed render, a newer `lastProcessedDay` updates `App`'s `channelBounds` and carries back to the list, and an `invalid-range` refusal falls back cleanly.
- held: Attack 5 (`SponsorReport` concurrent `choose()` follow-up read and choice refusal navigation) — a held follow-up read from `choose()` on `video-1` is ignored after navigating `video-1 -> video-2 -> video-1`, and a choice refusal alert on `video-1` appears in zero draws on `video-2`.
- held: Attack 6 (`Audience` channel switch and `invalid-range` fallback) — switching `c-1` to `c-2` draws no `c-1` countries in any committed render, and an `invalid-range` refusal falls back cleanly to the default window.
- held: Attack 7 (`Upgrade` channel switch and format switch) — switching `c-1` to `c-2` clears both comparison counts and pricing cards in every committed render, while changing format on `c-1` clears comparison counts immediately and retains `c-1`'s pricing cards as intended.
- held: Attack 8 (`App` `failedSave` render-phase reset, address revert, and `lost` isolation) — navigating away from an address with a failed-save toast draws zero renders of the toast on the new address and does not restore it on return, a failed `pageSize` save reverting back to the prior address still shows its toast, and previously dropped `lost` keys do not leak into a later failure on the same address.
- held: Attack 9 (`VideoList` `silentPhoneSort` render-phase reset) — after choosing a sort via phone Sort by, changing the window and returning to the same `window:sort` key announces in the polite live region again rather than remaining silenced.
- held: Attack 10 (`VideoSheets` `Filters` close/reopen, unsafe integer, spaces-only Enter, and Clear button) — closing and reopening Filters discards an unsaved invalid draft and error, Enter on `Number.MAX_SAFE_INTEGER + 1` marks invalid and keeps focus, Enter on spaces-only clears `minImpressions` and keeps focus, and Clear resets invalid state even when `applied` was already empty.
- held: Attack 12 (`LayoutDialog` `SavedLayoutChoices` stale `onRename` and Cancel focus return) — closing and reopening `LayoutDialog` unmounts `SavedLayoutChoices` so an in-flight `onRename` from before close does not close a rename dialog opened after reopen, and cancelling Rename returns focus to the Rename button.
- cleared: Attack 13 (`apps/web/src/api.ts:43-49`, `useRequestState` discarded render) — on the render where `request.key !== key`, `useRequestState` calls `setRequest({ key })` and returns the previous `held.value` for the remainder of that render pass before React discards it and immediately restarts the component; inspecting all five callers (`Audience.tsx`, `SponsorReport.tsx`, `Upgrade.tsx`, `ChannelSummaryFigures.tsx`, `VideoDetail.tsx`) confirms none mutates refs, triggers side effects, or throws during that discarded render, and React commits no DOM and renders no children from it.
- not run: Attack 14 (`eslint-plugin-react-hooks` `set-state-in-effect` automated lint check) — `eslint-plugin-react-hooks` is not installed in `node_modules` (a plain script cannot import it and no repo runner configures it); manual review of every `useEffect` and `useLayoutEffect` in all modified files confirms no remaining synchronous local `setState` in effects at any of the nine changed sites.

## Verdict

Ready to merge with follow-ups: **0 CRITICAL, 0 HIGH, 0 MEDIUM, 3 LOW** (0 merge blockers; Findings 1–3 are LOW follow-ups).
