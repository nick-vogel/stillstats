import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, test } from 'vitest'

// The lint rules against small good and bad files in lint/fixtures. Each fixture is written at a
// repository path of the test's choosing, in a scratch folder that holds a copy of the real
// biome.json and lint/*.grit, so the plugins' own `includes` globs are under test too. Nothing is
// written into the working tree.
const root = fileURLToPath(new URL('../', import.meta.url))
const fixtures = join(root, 'lint/fixtures')
const biome = join(root, 'node_modules/.bin/biome')

/**
 * Lints each fixture at its repository path with only Biome's plugins on, and returns each path's
 * diagnostics as `<line>: <message>`. Throws when Biome lints fewer files than it was given, or a
 * plugin errors, so a broken run cannot pass for a clean file.
 */
function lintPlugins(placements) {
  const dir = mkdtempSync(join(tmpdir(), 'lint-fixtures-'))
  try {
    cpSync(join(root, 'biome.json'), join(dir, 'biome.json'))
    mkdirSync(join(dir, 'lint'))
    for (const name of readdirSync(join(root, 'lint')).filter((name) => name.endsWith('.grit'))) {
      cpSync(join(root, 'lint', name), join(dir, 'lint', name))
    }
    for (const { fixture, at } of placements) {
      mkdirSync(join(dir, dirname(at)), { recursive: true })
      writeFileSync(join(dir, at), readFileSync(join(fixtures, fixture)))
    }
    const run = spawnSync(
      biome,
      [
        'lint',
        '--vcs-enabled=false',
        '--only=plugin',
        '--reporter=concise',
        ...placements.map(({ at }) => at),
      ],
      { cwd: dir, encoding: 'utf8' },
    )
    const output = `${run.stdout}${run.stderr}`
    const checked = Number(output.match(/Checked (\d+) files?/)?.[1])
    if (checked !== placements.length || output.includes(' errored')) {
      throw new Error(`Biome did not lint every fixture cleanly:\n${output}`)
    }
    const found = Object.fromEntries(placements.map(({ at }) => [at, []]))
    for (const [, file, line, message] of output.matchAll(
      /^\S+ (\S+):(\d+):\d+: plugin: (.+)$/gm,
    )) {
      found[file].push(`${line}: ${message}`)
    }
    return found
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** One test per placement: it fails with the expected diagnostics, or passes with none. */
function eachPlacement(placements) {
  let found
  beforeAll(() => {
    found = lintPlugins(placements)
  })
  for (const { fixture, at, expected } of placements) {
    test(`${expected.length > 0 ? 'fails' : 'passes'} ${fixture} at ${at}`, () => {
      expect(found[at]).toEqual(expected)
    })
  }
}

describe('the YouTube hosts rule, lint/youtube-hosts.grit', () => {
  const host = 'Only the YouTube gateway calls a YouTube host (ADR 0003).'

  eachPlacement([
    {
      fixture: 'youtube-hosts/host-string.ts',
      at: 'apps/api/src/channels.ts',
      expected: [`2: ${host}`],
    },
    {
      fixture: 'youtube-hosts/host-template.ts',
      at: 'packages/accounts/src/channel.ts',
      expected: [`2: ${host}`],
    },
    {
      fixture: 'youtube-hosts/host-string.ts',
      at: 'packages/youtube-gateway/src/channels.ts',
      expected: [],
    },
    {
      fixture: 'youtube-hosts/host-template.ts',
      at: 'packages/youtube-gateway/src/channel.ts',
      expected: [],
    },
    { fixture: 'youtube-hosts/scope-url.ts', at: 'apps/api/src/scope.ts', expected: [] },
  ])
})

describe('the mocked-database rule, lint/no-mocked-database.grit and its -module twin', () => {
  const mocked =
    'A test that mocks the database cannot show which rows row-level security lets through (ADR 0002).'

  eachPlacement([
    {
      fixture: 'no-mocked-database/database-package.ts',
      at: 'apps/api/src/channels.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-scopes-path.ts',
      at: 'apps/worker/src/sync.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/pg.ts',
      at: 'packages/accounts/src/vault.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/pg-subpath.ts',
      at: 'apps/api/src/pg-subpath.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/pg-pool.ts',
      at: 'apps/api/src/pg-pool.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/pg-pool-import.ts',
      at: 'packages/accounts/test/pool-setup.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/drizzle.ts',
      at: 'apps/web/src/reads.test.tsx',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-import.ts',
      at: 'packages/database/test/seed.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-package.ts',
      at: 'apps/api/test/fake-db.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/pg.ts',
      at: 'packages/accounts/test/vault-setup.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-template.ts',
      at: 'apps/web/src/app.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/relative-module.ts',
      at: 'packages/database/test/retention.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/relative-module.ts',
      at: 'packages/database/test/seed-rows.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/relative-module.ts',
      at: 'packages/database/src/scopes.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/scopes-module.ts',
      at: 'packages/database/src/open.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/relative-module.ts',
      at: 'apps/web/src/retention.test.ts',
      expected: [],
    },
    {
      fixture: 'no-mocked-database/harness-module.ts',
      at: 'apps/worker/test/jobs.test.ts',
      expected: [],
    },
    {
      fixture: 'no-mocked-database/scopes-module.ts',
      at: 'packages/token-vault/src/vault.test.ts',
      expected: [],
    },
    {
      fixture: 'no-mocked-database/analytics.ts',
      at: 'apps/web/src/analytics.test.ts',
      expected: [],
    },
    {
      fixture: 'no-mocked-database/fake-module.ts',
      at: 'apps/web/src/player.test.ts',
      expected: [],
    },
    {
      fixture: 'no-mocked-database/pg-boss.ts',
      at: 'apps/worker/src/queue.test.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-package.ts',
      at: 'apps/api/src/setup.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-package.ts',
      at: 'apps/api/src/test-helper.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/relative-module.ts',
      at: 'packages/database/src/test-helper.ts',
      expected: [`3: ${mocked}`],
    },
    {
      fixture: 'no-mocked-database/database-and-analytics.ts',
      at: 'apps/web/src/test-setup.ts',
      expected: [`3: ${mocked}`],
    },
  ])
})

/**
 * Runs lint/test-limits.mjs in a scratch git repository that holds each fixture at its repository
 * path, untracked, and returns its exit code and the lines it printed. `cwd` is the folder inside
 * the scratch repository it runs from, the root by default.
 */
function checkLimits(placements, { cwd = '.' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'test-limits-'))
  try {
    const init = spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' })
    if (init.status !== 0) throw new Error(`git init: ${init.stderr}`)
    for (const { fixture, at } of placements) {
      mkdirSync(join(dir, dirname(at)), { recursive: true })
      writeFileSync(join(dir, at), readFileSync(join(fixtures, fixture)))
    }
    mkdirSync(join(dir, cwd), { recursive: true })
    const run = spawnSync('node', [join(root, 'lint/test-limits.mjs')], {
      cwd: join(dir, cwd),
      encoding: 'utf8',
    })
    return { status: run.status, lines: `${run.stdout}${run.stderr}`.split('\n').filter(Boolean) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('the Limits check, lint/test-limits.mjs', () => {
  const missing = (file) =>
    `${file} stands in for Google and does not open with a // Limits: header (.claude/rules/youtube-test-limits.md)`
  const startApi = { fixture: 'test-limits/start-api.ts', at: 'apps/api/test/start-api.ts' }
  const fakeGoogleModule = {
    fixture: 'test-limits/fake-google-module.ts',
    at: 'packages/fake-google/src/index.ts',
  }

  const failing = [
    {
      name: 'a test that imports the fake Google server',
      placements: [
        { fixture: 'test-limits/fake-google-direct.ts', at: 'apps/api/src/channels.test.ts' },
      ],
    },
    {
      name: 'a .tsx test that imports the fake Google server',
      placements: [
        { fixture: 'test-limits/fake-google-direct.ts', at: 'apps/web/src/channel.test.tsx' },
      ],
    },
    {
      name: 'a test whose only route to the fake Google server is a helper it imports',
      placements: [
        startApi,
        { fixture: 'test-limits/through-helper.ts', at: 'apps/api/src/app.test.ts' },
      ],
    },
    {
      name: 'a test inside the fake Google server that imports it by a relative path',
      placements: [
        fakeGoogleModule,
        {
          fixture: 'test-limits/fake-google-relative.ts',
          at: 'packages/fake-google/src/fake-google.test.ts',
        },
      ],
    },
    {
      name: "a test beside the fake Google server's sources that imports them by a relative path",
      placements: [
        fakeGoogleModule,
        {
          fixture: 'test-limits/fake-google-from-test.ts',
          at: 'packages/fake-google/test/reports.test.ts',
        },
      ],
    },
    {
      name: 'a test that imports a type and a value from the fake Google server in one clause',
      placements: [
        { fixture: 'test-limits/inline-type-and-value.ts', at: 'apps/api/src/channels.test.ts' },
      ],
    },
    {
      name: 'a test that names a saved youtube.com page',
      placements: [
        { fixture: 'test-limits/saved-page.ts', at: 'apps/extension/src/surfaces/watch.test.ts' },
      ],
    },
    {
      name: 'a test that names a saved Studio page',
      placements: [
        {
          fixture: 'test-limits/saved-studio-page.ts',
          at: 'apps/extension/src/surfaces/dashboard.test.ts',
        },
      ],
    },
    {
      name: 'a test that names a saved youtube.com page in split path segments',
      placements: [
        {
          fixture: 'test-limits/saved-page-segments.ts',
          at: 'apps/extension/src/surfaces/watch.test.ts',
        },
      ],
    },
    {
      name: 'a test that names a saved Studio page in split path segments',
      placements: [
        {
          fixture: 'test-limits/saved-studio-segments.ts',
          at: 'apps/extension/src/surfaces/dashboard.test.ts',
        },
      ],
    },
    {
      name: 'a test that names a saved page on a line that opens with a block comment',
      placements: [
        {
          fixture: 'test-limits/saved-page-after-comment.ts',
          at: 'apps/extension/src/surfaces/dashboard.test.ts',
        },
      ],
    },
    ...[
      'regex-slashes-before-saved-page.ts',
      'regex-slash-then-saved-page.ts',
      'regex-quotes-then-saved-page.ts',
    ].map((fixture) => ({
      name: `a test that names a saved page after a regular expression, ${fixture}`,
      placements: [
        { fixture: `test-limits/${fixture}`, at: 'apps/extension/src/surfaces/dashboard.test.ts' },
      ],
    })),
    {
      name: 'a test whose first comment is not its Limits header',
      placements: [
        {
          fixture: 'test-limits/header-below-comment.ts',
          at: 'packages/accounts/src/vault.test.ts',
        },
      ],
    },
    {
      name: 'a test whose first block comment is no Vitest directive',
      placements: [
        {
          fixture: 'test-limits/header-below-block-comment.ts',
          at: 'apps/api/src/channels.test.ts',
        },
      ],
    },
  ]
  for (const { name, placements } of failing) {
    test(`fails ${name} with no Limits header at the top`, () => {
      const { status, lines } = checkLimits(placements)

      expect(status).toBe(1)
      expect(lines).toEqual([missing(placements.at(-1).at)])
    })
  }

  const passing = [
    {
      name: 'a Limits header after a @vitest- directive and a blank line',
      placements: [
        {
          fixture: 'test-limits/header-after-directive.ts',
          at: 'apps/extension/src/surfaces/card.test.ts',
        },
      ],
    },
    {
      name: 'a Limits header after a one-line block-comment @vitest- directive',
      placements: [
        {
          fixture: 'test-limits/header-after-block-directive.ts',
          at: 'apps/extension/src/surfaces/block-directive.test.ts',
        },
      ],
    },
    {
      name: 'a Limits header after a docblock @vitest- directive and a blank line',
      placements: [
        {
          fixture: 'test-limits/header-after-docblock-directive.ts',
          at: 'apps/extension/src/surfaces/card.test.ts',
        },
      ],
    },
    {
      name: 'a type-only import of the fake Google server',
      placements: [{ fixture: 'test-limits/type-only.ts', at: 'apps/api/src/types.test.ts' }],
    },
    {
      name: 'an inline type-only import of the fake Google server',
      placements: [
        { fixture: 'test-limits/inline-type-only.ts', at: 'apps/api/src/types.test.ts' },
      ],
    },
    {
      name: 'an inline type-only import of a saved-page helper',
      placements: [
        { fixture: 'test-limits/saved-page.ts', at: 'apps/extension/src/surfaces/saved-pages.ts' },
        {
          fixture: 'test-limits/inline-type-only-helper.ts',
          at: 'apps/extension/src/surfaces/pure.test.ts',
        },
      ],
    },
    {
      name: 'a test that names a fixtures folder that holds no saved page in split path segments',
      placements: [
        { fixture: 'test-limits/other-fixture-segments.ts', at: 'apps/web/src/highlights.test.ts' },
      ],
    },
    {
      name: 'a test that stands in for nothing',
      placements: [
        { fixture: 'test-limits/no-stand-in.ts', at: 'packages/accounts/src/add.test.ts' },
      ],
    },
    {
      name: 'a module it imports that names a saved page only in a comment',
      placements: [
        { fixture: 'test-limits/selector-comment.ts', at: 'apps/extension/src/selectors/card.ts' },
        {
          fixture: 'test-limits/imports-selector.ts',
          at: 'apps/extension/src/surfaces/selectors.test.ts',
        },
      ],
    },
    {
      name: 'a test that names the fake Google server only in a comment',
      placements: [
        { fixture: 'test-limits/fake-google-comment.ts', at: 'apps/api/src/pure.test.ts' },
      ],
    },
    {
      name: 'a module it imports that names a saved-page helper only in a comment',
      placements: [
        { fixture: 'test-limits/saved-page.ts', at: 'apps/extension/src/surfaces/saved-pages.ts' },
        { fixture: 'test-limits/helper-comment.ts', at: 'apps/extension/src/surfaces/testing.ts' },
        {
          fixture: 'test-limits/imports-helper.ts',
          at: 'apps/extension/src/surfaces/page-watcher.test.ts',
        },
      ],
    },
    {
      name: 'a module it imports that names a saved page only in a trailing comment',
      placements: [
        {
          fixture: 'test-limits/selector-trailing-comment.ts',
          at: 'apps/extension/src/selectors/card.ts',
        },
        {
          fixture: 'test-limits/imports-selector.ts',
          at: 'apps/extension/src/surfaces/selectors.test.ts',
        },
      ],
    },
    {
      name: 'a module it imports that names a saved page only in a block comment',
      placements: [
        {
          fixture: 'test-limits/selector-block-comment.ts',
          at: 'apps/extension/src/selectors/card.ts',
        },
        {
          fixture: 'test-limits/imports-selector.ts',
          at: 'apps/extension/src/surfaces/selectors.test.ts',
        },
      ],
    },
    {
      name: 'a helper that imports the fake Google server, which is no test',
      placements: [startApi],
    },
    {
      name: 'a test that stands in for Google outside the suite',
      placements: [
        { fixture: 'test-limits/fake-google-direct.ts', at: 'docs/reviews/x/repro/a.test.ts' },
      ],
    },
  ]
  for (const { name, placements } of passing) {
    test(`passes ${name}`, () => {
      expect(checkLimits(placements)).toEqual({ status: 0, lines: [] })
    })
  }

  test('fails a test in the folder it runs from, by its repository path', () => {
    const { status, lines } = checkLimits(
      [{ fixture: 'test-limits/fake-google-direct.ts', at: 'apps/api/src/channels.test.ts' }],
      { cwd: 'apps/api' },
    )

    expect(status).toBe(1)
    expect(lines).toEqual([missing('apps/api/src/channels.test.ts')])
  })

  test('fails a test outside the folder it runs from', () => {
    const { status, lines } = checkLimits(
      [{ fixture: 'test-limits/saved-page.ts', at: 'apps/extension/src/surfaces/watch.test.ts' }],
      { cwd: 'apps/api' },
    )

    expect(status).toBe(1)
    expect(lines).toEqual([missing('apps/extension/src/surfaces/watch.test.ts')])
  })

  test('reads each header against the whole checkout when run from a folder below the root', () => {
    const { status, lines } = checkLimits(
      [
        {
          fixture: 'test-limits/header-after-directive.ts',
          at: 'apps/extension/src/surfaces/card.test.ts',
        },
        { fixture: 'test-limits/saved-page.ts', at: 'apps/extension/src/surfaces/watch.test.ts' },
      ],
      { cwd: 'apps/extension/src' },
    )

    expect(status).toBe(1)
    expect(lines).toEqual([missing('apps/extension/src/surfaces/watch.test.ts')])
  })

  test('names every failing file in one run', () => {
    const { status, lines } = checkLimits([
      startApi,
      { fixture: 'test-limits/fake-google-direct.ts', at: 'apps/api/src/channels.test.ts' },
      { fixture: 'test-limits/through-helper.ts', at: 'apps/api/src/app.test.ts' },
      { fixture: 'test-limits/no-stand-in.ts', at: 'packages/accounts/src/add.test.ts' },
    ])

    expect(status).toBe(1)
    expect(lines.toSorted()).toEqual([
      missing('apps/api/src/app.test.ts'),
      missing('apps/api/src/channels.test.ts'),
    ])
  })
})
