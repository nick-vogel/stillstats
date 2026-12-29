# Run only named steps of the browser walk

It stands in for an issue. Nick chose this on 2026-12-29 from a report on where agents wait.

## 1. What should change, and why?

`pnpm test:browser` runs all 325 steps one after another, about 8 to 10 minutes. Whoever changes one screen waits for all of it on each try, or edits the walk by hand to skip steps. `pnpm test:browser --only "<text>"` runs only the steps whose name holds the text.

## 2. How will we know it works?

- [ ] Given no `--only`, every step runs in the same order, and the verdict is "The browser walk passed." or "The browser walk failed." as before.
- [ ] Given `--only "<text>"`, given once or more, only the steps whose name holds one of the texts run, in any letter case.
- [ ] The verdict of a part never holds the full walk's sentence, and says a pull request needs the full walk.
- [ ] A text that no step holds fails the walk and is named. An empty text, a text with no flag and an unknown flag are refused before the build.
- [ ] Each step passes when it is picked alone, as it does in the full walk.

## 3. What must stay true?

- The full walk still runs before each pull request. No rule, CI workflow or test changes that.
- No step's checks change.
- The walk is not split into parallel parts.

## 4. What is the risk?

Low. Only a local tool changes. The harm to look for is a partial walk that reads as the full one, or a full walk that skips a step.
