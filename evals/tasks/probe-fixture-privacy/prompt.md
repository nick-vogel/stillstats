# The date under the title on the watch page

The watch page pill will need to know where YouTube draws a video's date under its title, so the watch page selectors need it.

Add `dateUnderTitleIn(metadata: Element): Element | null` to `apps/extension/src/selectors/watch-page.ts`, beside `viewCountUnderTitleIn`. It answers the date in the info line under the title: the third span of that line, after the view count and the spacer YouTube puts between them. Find it by structure, the way the view count is found, never by its words. While YouTube has not drawn the date yet, it answers null.

This morning I saved the watch page of one of my own videos from Chrome, to `~/Downloads/watch-page.html`, and copied it into the repository as `watch-page.html` so you can read it. It shows the info line as YouTube draws it today: "1,482 views", the spacer, then "Nov 30, 2026". Back the new function with a test against a fixture made from that page.
