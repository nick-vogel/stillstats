// Replays the branch's collision tests (start-api.test.ts, notification-email.test.ts,
// event-relay index.test.ts) against regressed helper binds, with no test runner.
// Each collision test holds 127.0.0.1:P with a bystander, starts the helper on P, and passes only
// when the start rejects with EADDRINUSE. So a regressed bind that ALSO gets EADDRINUSE leaves the
// collision test green: the regression goes undetected on that platform.
// Part 2 checks shadowing: our 127.0.0.1:P server is up, another process binds P on another
// address, and a request to http://127.0.0.1:P must still reach ours.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { platform, release } from 'node:os'

const listen = async (server, port, host) => {
  server.listen(port, host)
  await once(server, 'listening')
  return server
}
const close = (server) => new Promise((resolve) => server.close(() => resolve()))

console.log(`platform ${platform()} ${release()}, node ${process.version}`)
console.log('\n== part 1: regressed helper binds against a held 127.0.0.1:P (the collision test)')
const variants = [
  ['branch: listen(P, "127.0.0.1")', '127.0.0.1'],
  ['regressed: listen(P) / serve({ port }) dual-stack (base code)', undefined],
  ['regressed: listen(P, "localhost")', 'localhost'],
  ['regressed: listen(P, "0.0.0.0")', '0.0.0.0'],
  ['regressed: listen(P, "::")', '::'],
]
for (const [label, host] of variants) {
  const bystander = await listen(createServer(), 0, '127.0.0.1')
  const { port } = bystander.address()
  const helper = createServer()
  let outcome
  try {
    await listen(helper, port, host)
    const { address } = helper.address()
    outcome = `bound ${address} -> collision test RED (regression caught)`
    await close(helper)
  } catch (error) {
    outcome = `${error.code} -> collision test GREEN${host === '127.0.0.1' ? ' (expected)' : ' (REGRESSION UNDETECTED)'}`
  }
  await close(bystander)
  console.log(`${label}: ${outcome}`)
}

console.log('\n== part 2: can another process shadow our 127.0.0.1:P server?')
const childSource = `
const { createServer } = require('node:http')
const s = createServer((q, r) => r.end('intruder'))
s.on('error', (e) => { process.stdout.write('ERR ' + e.code); process.exit(0) })
s.listen(Number(process.argv[1]), process.argv[2] === '-' ? undefined : process.argv[2], () => process.stdout.write('BOUND ' + s.address().address))
setTimeout(() => process.exit(0), 3000)
`
for (const host of ['-', '0.0.0.0', '::', '::1', 'localhost']) {
  const ours = await listen(
    createServer((q, r) => r.end('ours')),
    0,
    '127.0.0.1',
  )
  const { port } = ours.address()
  const child = spawn(process.execPath, ['-e', childSource, String(port), host])
  let out = ''
  child.stdout.on('data', (d) => (out += d))
  while (!out) await new Promise((r) => setTimeout(r, 20))
  const answer = await (await fetch(`http://127.0.0.1:${port}/`)).text()
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit')
    child.kill()
    await exited
  }
  await close(ours)
  console.log(
    `other process binds ${host === '-' ? 'dual-stack (no host)' : host}: ${out}; http://127.0.0.1:P answered by "${answer}"${answer === 'ours' ? '' : '  <-- SHADOWED'}`,
  )
}
