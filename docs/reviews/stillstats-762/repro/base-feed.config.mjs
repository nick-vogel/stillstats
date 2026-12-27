import { execFileSync } from 'node:child_process'

const feed = 'apps/extension/src/surfaces/feed.ts'

export default {
  plugins: [
    {
      name: 'review-with-base-feed',
      enforce: 'pre',
      transform(_source, file) {
        if (file.endsWith(`/${feed}`))
          return execFileSync('git', ['show', `2b0db372:${feed}`], { encoding: 'utf8' })
      },
    },
  ],
  test: { include: ['apps/extension/src/surfaces/feed.test.ts'] },
}
