import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import base from '../../../../vitest.config.ts'

const directory = process.env.BASE_DIR
if (!directory) throw new Error('BASE_DIR is required')
const source = readFileSync(resolve(directory, 'video-list.ts'), 'utf8')
const replay = resolve('apps/api/src/video-list.ts?replay-872')

export default {
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'replay-872-base',
      enforce: 'pre' as const,
      resolveId(id: string, importer?: string) {
        if (id === '../video-list.ts' && importer === resolve('apps/api/src/routes/videos.ts')) {
          return replay
        }
      },
      load(id: string) {
        if (id === replay) return source
      },
    },
  ],
  test: { ...base.test, include: ['apps/api/src/video-revenue.test.ts'] },
}
