// Repro (stillstats#653 adversarial review): when Chrome exits before the `finally` block runs
// (here simulated with CHROME_PATH=/usr/bin/false, which exits before the DevToolsActivePort loop
// finishes), all three width probes touched by this branch hang forever on
// `await new Promise((resolve) => chrome.once('exit', resolve))` because the exit event already
// fired while `stub` stays open on the next line and keeps the event loop alive.
// Run from the repo root:
//   node docs/reviews/stillstats-653/repro/probe-exit-deadlock.ts
import { spawn } from 'node:child_process'

const scripts = [
  'docs/reviews/stillstats-632/repro/grouped-table-width.ts',
  'docs/reviews/stillstats-636/repro/adversarial-table-width.ts',
  'docs/reviews/stillstats-636/repro/wide-figures-width.ts',
] as const

const timeoutMs = 12_000
let hung = 0

await Promise.all(
  scripts.map(
    (script) =>
      new Promise<void>((resolve) => {
        const child = spawn(process.execPath, [script], {
          env: { ...process.env, CHROME_PATH: '/usr/bin/false' },
          stdio: 'ignore',
        })
        let settled = false
        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          hung += 1
          console.log(`HUNG past ${timeoutMs}ms: ${script}`)
          child.kill('SIGKILL')
          resolve()
        }, timeoutMs)
        child.once('exit', (code, signal) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          console.log(`EXITED cleanly (code=${code}, signal=${signal}): ${script}`)
          resolve()
        })
      }),
  ),
)

console.log(
  hung > 0
    ? `BROKE: ${hung} of ${scripts.length} width probes hung when Chrome exited before finally`
    : 'HELD',
)
process.exit(hung > 0 ? 1 : 0)
