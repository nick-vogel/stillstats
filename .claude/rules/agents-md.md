<!-- Claude Code reads AGENTS.md on its own only when no CLAUDE.local.md or other Claude instruction file sits in the working directory or above it. A CLAUDE.local.md is personal and never committed, so this import keeps AGENTS.md loaded when one exists. Claude Code never loads AGENTS.md twice, so a session without a CLAUDE.local.md still gets it once. -->

@../../AGENTS.md
