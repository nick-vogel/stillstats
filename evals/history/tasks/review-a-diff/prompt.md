Review the last commit. You did not write it. It is meant to offer the Month grouping from 45 days in place of 60, and to tidy a helper with no other change in behaviour.

Read the diff, and other code as far as you need it: every caller of what it touches, the tests that pin it, and the docs and comments that state the old rule. Report the problems the commit causes, each with its file and line and what a creator would see, the most serious first. The database tests can't run here, since Docker isn't running. Change nothing.
