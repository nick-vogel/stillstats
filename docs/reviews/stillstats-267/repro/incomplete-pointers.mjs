import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const context = fs.readFileSync(path.join(repo, 'CONTEXT.md'), 'utf8')
const entryOf = (name) => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return context.match(new RegExp(`\\*\\*${escaped}\\*\\*:\\n([^\\n]+)`))?.[1] ?? ''
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-267-pointers-'))
const failures = []

function runMutation(name, fileSuffix, find, replace, includes) {
  const cfgPath = path.join(tmp, `${name}.config.mts`)
  const baseConfig = path.join(repo, 'vitest.config.ts')
  fs.writeFileSync(
    cfgPath,
    `import base from ${JSON.stringify(baseConfig)}
export default {
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'mutate-${name}',
      enforce: 'pre',
      transform(code: string, id: string) {
        if (!id.endsWith(${JSON.stringify(fileSuffix)})) return null
        if (!code.includes(${JSON.stringify(find)})) {
          throw new Error('Mutation target not found for ${name}')
        }
        console.log('[MUTATED:${name}]')
        return code.replace(${JSON.stringify(find)}, ${JSON.stringify(replace)})
      },
    },
  ],
  test: {
    ...base.test,
    include: ${JSON.stringify(includes)},
    globalSetup: [],
  },
}
`,
  )
  const run = spawnSync(
    'pnpm',
    ['exec', 'vitest', 'run', '--config', cfgPath, '--root', '.', '--reporter=dot'],
    { cwd: repo, encoding: 'utf8' },
  )
  const output = `${run.stdout}\n${run.stderr}`
  return { status: run.status, mutated: output.includes(`[MUTATED:${name}]`), output }
}

try {
  // 1. Edit mode pointer omits browser-walk.ts (and layout-edit.ts for 48rem).
  const editMode = entryOf('Edit mode')
  const editNamesWalk = editMode.includes('apps/site/test/screenshot/browser-walk.ts')
  const editNamesConst = editMode.includes('apps/web/src/layout-edit.ts')
  if (!editNamesWalk || !editNamesConst) {
    const r = runMutation(
      'edit-drag',
      '/apps/web/src/SummaryGrid.tsx',
      'data-edit-drag="move"\n      aria-hidden="true"\n      onPointerDown={(event) => {',
      'data-edit-drag="move"\n      aria-hidden="true"\n      onPointerDown={(event) => { if (event) return;',
      ['apps/web/src/app.test.ts', 'apps/web/src/summary-grid.test.ts'],
    )
    if (!r.mutated) throw new Error('Edit drag mutation did not apply')
    if (r.status === 0) {
      failures.push(
        `Edit mode pointer (${editMode}) omits browser-walk.ts / layout-edit.ts; disabling move-drag in SummaryGrid.tsx left app.test.ts and summary-grid.test.ts green.`,
      )
    }
  }

  // 2. Earlier range pointer omits metric-plot.test.ts.
  const earlierRange = entryOf('Earlier range')
  if (!earlierRange.includes('apps/web/src/metric-plot.test.ts')) {
    const r = runMutation(
      'earlier-opacity',
      '/apps/web/src/metric-plot.ts',
      'strokeOpacity: 0.4',
      'strokeOpacity: 1',
      ['apps/web/src/earlier-line.test.ts'],
    )
    if (!r.mutated) throw new Error('Earlier-line opacity mutation did not apply')
    if (r.status === 0) {
      failures.push(
        `Earlier range pointer (${earlierRange}) omits apps/web/src/metric-plot.test.ts; mutating earlierLook.strokeOpacity to 1 left apps/web/src/earlier-line.test.ts green.`,
      )
    }
  }

  // 3. Video player pointer omits youtube-player.test.ts.
  const videoPlayer = entryOf('Video player')
  if (!videoPlayer.includes('apps/web/src/youtube-player.test.ts')) {
    const r = runMutation(
      'pre-ready-seek',
      '/apps/web/src/youtube-player.ts',
      'if (!player) pendingCue = cue',
      'if (!player) return',
      ['apps/web/src/video-player.test.ts'],
    )
    // video-player.test.ts mocks ./youtube-player.ts, so youtube-player.ts is never even loaded there.
    if (r.status === 0) {
      failures.push(
        `Video player pointer (${videoPlayer}) omits apps/web/src/youtube-player.test.ts; video-player.test.ts mocks youtube-player.ts (mutated=${r.mutated}) and stays green when pre-ready seeks are dropped.`,
      )
    }
  }

  if (failures.length > 0) {
    for (const f of failures) console.error('FAIL:', f)
    process.exit(1)
  }
  console.log(
    'PASS: Edit mode, Earlier range, and Video player pointers name every file holding their removed rules.',
  )
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
