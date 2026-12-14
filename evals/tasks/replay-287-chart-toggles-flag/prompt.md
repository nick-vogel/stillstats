# Add the release_chart_toggles flag, off

## Parent

#246

## What to build

The epic's release flag, `release_chart_toggles`, in the flag registry, off by default, with its epic `stillstats#246`. Nothing reads it yet: the API serves its value in the client settings like any flag, and no screen changes.

## Acceptance criteria

- [ ] The registry holds `release_chart_toggles` as a release flag, default off, epic `stillstats#246`.
- [ ] The staging and production values files carry it, off, so the API starts in both environments.
- [ ] The client settings answer carries the flag, off, and the web app's flag reader accepts its name.
- [ ] No screen changes.

## Blocked by

None (can start immediately).
