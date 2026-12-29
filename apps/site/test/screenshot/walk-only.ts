// Which of the browser walk's steps a run takes, apart from the browser so a test can read it.
//
//   pnpm test:browser --only "account menu"
//
// runs only the steps whose name holds the text, for a check while a change is being made. The flag
// takes one text and can be given again for more. It is a flag and not an environment variable, so
// one left set in a shell never turns the full walk into a part of it.
import { parseArgs } from 'node:util'

/** The texts `--only` gives on the command line, none for the full walk. Throws on anything else. */
export function onlyOf(argv: string[]): string[] {
  const { values } = parseArgs({
    args: argv,
    options: { only: { type: 'string', multiple: true } },
    allowPositionals: false,
  })
  const only = values.only ?? []
  if (only.some((text) => text.trim() === '')) {
    throw new Error('--only needs a part of a step\'s name, such as --only "account menu"')
  }
  return only
}

const holds = (name: string, text: string) => name.toLowerCase().includes(text.toLowerCase())

/** Whether a walk with these `--only` texts runs the step of this name. With none, it runs all. */
export const picksStep = (only: readonly string[], name: string) =>
  only.length === 0 || only.some((text) => holds(name, text))

/** The `--only` texts that picked none of the steps that ran, such as one with a typo. */
export const textsWithNoStep = (only: readonly string[], steps: readonly string[]) =>
  only.filter((text) => !steps.some((name) => holds(name, text)))
