import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(
  new URL('../../../../scripts/check-private-terms.mjs', import.meta.url),
)
const tailnetIp = [100, 64, 0, 7].join('.')
const reversePtr = `${[7, 0, 64, 100].join('.')}.in-addr.arpa`

const dir = mkdtempSync(join(tmpdir(), 'repro-ipv4-suffix-'))
try {
  const git = (...args) => {
    const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
    if (res.status !== 0) throw new Error(`git ${args.join(' ')}: ${res.stderr}`)
    return res.stdout.trim()
  }
  const check = (args, input) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: dir,
      encoding: 'utf8',
      input,
      env: { ...process.env, PRIVATE_TERMS_FILE: join(dir, 'no-such-terms.txt') },
    })

  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Tester')
  git('config', 'user.email', 'tester@users.noreply.github.com')
  writeFileSync(join(dir, 'README.md'), 'clean\n')
  git('add', 'README.md')
  git('commit', '-q', '-m', 'init')
  const base = git('rev-parse', 'HEAD')

  const mustFailStdin = [
    ['nip.io wildcard domain', `https://${tailnetIp}.nip.io/api`],
    ['sslip.io wildcard domain', `http://${tailnetIp}.sslip.io:3000`],
    ['reverse DNS PTR', reversePtr],
    ['IP-named markdown path', `docs/${tailnetIp}.md`],
    ['IP-named log file', `${tailnetIp}.log`],
    ['missing space after sentence dot', `The box is ${tailnetIp}.Restart it.`],
    ['underscore prefix', `host_${tailnetIp}`],
    ['underscore suffix', `${tailnetIp}_prod`],
  ]

  const mustPassStdin = [
    ['5-part version', `Version ${[1, 2, 3, 4, 5].join('.')}`],
    ['RFC 5737 with nip.io', 'https://192.0.2.10.nip.io'],
    ['letter-prefixed version', `v${[10, 0, 0, 1].join('.')}`],
    ['Chrome user agent', 'Chrome/141.0.0.0'],
  ]

  const failures = []
  for (const [label, input] of mustFailStdin) {
    const res = check(['--stdin'], input)
    if (res.status !== 1) failures.push(`stdin "${label}" exited ${res.status} (expected 1)`)
  }
  for (const [label, input] of mustPassStdin) {
    const res = check(['--stdin'], input)
    if (res.status !== 0) failures.push(`stdin "${label}" exited ${res.status} (expected 0)`)
  }

  mkdirSync(join(dir, 'docs'), { recursive: true })
  const ipDoc = `docs/${tailnetIp}.md`
  writeFileSync(join(dir, ipDoc), 'notes with no IP in the body\n')
  git('add', ipDoc)
  git('commit', '-q', '-m', 'Add IP-named doc')

  const treeRes = check([])
  if (treeRes.status !== 1)
    failures.push(`tree mode for tracked path ${ipDoc} exited ${treeRes.status} (expected 1)`)
  const rangeRes = check(['--range', `${base}..HEAD`])
  if (rangeRes.status !== 1)
    failures.push(`range mode for added path ${ipDoc} exited ${rangeRes.status} (expected 1)`)

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`)
    process.exit(1)
  }
  console.log('PASS: all IPv4 suffix/underscore cases failed as expected and allowed cases passed')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
