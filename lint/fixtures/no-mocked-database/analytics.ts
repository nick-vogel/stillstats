import { vi } from 'vitest'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
