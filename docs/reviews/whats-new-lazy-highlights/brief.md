# whats-new-lazy-highlights: the brief

This branch has no issue. It fixes one build problem that blocks the 2026.12.21 release, and this file stands in for the issue: its acceptance criteria are what the review and the adversarial pass check the branch against. The pull request is nick-vogel/stillstats#613. Review docs for this branch go in this folder.

## The problem

`apps/web/src/App.tsx` imported `virtual:highlights` (`apps/web/highlights-plugin.ts`) statically, so the title and full HTML of every "What's new" highlight ever released shipped in the web app's initial JavaScript, and it grew with each release. The release's two new highlights take the initial JavaScript over the 747,537 byte budget in `apps/web/test/initial-javascript.ts`. The budget stays where it is: raising it is my call, not this branch's.

App needs only the newest highlighted release and its day, for `bannerReleaseOf` and `markerAfterOpen` in `apps/web/src/whats-new.ts`. `WhatsNew.tsx` is already lazy and is the only place that needs the titles and HTML.

## Acceptance criteria

1. The plugin serves a second small virtual module with only the newest highlight's `release` and `releaseDate`, or null when there is none. App reads that one.
2. `virtual:highlights` is imported by `WhatsNew.tsx` alone, so it lands in that lazy chunk.
3. No highlight HTML is left in any file the page loads or preloads, and the `shared` chunk rule in `apps/web/vite.config.ts` doesn't pull the data back in.
4. Nothing visible changes: the banner, the saved marker and the "What's new" screen work as today. No new user-facing strings.
5. A test that fails on main, at the cheapest honest seam (`.claude/rules/testing.md`).
6. The module's comments, `vite-env.d.ts`, and every place that stubs or serves the virtual module are updated. Dated records under `docs/reviews/` are left as they are.
7. With two sample highlights of about 300 and 180 characters and a note that lists them, added locally and never committed, the initial JavaScript fits the budget.
