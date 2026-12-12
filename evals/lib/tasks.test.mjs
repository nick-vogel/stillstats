import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { grade } from './tasks.mjs'

// Set to a placeholder, never a database URL, and only for the grader below, which prints it.
const adminUrl = 'TEST_DATABASE_ADMIN_URL'

let dir
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
  dir = undefined
})

describe('grade', () => {
  it('runs the grader without TEST_DATABASE_ADMIN_URL, even when the caller passes it', async () => {
    dir = await mkdtemp(join(tmpdir(), 'evals-grade-'))
    const grader = join(dir, 'grade.mjs')
    await writeFile(grader, `console.log('admin url:', process.env.${adminUrl} ?? 'unset')\n`)

    const result = await grade(
      { grader, dir },
      { tree: dir, env: { ...process.env, [adminUrl]: 'placeholder-not-a-url' } },
    )

    expect(result.pass).toBe(true)
    expect(result.output.trim()).toBe('admin url: unset')
  })
})
