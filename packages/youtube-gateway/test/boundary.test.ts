import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { describe, expect, onTestFinished, test } from 'vitest'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const biome = `${root}node_modules/.bin/biome`

/**
 * Lints the sources, each written into a file of its own in a package's src directory, in one biome
 * run, and says which of them the gateway boundary refused. Any other lint failure throws, so it
 * cannot pass for the boundary.
 */
async function boundaryRefusals(
  directory: string,
  sources: Record<string, string>,
): Promise<Record<string, boolean>> {
  const probes = await Promise.all(
    Object.entries(sources).map(async ([name, source]) => {
      const file = `boundary-probe-${randomUUID()}.ts`
      const path = `${root}${directory}/${file}`
      await writeFile(path, source)
      onTestFinished(() => rm(path, { force: true }))
      return { name, file, path }
    }),
  )
  const answer = (refused: (file: string) => boolean) =>
    Object.fromEntries(probes.map(({ name, file }) => [name, refused(file)]))
  try {
    // The github reporter writes one line a diagnostic, each naming its file.
    const paths = probes.map(({ path }) => path)
    await promisify(execFile)(biome, ['lint', '--reporter=github', ...paths], { cwd: root })
    return answer(() => false)
  } catch (error) {
    const { stdout } = error as { stdout: string }
    const errors = stdout.split('\n').filter((line) => line.startsWith('::error'))
    const boundary = errors.filter((line) => line.includes('Only the YouTube gateway calls'))
    if (boundary.length === 0 || boundary.length !== errors.length) throw error
    return answer((file) => boundary.some((line) => line.includes(file)))
  }
}

const callers = {
  'an import of @googleapis/*': `import { youtube } from '@googleapis/youtube'\nexport const client = youtube\n`,
  'a YouTube API host': `export const host = 'https://youtubeanalytics.googleapis.com/v2/reports'\n`,
  'a YouTube host in a template':
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the probe is source text that holds a template.
    'export const host = (id: string) => `https://youtube.googleapis.com/youtube/v3/channels?id=${id}`\n',
}

describe('the YouTube gateway boundary', () => {
  test('lint fails each way of calling YouTube outside the gateway, and passes it inside', async () => {
    const all = (refused: boolean) =>
      Object.fromEntries(Object.keys(callers).map((name) => [name, refused]))

    expect(await boundaryRefusals('packages/accounts/src', callers)).toEqual(all(true))
    expect(await boundaryRefusals('apps/api/src', callers)).toEqual(all(true))
    expect(await boundaryRefusals('packages/youtube-gateway/src', callers)).toEqual(all(false))
  })

  test('lint passes an OAuth scope URL outside the gateway', async () => {
    const scope = `export const scope = 'https://www.googleapis.com/auth/youtube.readonly'\n`

    expect(await boundaryRefusals('packages/accounts/src', { scope })).toEqual({ scope: false })
  })
})
