# Have zsh run a command whose glob matches no file

It stands in for an issue. Nick asked on 2026-12-29 for fixes to the failures that come back in the agent history, each scored with the eval of #891.

## 1. What should change, and why?

On a Mac, Claude Code's Bash tool runs zsh, which refuses to start a command when an unquoted glob matches no file. So `grep -rn x --include=*.ts src` never searches, and the message reads like an empty answer. A `SessionStart` hook turns on `NO_NOMATCH` for the session's commands.

## 2. How will we know it works?

- [ ] In zsh, a command whose glob matches no file runs, with the glob passed on as it stands, and so does the rest of its line.
- [ ] In bash, nothing changes, with unset variables refused too.
- [ ] The line is in the environment file once, however often the session starts, and what another hook wrote there still works.
- [ ] The hook prints nothing, and passes where Claude Code gives it no environment file.

## 3. What must stay true?

- The user's own hooks and settings keep working beside it.
- No app code or CI workflow changes.

## 4. What is the risk?

Low. The harm to look for is a line that breaks every command of a session, in any shell or checkout a contributor may use.
