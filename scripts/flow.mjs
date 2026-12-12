#!/usr/bin/env node
// Names the branch flow an epic runs, and the branch each of its tickets starts from.
//
//   pnpm flow 'stillstats#251'
//
// It prints two lines, such as `flow: per-ticket` and `base: main`. An epic whose epic branch exists runs
// the epic-branch flow, and its tickets start from that branch. An epic with no epic branch runs the
// per-ticket flow, and its tickets start from main. An epic branch is named for the tracker that numbers
// the epic and the epic's number, `<tracker>-<number>-<slug>`, as a local or a remote-tracking branch:
// `creator-analytics` for an epic filed in the private archive before 2026-11-27, `stillstats` for one
// filed here. The command reads only the branches this checkout knows, and never fetches.
//
// Exit 0 with the answer, 1 when git cannot read the branches or one epic has two epic branches, and
// 2 on a malformed reference.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { runFromRepoRoot } from './lib/repo-root.mjs'

runFromRepoRoot()

// The one place the rule bends. creator-analytics#1037 began on the epic-branch flow and moved to the
// per-ticket flow on 2026-12-04, the day the flows split: its tickets start from main, although its epic
// branch still exists.
const SWITCHED_EPIC = 'creator-analytics#1037'

const FORM =
  "Pass one epic reference in the form <tracker>#<epic number>, where the tracker is stillstats or creator-analytics, such as pnpm flow 'stillstats#251'."

const refuse = (problem) => {
  console.error(`flow: ${problem}. ${FORM}`)
  process.exit(2)
}

const args = process.argv.slice(2)
const quoted = args.map((arg) => `"${arg}"`).join(' ')
if (args.length === 0) refuse('no epic reference was given')
if (args.length > 1) refuse(`${quoted} is ${args.length} arguments, not one`)
const [reference] = args
const match = /^(stillstats|creator-analytics)#([1-9][0-9]*)$/.exec(reference)
if (!match) refuse(`${quoted} is no epic reference`)
const [, tracker, number] = match

// A test injects the listing through FLOW_BRANCH_LISTING, the path of a file of full refnames, one per line,
// in the format the git call below prints.
const readListing = () => {
  if (process.env.FLOW_BRANCH_LISTING) return readFileSync(process.env.FLOW_BRANCH_LISTING, 'utf8')
  try {
    return execFileSync(
      'git',
      ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    )
  } catch (error) {
    const firstLine =
      String(error.stderr ?? '')
        .trim()
        .split('\n')[0] || String(error.code)
    console.error(`flow: git cannot read the branches: ${firstLine}`)
    process.exit(1)
  }
}
const listing = readListing()

const branchName = (refname) =>
  refname.startsWith('refs/heads/')
    ? refname.slice('refs/heads/'.length)
    : refname.replace(/^refs\/remotes\/[^/]+\//, '')

const prefix = `${tracker}-${number}-`
const epicBranches = [
  ...new Set(
    listing
      .split('\n')
      .filter(Boolean)
      .map(branchName)
      .filter((name) => name.startsWith(prefix)),
  ),
]

if (reference === SWITCHED_EPIC) {
  console.log('flow: per-ticket')
  console.log('base: main')
  console.log(
    `note: ${SWITCHED_EPIC} moved to the per-ticket flow on 2026-12-04, so its tickets start from main, ` +
      `not from its epic branch${epicBranches.length > 0 ? ` ${epicBranches.join(', ')}` : ''}.`,
  )
} else if (epicBranches.length === 0) {
  console.log('flow: per-ticket')
  console.log('base: main')
} else if (epicBranches.length > 1) {
  console.error(
    `flow: ${reference} has ${epicBranches.length} epic branches, ${epicBranches.join(', ')}, so its base is unclear. ` +
      'Remove the stale one, or ask which one the epic lands on.',
  )
  process.exit(1)
} else {
  console.log('flow: epic-branch')
  console.log(`base: ${epicBranches[0]}`)
}
