// Limits: these tests run `wxt zip` as the store command does, with the Fontshare fonts made to look
// absent to the build, so none shows a package with the fonts in it: Nick runs `package:stores` with
// the fonts and opens the popup and the first-run page before he uploads it. The sources test lists
// the ZIP's files. It cannot show that Mozilla's reviewer can build them: before a submission, the
// install and build of SOURCE_CODE_REVIEW.md run in the extracted ZIP.
import { execFileSync } from 'node:child_process'
import fs, { existsSync, globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { requireFontshareFiles } from '@creator-analytics/visual-system/fontshare'
import { afterEach, expect, test } from 'vitest'
import { zip } from 'wxt'
import { quiet } from './quiet-logger.ts'

const realExistsSync = fs.existsSync
let outDir = ''

const fontshareFile =
  /(CabinetGrotesk-Variable\.woff2|Switzer-Variable\.woff2|LICENSE-ITF-FFL\.txt)$/

/**
 * Makes only the Fontshare files `present` picks look present to this process, so a test reads the
 * same in a clone without them as on a Mac or in CI that has them.
 */
function stubFontshareFiles(present: (file: string) => boolean) {
  fs.existsSync = (path) =>
    fontshareFile.test(String(path)) ? present(String(path)) : realExistsSync(path)
  syncBuiltinESMExports()
}

afterEach(() => {
  fs.existsSync = realExistsSync
  syncBuiltinESMExports()
  if (outDir) rmSync(outDir, { recursive: true, force: true })
})

test.for(['chrome', 'firefox'] as const)(
  'without the Fontshare fonts, the %s build passes and its store package is refused, naming each missing file and writing no ZIP',
  async (browser) => {
    outDir = mkdtempSync(join(tmpdir(), 'extension-store-'))
    stubFontshareFiles(() => false)

    const packaged = zip({
      root: join(import.meta.dirname, '..'),
      browser,
      manifestVersion: 3,
      outDir,
      outDirTemplate: 'build',
      logger: quiet,
    })

    await expect(packaged).rejects.toThrow(
      /CabinetGrotesk-Variable\.woff2.*Switzer-Variable\.woff2.*LICENSE-ITF-FFL\.txt/s,
    )
    expect(existsSync(join(outDir, 'build', 'manifest.json'))).toBe(true)
    expect(globSync('**/*.zip', { cwd: outDir })).toEqual([])
  },
)

test('the Firefox sources ZIP holds every patch pnpm-workspace.yaml names, which its documented install reads (stillstats#652)', async () => {
  outDir = mkdtempSync(join(tmpdir(), 'extension-store-'))
  stubFontshareFiles(() => false)

  await zip({
    root: join(import.meta.dirname, '..'),
    browser: 'firefox',
    manifestVersion: 3,
    outDir,
    outDirTemplate: 'build',
    logger: quiet,
    // The build has run without the fonts by now, and the check before the ZIPs finds them.
    hooks: { 'build:done': () => stubFontshareFiles(() => true) },
  })

  const [sources = ''] = globSync('*-sources.zip', { cwd: outDir })
  const files = execFileSync('unzip', ['-Z1', join(outDir, sources)], { encoding: 'utf8' })
    .trim()
    .split('\n')
  const workspace = readFileSync(join(import.meta.dirname, '../../../pnpm-workspace.yaml'), 'utf8')
  const patches = workspace.match(/[^\s"']+\.patch\b/g) ?? []
  expect(files).toContain('pnpm-workspace.yaml')
  expect(patches.filter((patch) => !files.includes(patch))).toEqual([])
})

test('the store package is allowed with every Fontshare file present, and with one missing the refusal names that one alone', () => {
  stubFontshareFiles(() => true)
  expect(requireFontshareFiles).not.toThrow()

  stubFontshareFiles((file) => !file.endsWith('Switzer-Variable.woff2'))
  expect(requireFontshareFiles).toThrow('Switzer-Variable.woff2')
  expect(requireFontshareFiles).not.toThrow('CabinetGrotesk-Variable.woff2')
})
