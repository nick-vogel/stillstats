import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { REPO_ROOT } from './lib/repo-root.mjs'

// Sessions read AGENTS.md natively, with no CLAUDE.md and no import (stillstats#260, eng-pipeline#72).
// Claude Code reads AGENTS.md only when no CLAUDE.md, CLAUDE.local.md or .claude/CLAUDE.md sits in
// the working directory or above it (code.claude.com/docs/en/memory). One of them at the root stops
// every session from loading AGENTS.md, and nothing else fails. A CLAUDE.local.md is personal and
// untracked, so this reads the disk, not git. The fix for a failure is to remove the file.
const CLAUDE_INSTRUCTION_FILES = ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md']

/** The Claude instruction files at a root. Each one stops Claude Code reading AGENTS.md. */
const claudeInstructionFilesIn = (root) =>
  CLAUDE_INSTRUCTION_FILES.filter((name) => existsSync(join(root, name)))

let dir
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = undefined
})

/** A scratch root holding AGENTS.md and a rules file, which do not count, plus `files`. */
function scratchRoot(...files) {
  dir = mkdtempSync(join(tmpdir(), 'claude-instruction-files-'))
  mkdirSync(join(dir, '.claude', 'rules'), { recursive: true })
  writeFileSync(join(dir, 'AGENTS.md'), '# A project\n')
  writeFileSync(join(dir, '.claude', 'rules', 'a-rule.md'), 'A rule.\n')
  for (const name of files) writeFileSync(join(dir, name), 'A personal note.\n')
  return dir
}

describe('no Claude instruction file hides AGENTS.md', () => {
  it.each(CLAUDE_INSTRUCTION_FILES)('finds a %s at the root', (name) => {
    expect(claudeInstructionFilesIn(scratchRoot(name))).toEqual([name])
  })

  it('finds none beside AGENTS.md and a rules file', () => {
    expect(claudeInstructionFilesIn(scratchRoot())).toEqual([])
  })

  it('finds none in this checkout', () => {
    const found = claudeInstructionFilesIn(REPO_ROOT)
    expect(
      found,
      `remove ${found.join(', ')}: with it at the root, Claude Code stops reading AGENTS.md`,
    ).toEqual([])
  })
})
