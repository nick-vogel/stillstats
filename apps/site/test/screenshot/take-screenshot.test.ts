import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  appliedCopyOf,
  type ClientSettingsAnswer,
  isLayout,
  type MeAnswer,
  type PreferencesAnswer,
} from '@creator-analytics/api-types'
import { readReleaseContent } from '@creator-analytics/releases'
import { compareVersions } from '@creator-analytics/releases/version'
import { afterAll, describe, expect, test } from 'vitest'
import { startStubApi } from './stub-api.ts'
import { screenshotLayout, screenshotStubOptions } from './take-screenshot.ts'

const webFixtureContentRoot = fileURLToPath(new URL('../../../web/test/fixtures/', import.meta.url))
const productionFlagsPath = fileURLToPath(
  new URL('../../../api/flags/production.json', import.meta.url),
)
const screenshotPath = fileURLToPath(new URL('../../public/app-screenshot.webp', import.meta.url))
const tempDirs: string[] = []

/** A WebP's width and height from its RIFF/VP8/VP8L/VP8X header. */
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
  if (chunk === 'VP8 ') {
    return {
      width: bytes.readUInt16LE(26) & 0x3fff,
      height: bytes.readUInt16LE(28) & 0x3fff,
    }
  }
  if (chunk === 'VP8L') {
    const bits = bytes.readUInt32LE(21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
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

/**
 * Mirrors `bannerReleaseOf` in `apps/web/src/whats-new.ts` without pulling DOM modules into
 * `apps/site/test/tsconfig.json`: the banner shows only when the newest highlighted release is
 * newer than `whatsNewMarker` and dated after `createdAt`'s UTC day.
 */
function wouldShowBanner(
  newest: { release: string; releaseDate: string } | null,
  marker: string | undefined,
  createdAt: string,
): boolean {
  if (newest === null) return false
  if (marker !== undefined && compareVersions(newest.release, marker) <= 0) return false
  return newest.releaseDate > createdAt.slice(0, 10)
}

async function readStubBannerState(
  options?: Parameters<typeof startStubApi>[1],
): Promise<{ me: MeAnswer; preferences: PreferencesAnswer }> {
  const stub = await startStubApi(0, options)
  try {
    const [me, preferences] = await Promise.all([
      fetch(`${stub.origin}/api/me`).then((response) => response.json() as Promise<MeAnswer>),
      fetch(`${stub.origin}/api/me/preferences`).then(
        (response) => response.json() as Promise<PreferencesAnswer>,
      ),
    ])
    return { me, preferences }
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

    const { me, preferences } = await readStubBannerState(screenshotStubOptions())

    expect(preferences.whatsNewMarker).toBe(newest?.release)
    expect(wouldShowBanner(newest, preferences.whatsNewMarker, me.createdAt)).toBe(false)
  })

  test('the screenshot retake still shows no "What\'s new" banner when a future release adds a highlight', async () => {
    const futureRoot = await contentRootWith({
      'notes/2031.5.1.md':
        '---\nproduct: app\ndate: 2031-05-01\nsummary: A future release.\nhighlights: [future-highlight]\nremoves: false\n---\n\nA future release.\n',
      'highlights/future-highlight.md': '---\ntitle: Future feature\n---\n\nA future highlight.\n',
    })
    const newest = newestHighlightIn(futureRoot)
    expect(newest).toEqual({ release: '2031.5.1', releaseDate: '2031-05-01' })

    const { me, preferences } = await readStubBannerState(screenshotStubOptions(futureRoot))

    expect(preferences.whatsNewMarker).toBe('2031.5.1')
    expect(wouldShowBanner(newest, preferences.whatsNewMarker, me.createdAt)).toBe(false)
  })

  test('the screenshot retake works cleanly when no release has a highlight', async () => {
    const emptyRoot = await contentRootWith({})
    const { me, preferences } = await readStubBannerState(screenshotStubOptions(emptyRoot))

    expect(preferences.whatsNewMarker).toBeUndefined()
    expect(wouldShowBanner(null, preferences.whatsNewMarker, me.createdAt)).toBe(false)
  })

  test('the browser walk stub still shows the "What\'s new" banner on the sample account', async () => {
    const newest = newestHighlightIn(webFixtureContentRoot)
    expect(newest).not.toBeNull()

    const { me, preferences } = await readStubBannerState({ history: true })

    expect(preferences.whatsNewMarker).toBeUndefined()
    expect(wouldShowBanner(newest, preferences.whatsNewMarker, me.createdAt)).toBe(true)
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

  test('the screenshot stub serves the valid six-card layout while the browser walk keeps Everything (stillstats#730)', async () => {
    expect(isLayout(screenshotLayout)).toBe(true)

    const { preferences: screenshotPrefs } = await readStubBannerState(screenshotStubOptions())
    const { preferences: walkPrefs } = await readStubBannerState({ history: true })

    expect(screenshotPrefs.layout).toEqual(screenshotLayout)
    expect(screenshotPrefs.layout?.cards.map(({ type }) => type)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'charts',
    ])
    expect(walkPrefs.layout).toEqual(appliedCopyOf('everything'))
  })

  test('the committed homepage screenshot is 1920 by 1848 WebP (stillstats#730)', async () => {
    const bytes = await readFile(screenshotPath)

    expect(webpSizeOf(bytes)).toEqual({ width: 1920, height: 1848 })
  })
})
