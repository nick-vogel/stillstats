import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from './lib/repo-root.mjs'

// Sessions read AGENTS.md natively, with no CLAUDE.md and no import (stillstats#260, eng-pipeline#72).
// Claude Code reads AGENTS.md only when no CLAUDE.md, CLAUDE.local.md or .claude/CLAUDE.md sits in
// the working directory or above it (code.claude.com/docs/en/memory). One of them at the root stops
// every session from loading AGENTS.md, and nothing else fails. A CLAUDE.local.md is personal and
// untracked, so this reads the disk, not git. The fix for a failure is to remove the file.
const CLAUDE_INSTRUCTION_FILES = ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md']

describe('no Claude instruction file hides AGENTS.md', () => {
  it('finds none in this checkout', () => {
    const found = CLAUDE_INSTRUCTION_FILES.filter((name) => existsSync(join(REPO_ROOT, name)))
    expect(
      found,
      `remove ${found.join(', ')}: with it at the root, Claude Code stops reading AGENTS.md`,
    ).toEqual([])
  })
})
