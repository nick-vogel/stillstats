import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { MeAnswer, PreferencesAnswer } from '@creator-analytics/api-types'
import { readReleaseContent } from '@creator-analytics/releases'
import { compareVersions } from '@creator-analytics/releases/version'
import { afterAll, describe, expect, test } from 'vitest'
import { startStubApi } from './stub-api.ts'
import { screenshotStubOptions } from './take-screenshot.ts'

const webFixtureContentRoot = fileURLToPath(new URL('../../../web/test/fixtures/', import.meta.url))
const tempDirs: string[] = []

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
})
