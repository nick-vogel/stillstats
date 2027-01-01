// Repro for Finding 1: endGroups records `looked = waited` before calling groupsOf(), so when a
// look takes >= 400 ms (as under 7-way contention on macOS), `waited - looked >= 500` is already
// true on the very next pass after sleep(100) and the 500 ms throttle skips zero passes.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const runModule = process.argv[2]
  ? pathToFileURL(process.argv[2]).href
  : new URL('../../../../evals/history/lib/run.mjs', import.meta.url).href

const dir = mkdtempSync(join(tmpdir(), 'repro-evals-looks-'))
const binDir = join(dir, 'bin')
const workDir = join(dir, 'work')
const logFile = join(dir, 'looks.log')
const agentPath = join(workDir, 'stubborn.mjs')
const savedPath = process.env.PATH ?? ''

try {
  mkdirSync(binDir, { recursive: true })
  mkdirSync(workDir, { recursive: true })

  const psShim = join(binDir, 'ps')
  const isDarwin = process.platform === 'darwin'
  writeFileSync(
    psShim,
    `#!/bin/sh
now_ms() {
  perl -MTime::HiRes=time -e 'printf "%.0f\\n", time * 1000'
}
if [ "$1" = "-axo" ]; then
  echo "start $(now_ms)" >> "${logFile}"
  sleep 0.4
  /bin/ps "$@"
  status=$?
  ${isDarwin ? '' : `echo "end $(now_ms)" >> "${logFile}"`}
  exit $status
fi
/bin/ps "$@"
status=$?
if [ "$1" = "-axEww" ]; then
  echo "end $(now_ms)" >> "${logFile}"
fi
exit $status
`,
  )
  chmodSync(psShim, 0o755)

  writeFileSync(
    agentPath,
    `#!/usr/bin/env node
process.on('SIGTERM', () => {})
setInterval(() => {}, 1000)
`,
  )
  chmodSync(agentPath, 0o755)

  process.env.PATH = `${binDir}:${savedPath}`
  const { runSession, stopSessions } = await import(runModule)

  const session = runSession({
    command: process.execPath,
    args: [agentPath],
    cwd: workDir,
    prompt: '',
    minutes: 1,
  })
  setTimeout(() => void stopSessions(), 100)
  await session

  const events = readFileSync(logFile, 'utf8')
    .trim()
    .split('\n')
    .map((line) => {
      const [kind, ts] = line.split(' ')
      return { kind, ts: Number(ts) }
    })

  const looks = []
  for (let i = 0; i + 1 < events.length; i += 2) {
    if (events[i].kind === 'start' && events[i + 1].kind === 'end') {
      looks.push({ start: events[i].ts, end: events[i + 1].ts })
    }
  }

  // Exclude the final look triggered immediately by left.length === 0 after SIGKILL.
  const throttledGaps = looks.slice(1, -1).map((look, i) => look.start - looks[i].end)
  const sorted = [...throttledGaps].sort((a, b) => a - b)
  const medianGap = sorted[Math.floor(sorted.length / 2)] ?? 0

  if (throttledGaps.length === 0 || medianGap < 450) {
    console.error(
      `FAIL: expected >= 450 ms between looks while a stubborn process remains, got median ${medianGap} ms across ${looks.length} looks (gaps: ${throttledGaps.join(', ')} ms)`,
    )
    process.exit(1)
  }

  console.log(
    `PASS: waited median ${medianGap} ms between looks across ${looks.length} looks (gaps: ${throttledGaps.join(', ')} ms)`,
  )
} finally {
  process.env.PATH = savedPath
  rmSync(dir, { recursive: true, force: true })
}
