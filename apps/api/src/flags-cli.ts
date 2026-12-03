/** `pnpm flags`: see flags-command.ts. It runs on the real registry and the committed values files. */
import { flags } from '@creator-analytics/api-types'
import { valuesRoot } from './flag-values.ts'
import { runFlagsCommand } from './flags-command.ts'

process.exitCode = runFlagsCommand(process.argv.slice(2), {
  registry: flags,
  valuesRoot,
  out: (line) => console.log(line),
  err: (line) => console.error(line),
})
