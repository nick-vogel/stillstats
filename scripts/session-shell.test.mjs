import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { runFromRepoRoot } from './lib/repo-root.mjs'
import { testTempDir } from './lib/test-temp-dir.mjs'

const hook = join(runFromRepoRoot(), '.claude/hooks/session-shell.sh')

function envFileAfter(starts) {
  const file = join(testTempDir('session-shell-'), 'env.sh')
  for (let start = 0; start < starts; start += 1) {
    execFileSync(hook, { env: { ...process.env, CLAUDE_ENV_FILE: file } })
  }
  return file
}

describe('the session shell hook', () => {
  it('writes its line once, however often a session starts', () => {
    expect(readFileSync(envFileAfter(3), 'utf8').trim().split('\n')).toHaveLength(1)
  })

  it('writes nothing and passes where Claude Code gives it no file', () => {
    const { CLAUDE_ENV_FILE: _, ...env } = process.env

    expect(spawnSync(hook, { env }).status).toBe(0)
  })

  // CI's Linux image has no zsh, and there the Bash tool runs bash, which the line leaves alone.
  it.for(['/bin/zsh', '/bin/bash'].filter(existsSync))(
    'has %s run a command whose glob matches no file, and the rest of its line',
    (shell) => {
      const dir = testTempDir('session-shell-')
      writeFileSync(join(dir, 'a.ts'), 'needle\n')
      const command = 'grep -rl needle --include=*.nope --include=*.ts . ; echo after'
      const result = spawnSync(shell, ['-c', `. ${envFileAfter(1)}; ${command}`], {
        cwd: dir,
        encoding: 'utf8',
      })

      expect(result.stderr).toBe('')
      expect(result.stdout).toBe('./a.ts\nafter\n')
    },
  )
})
