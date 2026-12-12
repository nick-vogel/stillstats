import { vi } from 'vitest'

vi.mock('./reporting-harness.ts', () => ({ reportingStub: vi.fn() }))
