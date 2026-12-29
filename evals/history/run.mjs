// The history evals: work that agents in this repository got wrong again and again, given to real
// Claude Code sessions, and graded by scripts. evals/history/README.md says how to add and tune one.
//
//   pnpm evals:history --out <dir> [--task <id>]... [--trials 5] [--jobs 3] [--arm <commit>]
//                      [--label <name>] [--model <id>] [--effort <level>] [--no-user]
//                      [--append-system-prompt-file <file>] [--keep]
//
// Each run writes `<label>/<task>-<trial>.jsonl`, the session's stream, and one row to
// `<label>/rows.jsonl`. `--out` sits outside the repository, since a stream holds what the session
// read from this machine.
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import {
  buildTemplate,
  commitAll,
  copyTemplate,
  defaults,
  runSession,
  scratchRoot,
  sessionArgs,
  sh,
  stopSessions,
} from './lib/run.mjs'
import { readTranscript } from './lib/transcript.mjs'

const tasksDir = fileURLToPath(new URL('./tasks/', import.meta.url))

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    task: { type: 'string', multiple: true },
    trials: { type: 'string', default: '5' },
    jobs: { type: 'string', default: '3' },
    arm: { type: 'string' },
    label: { type: 'string', default: 'run' },
    model: { type: 'string', default: defaults.model },
    effort: { type: 'string', default: defaults.effort },
    'no-user': { type: 'boolean', default: false },
    'append-system-prompt-file': { type: 'string' },
    keep: { type: 'boolean', default: false },
    // The tests' stand-ins for the CLI and the task set.
    agent: { type: 'string', default: 'claude' },
    tasks: { type: 'string', default: tasksDir },
  },
})

const repo = sh('git', ['rev-parse', '--show-toplevel'])
if (!values.out || !relative(repo, resolve(values.out)).startsWith('..')) {
  console.error('--out <dir> names a folder outside this repository for the rows and the streams')
  process.exit(2)
}
const out = join(resolve(values.out), values.label)
mkdirSync(out, { recursive: true })
mkdirSync(scratchRoot, { recursive: true })
const scratch = mkdtempSync(join(scratchRoot, 'run-'))

const ids = values.task ?? readdirSync(values.tasks).sort()
const tasks = await Promise.all(
  ids.map(async (id) => {
    const dir = resolve(values.tasks, id)
    const module = await import(pathToFileURL(join(dir, 'grade.mjs')).href)
    return { id, prompt: readFileSync(join(dir, 'prompt.md'), 'utf8'), ...module }
  }),
)

const args = sessionArgs({
  model: values.model,
  effort: values.effort,
  turns: defaults.turns,
  user: !values['no-user'],
  systemPromptFile:
    values['append-system-prompt-file'] && resolve(values['append-system-prompt-file']),
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopSessions()
    if (!values.keep) rmSync(scratch, { recursive: true, force: true })
    process.exit(1)
  })
}

const rows = []

async function runOne(template, treeId, task, trial) {
  const tree = join(scratch, `${task.id}-${trial}`)
  copyTemplate(template, tree)
  try {
    if (task.setup) {
      commitAll(tree, (await task.setup({ tree })) ?? 'The start of the task')
    }
    const start = sh('git', ['rev-parse', 'HEAD'], { cwd: tree })
    const session = await runSession({
      command: values.agent,
      args,
      cwd: tree,
      prompt: task.prompt,
      minutes: defaults.minutes,
    })
    const file = join(out, `${task.id}-${trial}.jsonl`)
    await writeFile(file, session.stream)
    const transcript = readTranscript(session.stream)
    // Anything but the signed-in plan is a run that costs money, so it stops the whole eval.
    const paidBy = transcript.init?.apiKeySource
    if (paidBy !== undefined && paidBy !== 'none') {
      throw new Error(`the session was billed to ${paidBy}, not to the subscription`)
    }
    const checks =
      transcript.ended === 'success'
        ? await task.grade({ ...transcript, tree, start })
        : [{ name: 'the session ends', pass: false, detail: transcript.ended + session.stderr }]
    const row = {
      label: values.label,
      task: task.id,
      trial,
      pass: checks.every(({ pass }) => pass),
      checks,
      arm: treeId,
      model: values.model,
      effort: values.effort,
      user: !values['no-user'],
      version: transcript.init?.claude_code_version,
      seconds: session.seconds,
      ...transcript.usage,
    }
    rows.push(row)
    appendFileSync(join(out, 'rows.jsonl'), `${JSON.stringify(row)}\n`)
    const failed = checks.filter(({ pass }) => !pass)
    console.log(
      `${row.pass ? 'pass' : 'FAIL'}  ${task.id} ${trial}  ${row.turns} turns, ${row.seconds}s${failed
        .map(({ name, detail }) => `\n        ${name}: ${detail}`)
        .join('')}`,
    )
  } finally {
    if (!values.keep) rmSync(tree, { recursive: true, force: true })
  }
}

try {
  const { template, tree: treeId } = buildTemplate({ repo, arm: values.arm, scratch })
  const queue = []
  for (let trial = 1; trial <= Number(values.trials); trial += 1) {
    for (const task of tasks) queue.push([task, trial])
  }
  await Promise.all(
    Array.from({ length: Number(values.jobs) }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        await runOne(template, treeId, ...next)
      }
    }),
  )
} finally {
  if (values.keep) console.log(`The trees are in ${scratch}`)
  else rmSync(scratch, { recursive: true, force: true })
}

console.log(`\n${values.label}`)
for (const { id } of tasks) {
  const own = rows.filter(({ task }) => task === id)
  const mean = (key) => Math.round(own.reduce((sum, row) => sum + row[key], 0) / own.length)
  const passed = own.filter(({ pass }) => pass).length
  console.log(
    `  ${passed}/${own.length}  ${id}  (mean ${mean('turns')} turns, ${mean('seconds')}s)`,
  )
}
console.log(`  ${rows.filter(({ pass }) => pass).length}/${rows.length}  all`)
