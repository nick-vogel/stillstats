// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API. What the fake answers, and what
// happy-dom cannot show, is at the top of `card-change-kit.ts`.
// A quarter of the event runs, those that start with this event and this saved switch, so that
// Vitest, which runs a file on one worker, can spread them.

import { vi } from 'vitest'
import { describeRuns, setChangeHooks } from './card-change-kit.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

setChangeHooks()
describeRuns('switch', false)
