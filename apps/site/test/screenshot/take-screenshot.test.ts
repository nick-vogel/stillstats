import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type ClientSettingsAnswer,
  isLayout,
  type PreferencesAnswer,
} from '@creator-analytics/api-types'
import { readReleaseContent } from '@creator-analytics/releases'
import { afterAll, describe, expect, test } from 'vitest'
import { startStubApi } from './stub-api.ts'
import { screenshotLayout, screenshotStubOptions } from './take-screenshot.ts'

const screenshotPath = fileURLToPath(new URL('../../public/app-screenshot.webp', import.meta.url))
const productionFlagsPath = fileURLToPath(
  new URL('../../../api/flags/production.json', import.meta.url),
)
const tempDirs: string[] = []

/** A WebP's width and height from its RIFF header, for the extended kind (VP8X) the screenshot is. */
function webpSizeOf(bytes: Buffer): { width: number; height: number } {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('Not a WebP image')
  }
  const chunk = bytes.toString('ascii', 12, 16)
  if (chunk === 'VP8X') {
    return {
      width: 1 + ((bytes[24] ?? 0) | ((bytes[25] ?? 0) << 8) | ((bytes[26] ?? 0) << 16)),
      height: 1 + ((bytes[27] ?? 0) | ((bytes[28] ?? 0) << 8) | ((bytes[29] ?? 0) << 16)),
    }
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`)
}

afterAll(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function newestHighlightIn(contentRoot?: string): { release: string; releaseDate: string } | null {
  const { releases, highlights } = readReleaseContent(contentRoot)
  const [newest] = highlights
  if (!newest) return null
  const release = releases.find(({ version }) => version === newest.release)
  if (!release) throw new Error(`No release note found for highlight ${newest.name}`)
  return { release: newest.release, releaseDate: release.date }
}

async function stubPreferences(
  options?: Parameters<typeof startStubApi>[1],
): Promise<PreferencesAnswer> {
  const stub = await startStubApi(0, options)
  try {
    const response = await fetch(`${stub.origin}/api/me/preferences`)
    return (await response.json()) as PreferencesAnswer
  } finally {
    await stub.close()
  }
}

async function contentRootWith(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'screenshot-releases-'))
  tempDirs.push(root)
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(root, path, '..'), { recursive: true })
    await writeFile(join(root, path), text)
  }
  return root
}

describe('the homepage screenshot stub and the "What\'s new" banner (stillstats#729)', () => {
  test('the screenshot retake shows no "What\'s new" banner for the repo\'s current releases', async () => {
    const newest = newestHighlightIn()
    expect(newest).not.toBeNull()

    const preferences = await stubPreferences(screenshotStubOptions())

    expect(preferences.whatsNewMarker).toBe(newest?.release)
  })

  test('the screenshot retake still shows no "What\'s new" banner when a future release adds a highlight', async () => {
    const futureRoot = await contentRootWith({
      'notes/2031.5.1.md':
        '---\nproduct: app\ndate: 2031-05-01\nsummary: A future release.\nhighlights: [future-highlight]\nremoves: false\n---\n\nA future release.\n',
      'highlights/future-highlight.md': '---\ntitle: Future feature\n---\n\nA future highlight.\n',
    })
    const newest = newestHighlightIn(futureRoot)
    expect(newest).toEqual({ release: '2031.5.1', releaseDate: '2031-05-01' })

    const preferences = await stubPreferences(screenshotStubOptions(futureRoot))

    expect(preferences.whatsNewMarker).toBe('2031.5.1')
  })

  test('the screenshot retake works cleanly when no release has a highlight', async () => {
    const emptyRoot = await contentRootWith({})
    const preferences = await stubPreferences(screenshotStubOptions(emptyRoot))

    expect(preferences.whatsNewMarker).toBeUndefined()
  })

  test('the screenshot stub serves production feature flags (stillstats#730)', async () => {
    const productionFlags = JSON.parse(await readFile(productionFlagsPath, 'utf8')) as Record<
      string,
      boolean
    >
    const stub = await startStubApi(0, screenshotStubOptions())
    try {
      const settings = (await fetch(`${stub.origin}/api/client-settings`).then((response) =>
        response.json(),
      )) as ClientSettingsAnswer

      expect(settings.flags).toEqual(productionFlags)
    } finally {
      await stub.close()
    }
  })

  test('the screenshot stub serves the valid six-card layout (stillstats#730)', async () => {
    expect(isLayout(screenshotLayout)).toBe(true)

    const { layout } = await stubPreferences(screenshotStubOptions())

    expect(layout).toEqual(screenshotLayout)
    expect(layout?.cards.map(({ type }) => type)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'charts',
    ])
  })

  test('the committed homepage screenshot is 1920 by 1848 WebP (stillstats#730)', async () => {
    const bytes = await readFile(screenshotPath)

    expect(webpSizeOf(bytes)).toEqual({ width: 1920, height: 1848 })
  })
})
