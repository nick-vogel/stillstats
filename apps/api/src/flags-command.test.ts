// The `pnpm flags` command: the way to read and change a values file, the check CI runs on them,
// and the flag step of each deploy. These tests drive it through `runFlagsCommand` with a test
// registry and values files in a temporary folder; one test runs the real command on the committed
// files. The apply step's calls to Dokploy are held in dokploy-flag-env.test.ts.

import { execFile } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { FlagDefinition } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { runFlagsCommand } from './flags-command.ts'

const registry = [
  { name: 'release_new_chart', kind: 'release', default: false, epic: 'stillstats#900' },
  { name: 'ops_slow_query', kind: 'ops', default: false },
] as const satisfies readonly FlagDefinition[]

interface Run {
  code: number
  out: string
  err: string
}

async function valuesRoot(staging: string, production: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'flag-values-'))
  await writeFile(join(root, 'staging.json'), staging)
  await writeFile(join(root, 'production.json'), production)
  return root
}

const allOff = '{\n  "ops_slow_query": false,\n  "release_new_chart": false\n}\n'
const chartOn = '{\n  "ops_slow_query": false,\n  "release_new_chart": true\n}\n'

async function flagsCommand(
  argv: string[],
  root: string,
  env: Record<string, string | undefined> = {},
): Promise<Run> {
  let out = ''
  let err = ''
  const code = await runFlagsCommand(argv, {
    registry,
    valuesRoot: root,
    env,
    out: (line) => {
      out += `${line}\n`
    },
    err: (line) => {
      err += `${line}\n`
    },
  })
  return { code, out, err }
}

describe('flags list', () => {
  test("prints each flag with the environment's value", async () => {
    const root = await valuesRoot(chartOn, allOff)
    expect(await flagsCommand(['list', 'staging'], root)).toEqual({
      code: 0,
      out: 'ops_slow_query=false\nrelease_new_chart=true\n',
      err: '',
    })
  })

  test('refuses an environment that is not staging or production', async () => {
    const root = await valuesRoot(allOff, allOff)
    const run = await flagsCommand(['list', 'preview'], root)
    expect(run.code).toBe(1)
    expect(run.err).toMatch(/preview/)
  })
})

describe('flags set', () => {
  test("changes the one value in that environment's file, and prints the flags as they now read", async () => {
    const root = await valuesRoot(allOff, allOff)
    const run = await flagsCommand(['set', 'production', 'release_new_chart', 'true'], root)
    expect(run).toEqual({
      code: 0,
      out: 'ops_slow_query=false\nrelease_new_chart=true\n',
      err: '',
    })
    expect(await readFile(join(root, 'production.json'), 'utf8')).toBe(chartOn)
    expect(await readFile(join(root, 'staging.json'), 'utf8')).toBe(allOff)
  })

  test.each([
    ['a flag the registry lacks', ['set', 'production', 'release_gone', 'true'], /release_gone/],
    ['a value that is not true or false', ['set', 'production', 'release_new_chart', 'on'], /on/],
    ['a missing value', ['set', 'production', 'release_new_chart'], /set/],
  ])('refuses %s and leaves the file as it was', async (_, argv, named) => {
    const root = await valuesRoot(allOff, allOff)
    const run = await flagsCommand(argv, root)
    expect(run.code).toBe(1)
    expect(run.err).toMatch(named)
    expect(await readFile(join(root, 'production.json'), 'utf8')).toBe(allOff)
  })
})

describe('flags check', () => {
  test('passes when both files hold each flag of the registry with true or false', async () => {
    const run = await flagsCommand(['check'], await valuesRoot(chartOn, allOff))
    expect(run.code).toBe(0)
  })

  test('fails when a file names a flag the registry lacks, and names the file and the flag', async () => {
    const withGone = '{ "ops_slow_query": false, "release_new_chart": false, "release_gone": true }'
    const run = await flagsCommand(['check'], await valuesRoot(allOff, withGone))
    expect(run.code).toBe(1)
    expect(run.err).toMatch(/production/)
    expect(run.err).toMatch(/release_gone/)
  })

  test('fails when a file is missing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'flag-values-'))
    await writeFile(join(root, 'staging.json'), allOff)
    const run = await flagsCommand(['check'], root)
    expect(run.code).toBe(1)
    expect(run.err).toMatch(/production.*ENOENT/)
  })
})

describe('flags env', () => {
  test('prints the FLAG_ var of each flag the environment turns away from its default', async () => {
    const run = await flagsCommand(['env', 'production'], await valuesRoot(allOff, chartOn))
    expect(run).toEqual({ code: 0, out: 'FLAG_RELEASE_NEW_CHART=true\n', err: '' })
  })

  test('prints nothing when every flag is at its default', async () => {
    const run = await flagsCommand(['env', 'production'], await valuesRoot(chartOn, allOff))
    expect(run).toEqual({ code: 0, out: '', err: '' })
  })
})

describe('flags apply', () => {
  test('refuses to run without the Dokploy settings, and names each one missing', async () => {
    const run = await flagsCommand(['apply', 'staging'], await valuesRoot(allOff, allOff), {
      DOKPLOY_URL: 'https://dokploy.example.com',
    })
    expect(run.code).toBe(1)
    expect(run.err).toMatch(/DOKPLOY_API_KEY/)
    expect(run.err).toMatch(/DOKPLOY_APPLICATION_ID/)
    expect(run.err).not.toMatch(/DOKPLOY_URL/)
  })

  test('refuses a values file the registry does not take, before it calls Dokploy', async () => {
    const withGone = '{ "ops_slow_query": false, "release_new_chart": false, "release_gone": true }'
    const run = await flagsCommand(['apply', 'staging'], await valuesRoot(withGone, allOff), {
      DOKPLOY_URL: 'http://127.0.0.1:9',
      DOKPLOY_API_KEY: 'the-key',
      DOKPLOY_APPLICATION_ID: 'app-1',
    })
    expect(run.code).toBe(1)
    expect(run.err).toMatch(/release_gone/)
    expect(run.err).not.toMatch(/reached/)
  })
})

test('an unknown subcommand prints the usage', async () => {
  const run = await flagsCommand(['flip'], await valuesRoot(allOff, allOff))
  expect(run.code).toBe(1)
  expect(run.err).toMatch(/flags list/)
})

test('the real command passes the check on the committed values files', async () => {
  const cli = fileURLToPath(new URL('./flags-cli.ts', import.meta.url))
  const { stdout } = await promisify(execFile)(process.execPath, [cli, 'check'])
  expect(stdout).not.toBe('')
})
