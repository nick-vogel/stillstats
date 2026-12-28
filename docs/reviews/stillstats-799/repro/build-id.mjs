import { execFileSync } from 'node:child_process'

const fixture = 'a-client-id-left-in-the-build-env'
const probe = {
  name: 'build-id-fallback',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/apps/site/src/analytics.ts')) return
    const binding = 'const { openPanelClientId: clientId }'
    if (!code.includes(binding)) throw new Error('Update analytics binding for this probe')
    return code.replace(
      binding,
      'const { openPanelClientId: clientId = import.meta.env.VITE_OPENPANEL_CLIENT_ID }',
    )
  },
  generateBundle(_options, bundle) {
    if (
      !Object.values(bundle).some((item) => item.type === 'chunk' && item.code.includes(fixture))
    ) {
      throw new Error('Mutation did not reach the site bundle')
    }
    console.log('Build contains the canary client ID')
  },
}
export default {
  plugins: [
    {
      name: 'inject-build-id',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/apps/site/test/site.test.ts')) return
        console.log('Canary plugin active')
        const source = process.env.PROBE_BASE
          ? execFileSync('git', ['show', '1cf468d6:apps/site/test/site.test.ts'], {
              encoding: 'utf8',
            })
          : code
        if (!source.includes('await build({ root: siteDirectory,'))
          throw new Error('Update build seam')
        return source.replace(
          'await build({ root: siteDirectory,',
          `vi.stubEnv('VITE_OPENPANEL_CLIENT_ID', '${fixture}')
        const fixture = '${fixture}'
        await build({ root: siteDirectory, plugins: [{name:'probe',enforce:'pre',
          ${probe.transform.toString()}, ${probe.generateBundle.toString()} }],`,
        )
      },
    },
  ],
  test: {
    fsModuleCache: false,
    maxWorkers: 2,
    hookTimeout: 120000,
    testNamePattern:
      /^(?!.*(?:every site page answers at|a GET for a path|no response the site serves|every response from the web app|every site page links a favicon|the preview image the API|\/robots.txt answers|\/sitemap.xml answers|the visual system.*every font (the stylesheet names|licence answers)|\/releases\/ and each release page answer|with no release note, the build emits))/,
  },
}
