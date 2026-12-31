# Look at the machine's processes less often while an eval's session ends

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

When the history evals end a session, they list every process on the machine with `ps` and `lsof` in each pass, 100 ms apart, for as long as a process of the session refuses to end. Its tests wait on seven such processes at once. One look each half second is enough while some are left.

## 2. How will we know it works?

- [ ] Every process of a session is gone once it ends, the stubborn ones included, as the existing tests check.
- [ ] A session whose processes end at once ends as soon as before.
- [ ] `evals/history.test.mjs` takes less processor time.

## 3. What must stay true?

- Five seconds to end, then a kill, and ten seconds in all.

## 4. What is the risk?

Low. The harm to look for is a process started while the session ends that is found too late to be ended.
