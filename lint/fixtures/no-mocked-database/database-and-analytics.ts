import { vi } from 'vitest'

vi.mock('@creator-analytics/database', () => ({ web: vi.fn() }))
vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
