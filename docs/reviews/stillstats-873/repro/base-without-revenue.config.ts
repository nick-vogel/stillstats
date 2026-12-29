import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import base from '../../../../vitest.config.ts'

const directory = process.env.BASE_DIR
if (!directory) throw new Error('BASE_DIR is required')

const routesSource = readFileSync(resolve(directory, 'routes-videos.ts'), 'utf8')
const listSource = readFileSync(resolve(directory, 'video-list.ts'), 'utf8')
const routesReplay = resolve('apps/api/src/routes/videos.ts?replay-873')
const listReplay = resolve('apps/api/src/video-list.ts?replay-873')

export default {
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'replay-873-base',
      enforce: 'pre' as const,
      resolveId(id: string, importer?: string) {
        if (id === './routes/videos.ts' && importer === resolve('apps/api/src/app.ts')) {
          return routesReplay
        }
        if (id === '../video-list.ts' && importer === routesReplay) {
          return listReplay
        }
      },
      load(id: string) {
        if (id === routesReplay) return routesSource
        if (id === listReplay) return listSource
      },
    },
  ],
  test: { ...base.test, include: ['apps/api/src/video-revenue.test.ts'] },
}
