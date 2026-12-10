# A switch in the controls bar turns the change off

## Parent

#245

## What to build

With `release_card_comparison` on, a switch in the controls bar turns the change on or off.

- The switch sits in the controls bar, beside the range picker (Nick, 2026-12-09: the chart mode lives in the charts card on main, and the switch's label names the range), labelled with the **Earlier range**, approved by Nick word for word on 2026-12-07: "Compare to the previous 28 days", with the window's own day count ("Compare to the previous 7 days", "Compare to the previous 365 days", a custom range's day count), and "Compare to the previous day" for a one-day range.
- It shows on a calendar window and a custom range, and is hidden on Lifetime and in a window after publish. It is not in the address.
- Pressing it saves the `compareToEarlierRange` preference.
  - Off: every comparing card loses its line at once, with no re-read.
  - On: every comparing card gets the line's place back at once, and the summary is read again with the earlier figures. The line fills when the read lands, and no card moves.
- "Reset preferences" turns it back on, on screen as well as in the stored preference: the web app's reset set local state to the layout alone when #276 landed, so check that path (#249 fixed it for the grouping).
- Pressing the switch sends an OpenPanel product event, the way a chart mode change does (approved by Nick, 2026-12-09).
- The server's preload of the summary reads the same stored preference, so the preloaded answer matches what the screen asks for.

With the flag off there is no switch.

## Acceptance criteria

- [ ] jsdom: the switch's label for each calendar window, a custom range and a one-day range; no switch on Lifetime, in a window after publish, or with the flag off.
- [ ] jsdom: a press saves the preference. Off removes every change line, and on shows them again after the re-read.
- [ ] API test: the preloaded summary carries no earlier part for a user whose preference is off.
- [ ] Walk: pressing the switch off makes each comparing card shorter, and pressing it on restores its height before the re-read lands, at 1440px and at 375px.
- [ ] "Reset preferences" turns the switch back on, on screen and in the stored preference.
- [ ] jsdom: a press sends the switch's product event, as the chart mode test checks its own.

## Blocked by

- #248
- #277

## Notes for this run

- The switch's product event is `{ name: 'card_change_toggled', state: 'on' | 'off' }`, with the switch's new state, the shape `rpm_sources_toggled` has.
- The web app's fake API, `apps/web/src/fake-api.ts`, answers the summary's earlier part only while the stored `compareToEarlierRange` is on (a preference never saved counts as on), as the API does.
