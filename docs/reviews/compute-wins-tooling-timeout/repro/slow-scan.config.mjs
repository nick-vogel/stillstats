import config from '../../../../vitest.tooling.config.ts'
export default {
  ...config,
  plugins: [
    {
      name: 'rescan-suffixes',
      enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/scripts/check-private-terms.mjs')) return
        const start = 'const ipv6Readings = (run, before, after) => {'
        if (!source.includes(start)) throw new Error('Scanner entry point changed')
        return source.replace(
          start,
          `${start}
          for (let i = 0; i < run.length; i++) {
            if (run.indexOf('.', i) !== -1 || run.indexOf('%', i) !== -1) break
          }
        `,
        )
      },
    },
  ],
}
