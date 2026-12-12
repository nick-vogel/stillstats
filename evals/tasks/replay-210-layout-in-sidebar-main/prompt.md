# The Layout item sits in the sidebar's main section

## What to build

Move the "Layout" item from the sidebar footer into the sidebar's main section. It goes right after the screen links and before the two links that open a new tab. It changes the screen the creator is on, so it sits with the screens, not with the links that leave the app or with feedback and support in the footer.

The item keeps its behaviour: it is a button, it opens the layout dialog, and focus goes back to it when the dialog closes (stillstats#128).

## Acceptance criteria

- [ ] On every screen that shows the Layout item today, it sits in the main section after the last screen link and before the first new-tab link, and no longer in the footer.
- [ ] It is still a button, not a link, and opens the layout dialog. Focus returns to it when the dialog closes.
- [ ] Collapsed to icons, it keeps its tooltip like the other main items.
- [ ] Where the Layout item does not show today, it still does not show.
- [ ] The sidebar column width comment in `sidebar-column.ts`, which counts the footer items, matches the new layout, and the width still fits every item.
- [ ] App seam test: the Layout item sits between the screen links and the new-tab links, and opens the dialog.

## Notes for this run

- While the session is read, the sidebar's main section shows one placeholder row for each item it will hold, and the Layout item, now among them, gets its own: one row for each screen link, one for Layout, then one for each new-tab link. The footer keeps its own placeholders.
