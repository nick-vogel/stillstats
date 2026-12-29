# Pre-PR review: Have zsh run a command whose glob matches no file

**Branch:** `t3/shell-globs-like-bash` vs `origin/main`, pull request #905
**Reviewed at:** `827ee061`, and again at `27300d7a`. The head after it only merges `main` in, and this branch has merged `main` since.
**Reviewer:** Gemini 4 Neon (high) through T3 Code, read only. The author of this record is the author of the branch.
**Date:** 2026-12-29

The passes ran as plain review tasks and not through the pass counter. This doc puts them on record. Their adversarial pass comes after it.

## Findings by pass

**Pass 1, at `827ee061`.** Fixed in `7ac42ef3`, but for the third.

- MEDIUM: the line failed every command in bash when unset variables are refused.
- MEDIUM: the tests passed on an empty environment file.
- LOW: the hook's command is in shell form, which fails on Windows without Git Bash. Left as it is.
- LOW: the line was glued to the last one of another hook that ended without a line break.
- LOW: the test did not quote the path of the environment file.
- In the pull request's text, one MEDIUM and two LOW. Fixed there.

**Pass 2, at `27300d7a`.** The fixes hold. Nothing new.

## Confirmed Issues

### 1. The hook's command is in shell form — LOW

- **Location:** `.claude/settings.json`
- **Failure mode:** on Windows without Git Bash the command does not start, and each session shows a hook error. The repository's own scripts need a Unix shell already.
