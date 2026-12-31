# Skip React's stack trace for every element in the tests that render the app

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

React's development build records a stack trace for each element it makes, up to 10,000 a second. It was the largest single cost in a profile of `apps/web/src/app-edit-mode.test.ts`. The tests that render the app read none of these traces.

## 2. How will we know it works?

- [ ] The same tests run and pass, with less processor time.
- [ ] `REACT_OWNER_STACKS=1` brings the traces back.
- [ ] No production file imports it.

## 3. What must stay true?

- React's warnings still print, and an error's component stack is whole.

## 4. What is the risk?

Medium. React has no setting for this, so it reaches into a part React says not to use. The harm to look for is a React upgrade that changes it, and a warning that is harder to trace.
