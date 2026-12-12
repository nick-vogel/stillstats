import { vi } from 'vitest'

vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))
