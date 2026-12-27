import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const folder = 'apps/extension/test/fixtures/youtube'
const ids = (page) =>
  new Set(
    Array.from(
      readFileSync(`${folder}/${page}.html`, 'utf8').matchAll(/href="\/shorts\/([\w-]{11})/g),
      (match) => match[1],
    ),
  )
const onTab = ids('channel-shorts')
const shared = [...ids('search')].filter((id) => onTab.has(id))
const added = execFileSync(
  'git',
  ['diff', '-U0', '2b0db372', '--', 'apps/extension/src/surfaces/feed.test.ts'],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter((line) => line.startsWith('+'))
const copies = added.filter((line) => shared.some((id) => line.includes(id)))
console.log({ sharedIds: shared.length, addedLinesWithIds: copies.length })
if (copies.length) process.exitCode = 1
