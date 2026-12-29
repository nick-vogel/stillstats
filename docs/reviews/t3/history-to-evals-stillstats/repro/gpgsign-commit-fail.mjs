import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildTemplate } from '../../../../../evals/history/lib/run.mjs'

const dir = mkdtempSync(join(tmpdir(), 'repro-gpgsign-'))

try {
  const repo = join(dir, 'repo')
  const fakeHome = join(dir, 'home')
  const scratch = join(dir, 'scratch')
  mkdirSync(join(repo, 'docs/reviews/this-eval/repro'), { recursive: true })
  mkdirSync(fakeHome, { recursive: true })
  mkdirSync(scratch, { recursive: true })

  writeFileSync(
    join(fakeHome, '.gitconfig'),
    '[user]\n\tname = Test\n\temail = test@example.com\n[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = /nonexistent/gpg\n',
  )

  const git = (cwd, ...args) =>
    spawnSync('git', args, { cwd, env: { ...process.env, HOME: fakeHome }, encoding: 'utf8' })

  git(repo, 'init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'AGENTS.md'), 'rules')
  writeFileSync(join(repo, 'docs/reviews/this-eval/pre-pr-review-2.md'), 'Review of the eval')
  writeFileSync(
    join(repo, 'docs/reviews/this-eval/repro/repro.mjs'),
    'import "../../../../evals/history/run.mjs"',
  )
  git(repo, 'add', '.')
  git(repo, '-c', 'commit.gpgsign=false', 'commit', '-qm', 'init')

  const { template } = buildTemplate({ repo, scratch })
  writeFileSync(join(template, 'doc.md'), 'review')
  git(template, 'add', 'doc.md')
  const commit = git(template, 'commit', '-m', 'stillstats#900 pre-PR review 1')

  const failures = []
  if (commit.status !== 0) {
    failures.push(
      `git commit inside template failed with global commit.gpgsign=true: ${commit.stderr.trim()}`,
    )
  }
  if (existsSync(join(template, 'docs/reviews/this-eval/pre-pr-review-2.md'))) {
    failures.push('parent review doc leaked when only its repro/ subfolder named evals/history')
  }

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: template disables commit.gpgsign and removes the full review folder')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
