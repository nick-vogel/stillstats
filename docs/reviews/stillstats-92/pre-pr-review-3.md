# Pre-PR review: stillstats#92 Studio new video analytics page (adversarial)

**Branch:** `stillstats-92-studio-hub-overview` vs `origin/main` (merge-base `27f14e617df7258bee8e399cec4b9506d9eb74bf`, Merge pull request #856 from nick-vogel/t3/clean-up-prs-issues-stillstats)
**Reviewed at:** HEAD `439558eb273caf6e86823f9c8ceb15b4fc397909` (`stillstats#92 pre-PR review 2`), 0 uncommitted changes, 21 files total, +1844 / −54
**Reviewed against:** `nick-vogel/stillstats#92` ("Extension: engaged views on Studio's new video analytics page"), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `youtube-test-limits.md`), `docs/adr/0008-studio-only-extension-on-the-official-api.md`, `CONTEXT.md`
**Date:** 2026-12-28
**Reviewer:** Gemini Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                                  | Method                                                                                                                                                                                                                                                                | Result                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Extension analytics, watcher, surface & boundary suites                                                | `pnpm exec vitest run apps/extension/src/surfaces/analytics-hub.test.ts apps/extension/src/surfaces/analytics.test.ts apps/extension/src/surfaces/page-watcher.test.ts apps/extension/src/surfaces/studio-surfaces.test.ts apps/extension/test/page-boundary.test.ts` | Passed: 5 files, 154 tests                                                                                                                                                                             |
| Adjacent Studio & YouTube surface suites                                                               | `pnpm exec vitest run apps/extension/src/surfaces/card.test.ts apps/extension/src/surfaces/content-list.test.ts apps/extension/src/surfaces/shorts.test.ts`                                                                                                           | Passed: 3 files, 259 tests                                                                                                                                                                             |
| Extension typecheck, repo lint & test-limits check                                                     | `pnpm --filter @creator-analytics/extension typecheck && pnpm lint`                                                                                                                                                                                                   | Passed (exit 0; 0 errors)                                                                                                                                                                              |
| Private-terms & public-repo history check                                                              | `pnpm check:private --range 27f14e617df7258bee8e399cec4b9506d9eb74bf..HEAD` + HTML fixture tag/handler/URL scan                                                                                                                                                       | Passed: 0 private terms, 0 script/style/svg/handler leaks in all 5 hub fixtures                                                                                                                        |
| Attack 1: `hubWindowOf` non-ASCII decimal digits (`bn`, `fa`, `ar-EG`, `mr`, fullwidth)                | Executed Vitest repro (`docs/reviews/stillstats-92/repro/hub-localized-digits-repro.test.ts`) against saved hub fixtures                                                                                                                                              | **Broke** (8/8 cases fell back to `lifetime` + `"Lifetime"` instead of `last7`/`last28`/`last90`/`last365`)                                                                                            |
| Attack 2: `hubWindowOf` ASCII edge inputs & repeated More-menu `Text.data` switches                    | Executed Vitest probe (`90 days` -> `365 days` -> `First 24 hours` -> `2026` -> `7月` -> `90 days`, whitespace, `07 days`, `7–28 Oct`, empty, `12月`, `More`)                                                                                                         | **Held**                                                                                                                                                                                               |
| Attack 3: Concurrency on period switch after shown & rapid double switch                               | Executed Vitest probe (`28 days` shown -> slow `7 days` -> `Since published`, late `7 days` resolution)                                                                                                                                                               | **Held** (stale `28 days` removed immediately; late `7 days` discarded)                                                                                                                                |
| Attack 4: Section replace / detach while read is in flight                                             | Executed Vitest probe (section swapped to `7 days` mid-read; section detached while `28 days` resolves then `7 days` mounts from cache)                                                                                                                               | **Held** (neither drew stale data; detached redraw cleared cleanly)                                                                                                                                    |
| Attack 5: `ahead` pass before `wxt:locationchange` on `hub_overview` (normal & mid-read period switch) | Executed Vitest probe from Dashboard to `hub_overview` ahead of `navigated()`                                                                                                                                                                                         | **Held** (correct figure kept and shown once; mid-read switch discarded stale `28 days` and drew `7 days`)                                                                                             |
| Attack 6: Failure paths on `hub_overview` (initial & on period switch after shown)                     | Executed Vitest probe (`ask` rejection, `failed`, `connection_revoked`, `channel-not-in-stillstats`, `host-access-withheld`, `awaitingProcessing`)                                                                                                                    | **Held** (previous period's figure always removed; line state or `"Not processed yet"` shown cleanly)                                                                                                  |
| Attack 7: Partial DOM / Views card skeleton / metric redraw / cross-video navigation                   | Executed Vitest probe (Views card without `ytcp-simple-metric-view-model` while Watch time has one; metric row replace; `ownvideo002` -> `ownvideo003`)                                                                                                               | **Held** (never placed in Watch time card; re-placed on redraw; old video hosts cleared immediately)                                                                                                   |
| Attack 8: `studio-url.ts` edge cases & differential vs `$BASE`                                         | Executed Vitest differential probe importing `$BASE` `studio-url.ts` alongside HEAD across 11 legacy URLs and 7 hub/explore/invalid URLs                                                                                                                              | **Held** (100% identical on legacy URLs; hub URLs matched/excluded accurately)                                                                                                                         |
| Attack 9: `studioSurfaces` multi-surface navigation & `youtubeSurfaces` `watchesText` isolation        | Executed Vitest probe (Dashboard sign-in click -> `hub_overview` release -> detail link click -> `hub_reach` teardown; `youtubeSurfaces` `watchesText` check)                                                                                                         | **Held**                                                                                                                                                                                               |
| Attack 10: `renderVideoAnalytics` hub styles, theme inheritance, clipping & screen-reader order        | Executed Vitest probe inspecting shadow CSS and spoken tree (`hub: true` and `hub: false`)                                                                                                                                                                            | **Held** (no hardcoded colours, no clipping rules, spoken order `"engaged views Stillstats 1,234 Lifetime"`)                                                                                           |
| Attack 11: In-place `data-target-id` update on navigation                                              | Executed Vitest probe navigating `ownvideo002` -> `ownvideo003` with attribute-only `data-target-id` mutation                                                                                                                                                         | **Held** (old host removal triggered follow-up pass; `ownvideo003` placed within 500 ms)                                                                                                               |
| Attack 12: Live-Chrome CSS cascade on real Studio stylesheet (`studio.css`)                            | Checked repo for `apps/extension/test/fixtures/studio/studio.css`                                                                                                                                                                                                     | **Cleared** (`studio.css` is gitignored per `public-repository.md`; existing `:host` rules verified against `render.ts:100-108` chrome hand-check note and `analytics-hub.test.ts:2-10` limits header) |

**Overall:** The new hub analytics surface, its in-page period-switch concurrency handling, failure paths, DOM selectors, URL routing, and multi-surface integration all held under adversarial execution. One defect broke under execution: `hubWindowOf` matches only ASCII digits (`/\d+/g`), so YouTube Studio locales that render native Unicode decimal digits (such as Bengali, Persian, Marathi, Nepali, Burmese, or regional Arabic) never match any of the four supported windows and always fall back to `"Lifetime"`. Fixing that digit normalization in `apps/extension/src/surfaces/analytics.ts` closes the single merge blocker.

## Confirmed Issues

### 1. Localized non-ASCII digits in Studio's period chip always fall back to Lifetime — MEDIUM

- **Location:** `apps/extension/src/surfaces/analytics.ts:50-61`
- **Attribution:** introduced — `git show 27f14e617df7258bee8e399cec4b9506d9eb74bf:apps/extension/src/surfaces/analytics.ts | grep -n -A8 'hubWindowOf'` returns nothing; `git log --oneline --reverse -S'hubWindowOf' 27f14e617df7258bee8e399cec4b9506d9eb74bf..HEAD` points to `ee2c6240` (`stillstats#92 Show engaged views on Studio's new video analytics page`).
- **Real-world trigger:** Any creator using YouTube Studio in a locale whose numbering system uses non-ASCII Unicode decimal digits — such as Bengali (`bn`: `৭ দিন`, `২৮ দিন`, `৯০ দিন`, `৩৬৫ দিন`), Persian (`fa`: `۷ روز`, `۲۸ روز`, `۹۰ روز`, `۳۶۵ روز`), Marathi (`mr`: `७ दिवस`, `२८ दिवस`, `९० दिवस`, `३६৫`), Nepali (`ne`), Burmese (`my`), or Eastern Arabic (`ar-EG`: `٧ أيام`, `٢٨ يومًا`) — opens `/video/<id>/analytics/hub_overview` on any supported period. Official Google Support pages on `support.google.com` document YouTube Studio analytics timeframes using these native digits (`২৮ দিন`, `২৮ روز`, `२८ दिवस`). Because the surface truthfully displays `"Lifetime"` under the figure rather than silently mislabeling a lifetime count, this does not reach HIGH, but it breaks `stillstats#92` acceptance criterion 1 ("A video's new analytics page shows engaged views for the tab that's selected") across every supported window for creators in those locales. Confirm in live Studio by switching Studio's language to Bengali or Persian and inspecting `chip-bar-view-model button[aria-selected="true"]` on `/video/<id>/analytics/hub_overview`.

**Evidence** — `apps/extension/src/surfaces/analytics.ts:50-61`:

```ts
function hubWindowOf({
  words,
  fromMenu,
}: {
  words: string
  fromMenu: boolean
}): VideoWindow | undefined {
  const [days, ...others] = words.match(/\d+/g) ?? []
  if (days === undefined || others.length > 0 || (fromMenu && Number(days) <= 12)) return undefined
  return windowsByDays[days]
}
```

**Failure mode** — When `hubPeriodIn(section)` returns `{ words: '২৮ দিন', fromMenu: false }` (Bengali "28 days"), `{ words: '৭ দিন', fromMenu: false }` (Bengali "7 days"), `{ words: '৯০ দিন', fromMenu: true }` (Bengali "90 days"), `{ words: '৩৬৫ দিন', fromMenu: true }` (Bengali "365 days"), `{ words: '۲۸ روز', fromMenu: false }` (Persian), `{ words: '٢٨ يومًا', fromMenu: false }` (Arabic-Indic), `{ words: '२८ दिवस', fromMenu: false }` (Marathi), or `{ words: '２８日間', fromMenu: false }` (fullwidth), JavaScript's `/\d+/g` matches only ASCII `[0-9]` and returns `null`. `hubWindowOf` returns `undefined`, so `periodOf` requests `window: 'lifetime'`, renders `"Lifetime"` under the figure, and links `window=lifetime` instead of reading `last7`, `last28`, `last90`, or `last365`. Proved by `docs/reviews/stillstats-92/repro/hub-localized-digits-repro.test.ts` (8/8 cases failed, each requesting `['lifetime']` instead of the selected window).

**Recommended fix** — Normalize any Unicode decimal digit (`\p{Nd}`) in `words` to its ASCII `'0'`–`'9'` equivalent before extracting digit runs in `hubWindowOf`:

```diff
--- a/apps/extension/src/surfaces/analytics.ts
+++ b/apps/extension/src/surfaces/analytics.ts
@@ -43,6 +43,19 @@ const windowsByDays: Record<string, VideoWindow> = {
   '365': 'last365',
 }
 
+function asciiDigits(text: string): string {
+  return text.replace(/\p{Nd}/gu, (digit) => {
+    let cp = digit.codePointAt(0) ?? 0
+    if (cp <= 0x39) return digit
+    let offset = 0
+    while (cp > 0 && /\p{Nd}/u.test(String.fromCodePoint(cp - 1))) {
+      cp -= 1
+      offset += 1
+    }
+    return String(offset % 10)
+  })
+}
+
 /**
  * The API's window for the new page's selected period, or undefined for one it has none for. The
  * page names a period only in Studio's language, so it is known by the one number in its words. The
@@ -55,7 +68,7 @@ function hubWindowOf({
   words: string
   fromMenu: boolean
 }): VideoWindow | undefined {
-  const [days, ...others] = words.match(/\d+/g) ?? []
+  const [days, ...others] = asciiDigits(words).match(/\d+/g) ?? []
   if (days === undefined || others.length > 0 || (fromMenu && Number(days) <= 12)) return undefined
   return windowsByDays[days]
 }
```

**Remediation brief**

- **Design intent:** Studio's new video analytics page (`/video/<id>/analytics/hub_overview`) keeps one URL across all periods and exposes the selected period only as localized text inside `chip-bar-view-model button[aria-selected="true"]`. `hubWindowOf` maps that text to a `VideoWindow` by extracting its sole integer (`7`, `28`, `90`, `365`), rejecting strings with zero or multiple numbers and rejecting numbers `<= 12` when `fromMenu` is true (so numeric month names like `"7月"` or `"৭"` in the More menu do not collide with `"7 days"`). Every Unicode `Decimal_Number` (`\p{Nd}`) block encodes digits `0`–`9` in contiguous runs of multiples of 10 (verified across all 770 `\p{Nd}` code points), so walking backwards within `\p{Nd}` mod 10 maps every Unicode decimal digit to ASCII `'0'`–`'9'` with no locale table. Non-decimal numerals (such as kanji `"七日"`) are not `\p{Nd}` and continue to fall back safely to `lifetime` with the visible `"Lifetime"` label.
- **Full surface:**
  - `apps/extension/src/surfaces/analytics.ts:37-61` — add `asciiDigits` and normalize `words` in `hubWindowOf`.
  - `apps/extension/src/surfaces/analytics-hub.test.ts:137-153` — add test coverage for localized non-ASCII digits (including tabs, More-menu 90/365 days, and a non-ASCII month `<= 12` in the More menu such as `"৭"` or `"৭月"` / `"７月"` still returning `lifetime`).
  - `apps/extension/test/page-boundary.test.ts:64-88` — no edit needed, but must remain green (avoid any property access matching `pageRead`, such as `.value` or `.data`).
- **Must preserve:**
  - All existing cases in `apps/extension/src/surfaces/analytics-hub.test.ts` (7/28/90/365 days, Since published, First 24 hours, `2026`, `7月`, `90 jours`, More-menu in-place rewrites, in-flight period switches, missing selection/section).
  - All existing cases in `apps/extension/src/surfaces/analytics.test.ts`, `apps/extension/src/surfaces/page-watcher.test.ts`, `apps/extension/src/surfaces/studio-surfaces.test.ts`, and `apps/extension/test/page-boundary.test.ts`.
  - Numeric month guard (`fromMenu && Number(days) <= 12` returning `undefined`), including when written with non-ASCII digits (`"৭"`, `"۷"`, `"７月"`).
  - Multi-number rejection (`others.length > 0` returning `undefined`), including mixed ASCII and non-ASCII digits (`"৭–২৮"`).
  - Leading-zero non-matching (`"07 days"` returning `undefined`).
- **Do not touch:** Do not alter `stillOnPeriod`, `hubSectionIn`, `hubCardsIn`, `hubViewsNumberRowIn`, `hubPeriodIn`, `studio-url.ts`, `page-watcher.ts`, or `render.ts` — all held under adversarial execution (see Reviewed and Dismissed below).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-92/repro/hub-localized-digits.vitest.config.ts --root .` (fails 8/8 on HEAD `439558eb273caf6e86823f9c8ceb15b4fc397909`, must pass 8/8 after the fix), followed by `pnpm exec vitest run apps/extension/src/surfaces/analytics-hub.test.ts apps/extension/src/surfaces/analytics.test.ts apps/extension/test/page-boundary.test.ts`.

## Reviewed and Dismissed

- held: `hubWindowOf` ASCII edge inputs and repeated More-menu `Text.data` rewrites (`90 days` -> `365 days` -> `First 24 hours` -> `2026` -> `7月` -> `90 days`, whitespace-padded text, `07 days`, `7–28 Oct`, empty string, `12月`, literal `More`) all resolved to the right window and kept exactly 2 hosts with no unnecessary re-reads on `First 24 hours` -> `2026` -> `7月`.
- held: Period switch after a figure is already shown (`28 days` shown -> slow `7 days` -> `Since published`, with late `7 days` resolution) immediately removed stale `28 days` hosts before `7 days` landed, discarded the late `7 days` response, and rendered `Since published` cleanly.
- held: Section replace (`pick('video-analytics-hub-7-days')`) and section detach while `28 days` was in flight never drew stale `28 days` data; subsequent `7 days` mount rendered cleanly and reported accurate cached telemetry.
- held: `ahead` pass on `hub_overview` before `wxt:locationchange` kept the placed figure on `navigated()` and reported `extension_surface_shown` once; an in-flight `28 days` ahead read cut by a period switch to `7 days` drew only `7 days` with no stale flash.
- held: All failure and non-figure states on `hub_overview` (`ask` rejection, `failed`, `connection_revoked`, `channel-not-in-stillstats`, `host-access-withheld`, `awaitingProcessing` on `Since published`) tore down any prior period's figure on switch and displayed the expected line or `"engaged views Not processed yet Lifetime"`.
- held: Partial hub DOM where the Views card lacked `ytcp-simple-metric-view-model` while Watch time had one placed only the line (never polluting Watch time), then placed the figure and reported `extension_surface_shown` once when the Views metric arrived; replacing the Views metric row re-placed the figure cleanly, and navigating `ownvideo002` -> `ownvideo003` cleared `ownvideo002`'s hosts immediately while `ownvideo002`'s section remained in the DOM.
- held: Differential check of `apps/extension/src/surfaces/studio-url.ts` against `$BASE` (`27f14e617df7258bee8e399cec4b9506d9eb74bf`) matched identically across 11 legacy URLs and matched/excluded trailing-slash, query/hash, `/explore`, other hub tabs, and invalid-ID hub URLs as specified.
- held: Multi-surface `studioSurfaces` flow (Dashboard sign-in click -> `hub_overview` read releasing `extension_sign_in_clicked` -> detail link click sending `extension_web_app_opened` with `window=last28` -> `hub_reach` teardown) left zero leaked hosts, and `youtubeSurfaces` sets no `watchesText` so youtube.com player clock mutations trigger zero passes.
- held: `renderVideoAnalytics` with `hub: true` declared no hardcoded colours or backgrounds, no clipping rules (`clip-path`, `text-overflow`, `overflow: hidden`), produced the screen-reader order `"engaged views Stillstats 1,234 Lifetime"`, and with `hub: false` preserved legacy styles unchanged.
- held: In-place `data-target-id` update on navigation (`ownvideo002` -> `ownvideo003`) was picked up within 500 ms because removing the stale hosts triggered a `childList` mutation pass, placing `ownvideo003`'s figure and line without waiting for `giveUpAfterMs`.
- cleared: `apps/extension/src/surfaces/render.ts:97-124` and `apps/extension/test/fixtures/studio/README.md:35` — real Studio CSS cascade cannot be re-executed here because `studio.css` is excluded from the public repository (`public-repository.md`), and `render.ts:100-108` documents the live-Chrome check (`padding` reset moved inside shadow DOM via `margin-inline-start: 16px`, `font` on `:host` inherited at `14px/20px`).

## Verdict

**Not ready to merge as-is.** One **MEDIUM** break (merge blocker) is proved by execution:

- **1 MEDIUM (merge blocker):** Finding 1 — localized non-ASCII decimal digits in Studio's period chip always fall back to `"Lifetime"` instead of matching `last7`, `last28`, `last90`, or `last365`.
- **0 CRITICAL, 0 HIGH, 0 LOW.**
