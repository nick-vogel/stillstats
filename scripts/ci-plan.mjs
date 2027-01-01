// Whether a pull request's run in ci.yml can leave out the suite and the images, since nothing they
// read has changed. It prints `docs_only=true` or `docs_only=false` for GITHUB_OUTPUT.
//
// Two runs qualify. The first is of a pull request that changes only docs. The second is of a push
// that changes only docs on top of a commit whose required checks passed against main. Both rest on
// the ruleset of main, which merges only a branch that is up to date: when main moves, the branch
// takes main's code in a push of its own, and that push runs everything.
//
// Whatever it cannot tell runs everything: an answer GitHub does not give, a force push, a list of
// files too long to be whole.
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** The checks main requires, by name (docs/merge-rules.md). */
const suiteCheck = 'Lint, type check and test'
const imagesCheck = 'Build, smoke-run and push the images'

/** How ci.yml names the job that runs this, with the branch the run merged the commit into. */
const planAgainst = 'Plan the run against '

/** GitHub's compare answer holds at most this many files. */
const mostFiles = 300

// What no app, package, image or suite test reads: `docs/`, and Markdown at the root. The `tooling`
// job reads some of it, and always runs. Release notes sit in packages/releases, which the apps build
// in, so they are not docs here.
const isDoc = (path) => path.startsWith('docs/') || /^[^/]+\.md$/.test(path)

/** Whether a compare answer (`GET /repos/{repo}/compare/{a}...{b}`) holds docs alone. */
export function changesOnlyDocs(comparison) {
  const files = comparison?.files
  if (!Array.isArray(files) || files.length === 0 || files.length >= mostFiles) return false
  return files.every(
    ({ filename, previous_filename: from }) => isDoc(filename) && (!from || isDoc(from)),
  )
}

/**
 * Whether both required checks passed on a commit merged into main, from its latest check runs. The
 * images job is skipped on a run this script cut short, and that run's suite check then says it was
 * right to.
 */
export function passedBefore(answer) {
  const runs = answer?.check_runs
  // GitHub gives one page of them, and a red run could be on the next.
  if (!Array.isArray(runs) || !(answer.total_count <= runs.length)) return false
  const ours = runs.filter((run) => run.app?.slug === 'github-actions')
  // A run of the same commit into another branch tested other code, and its checks have these names.
  const plans = ours.filter((run) => run.name.startsWith(planAgainst))
  if (!plans.length || plans.some((run) => run.name !== `${planAgainst}main`)) return false
  const allEnded = (name, ...conclusions) => {
    const named = ours.filter((run) => run.name === name)
    return (
      named.length > 0 &&
      named.every((run) => run.status === 'completed' && conclusions.includes(run.conclusion))
    )
  }
  return allEnded(suiteCheck, 'success') && allEnded(imagesCheck, 'success', 'skipped')
}

/** Decides for an event, reading GitHub through `get(path)`, which answers parsed JSON. */
export async function docsOnly({ eventName, event, get }) {
  if (eventName !== 'pull_request') return false
  const { base, head } = event.pull_request
  // Only main is sure to have passed. A branch that did not would lend its code this run's green
  // checks when the pull request is pointed at main later.
  if (base.ref !== 'main') return false
  if (changesOnlyDocs(await get(`compare/${base.sha}...${head.sha}`))) return true
  if (event.action !== 'synchronize' || !event.before) return false
  const push = await get(`compare/${event.before}...${head.sha}`)
  // `ahead`: the commit before is an ancestor, so the files are all that the push changed.
  if (push.status !== 'ahead' || !changesOnlyDocs(push)) return false
  return passedBefore(await get(`commits/${event.before}/check-runs?filter=latest&per_page=100`))
}

async function main() {
  const { GITHUB_API_URL, GITHUB_EVENT_NAME, GITHUB_EVENT_PATH, GITHUB_OUTPUT } = process.env
  const { GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env
  const get = async (path) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${GITHUB_TOKEN}` },
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${path}`)
    return response.json()
  }
  let answer = false
  try {
    const event = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'))
    answer = await docsOnly({ eventName: GITHUB_EVENT_NAME, event, get })
  } catch (error) {
    console.log(`::warning::Running everything, since the plan failed: ${error.message}`)
  }
  console.log(
    answer
      ? 'Only docs changed: the suite and the images are left out.'
      : 'This run takes the suite and the images.',
  )
  appendFileSync(GITHUB_OUTPUT, `docs_only=${answer}\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
