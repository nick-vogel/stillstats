export interface StagingMigrationCheck {
  htmlUrl: string | null
}

interface RawCheckRun {
  name?: unknown
  status?: unknown
  conclusion?: unknown
  html_url?: unknown
  app?: unknown
}

const githubActionsSlug = 'github-actions'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function appSlugOf(run: RawCheckRun): string | null {
  if (!isRecord(run.app)) return null
  return typeof run.app.slug === 'string' ? run.app.slug : null
}

function urlOf(run: RawCheckRun): string | null {
  if (typeof run.html_url !== 'string') return null
  const trimmed = run.html_url.replace(/\s+/g, ' ').trim()
  return trimmed.length > 0 ? trimmed : null
}

function parenthesized(parts: readonly (string | null)[]): string {
  const present = parts.filter((part): part is string => part !== null && part.length > 0)
  return present.length > 0 ? ` (${present.join(', ')})` : ''
}

/**
 * The release workflow's staging migration check. Evaluates GitHub's
 * `GET /repos/{owner}/{repo}/commits/{ref}/check-runs` answer for the staging migration job.
 * Passes only when at least one check run of `checkName` by `github-actions` completed with
 * `success`, and none of that name by `github-actions` ended otherwise or has not ended.
 * `skipped` counts as not run: beside a success it does not refuse, alone it does.
 * Any refusal throws a single-line message for the workflow log.
 */
export function checkStagingMigration(answer: unknown, checkName: string): StagingMigrationCheck {
  if (checkName.trim() === '') {
    throw new Error('The staging migration check name must not be empty.')
  }
  if (!isRecord(answer) || !Array.isArray(answer.check_runs)) {
    throw new Error(
      'Could not read the staging migration check runs from GitHub: the answer did not contain a check_runs list. Re-run the failed jobs of this release run.',
    )
  }
  const runs = answer.check_runs
  if (typeof answer.total_count === 'number' && answer.total_count > runs.length) {
    throw new Error(
      `Could not verify the staging migration check runs for this commit: GitHub returned ${runs.length} of ${answer.total_count} check runs. Inspect the CI run for this commit before releasing.`,
    )
  }

  const matching: RawCheckRun[] = []
  for (const item of runs) {
    if (!isRecord(item)) {
      throw new Error(
        'Could not read the staging migration check runs from GitHub: an entry in check_runs was not an object. Re-run the failed jobs of this release run.',
      )
    }
    if (item.name === checkName && appSlugOf(item) === githubActionsSlug) {
      matching.push(item)
    }
  }

  let passed: RawCheckRun | null = null
  let running: RawCheckRun | null = null
  let failed: RawCheckRun | null = null
  let skipped: RawCheckRun | null = null

  for (const run of matching) {
    if (run.status !== 'completed') {
      running ??= run
      continue
    }
    if (run.conclusion === 'success') {
      passed ??= run
    } else if (run.conclusion === 'skipped') {
      skipped ??= run
    } else {
      failed ??= run
    }
  }

  if (failed !== null) {
    const conclusion =
      typeof failed.conclusion === 'string' && failed.conclusion.trim().length > 0
        ? failed.conclusion.replace(/\s+/g, ' ').trim()
        : null
    throw new Error(
      `The staging migration of this commit did not pass${parenthesized([conclusion, urlOf(failed)])}, so production was not migrated. Read that job's log. If the cause was not the migration itself, re-run the failed jobs of that CI run, and then the failed jobs of this release run. Otherwise fix the migration and release from the new commit.`,
    )
  }

  if (running !== null) {
    throw new Error(
      `The staging migration of this commit is still running${parenthesized([urlOf(running)])}, so production was not migrated. Wait for it to pass, then re-run the failed jobs of this release run.`,
    )
  }

  if (passed === null) {
    const skippedUrl = skipped !== null ? urlOf(skipped) : null
    throw new Error(
      `The staging migration did not run for this commit${parenthesized([skippedUrl])}, so production was not migrated. Publish the release from a commit on main whose CI run migrated staging, or re-run that CI run, then re-run the failed jobs of this release run.`,
    )
  }

  return { htmlUrl: urlOf(passed) }
}

/**
 * Parses the raw JSON stdout of `gh api .../check-runs` and runs `checkStagingMigration`.
 * An empty answer or invalid JSON throws a single-line refusal message.
 */
export function checkStagingMigrationJson(raw: string, checkName: string): StagingMigrationCheck {
  if (raw.trim() === '') {
    throw new Error(
      'Could not read the staging migration check runs from GitHub: the answer was empty. Re-run the failed jobs of this release run.',
    )
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(
      'Could not read the staging migration check runs from GitHub: the answer was not valid JSON. Re-run the failed jobs of this release run.',
    )
  }
  return checkStagingMigration(parsed, checkName)
}
